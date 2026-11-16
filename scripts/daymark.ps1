# Starts the Daymark server in the background (if it isn't already running) and opens
# Daymark in its own app window. Used by the Desktop and Startup shortcuts.
param(
  [switch]$NoWindow,
  [int]$Port = 8787
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$url = "http://127.0.0.1:$Port"
$dataDir = Join-Path $root 'data'
$log = Join-Path $dataDir 'server.log'
New-Item -ItemType Directory -Force -Path $dataDir | Out-Null

function Test-Listening {
  [bool](Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
}

function Test-BuildStale {
  $buildId = Join-Path $root '.next\BUILD_ID'
  if (-not (Test-Path $buildId)) { return $true }
  $built = (Get-Item $buildId).LastWriteTime
  $sources = @(Get-ChildItem -Path (Join-Path $root 'src'), (Join-Path $root 'public') -Recurse -File -ErrorAction SilentlyContinue) +
    @(Get-Item (Join-Path $root 'package.json'), (Join-Path $root 'next.config.ts') -ErrorAction SilentlyContinue)
  return [bool]($sources | Where-Object { $_.LastWriteTime -gt $built } | Select-Object -First 1)
}

if (-not (Test-Listening)) {
  Push-Location $root
  try {
    "[$(Get-Date -Format s)] Starting Daymark" | Out-File -FilePath $log -Encoding utf8
    if (-not (Test-Path (Join-Path $root 'node_modules'))) {
      & cmd.exe /c "npm install >> `"$log`" 2>&1"
    }
    if (Test-BuildStale) {
      & cmd.exe /c "npm run build >> `"$log`" 2>&1"
      if ($LASTEXITCODE -ne 0) { throw "Daymark build failed. See $log" }
    }
    Start-Process -FilePath 'cmd.exe' -ArgumentList "/c npm run start >> `"$log`" 2>&1" -WorkingDirectory $root -WindowStyle Hidden
  } finally {
    Pop-Location
  }
  $deadline = (Get-Date).AddSeconds(90)
  while (-not (Test-Listening) -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 500 }
}

if ($NoWindow) { return }

$browsers = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
)
$browser = $browsers | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if ($browser) {
  Start-Process -FilePath $browser -ArgumentList "--app=$url", '--window-size=1440,920'
} else {
  Start-Process $url
}
