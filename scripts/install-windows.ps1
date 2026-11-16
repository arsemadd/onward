# Creates the "Daymark" Desktop shortcut and starts Daymark automatically when you sign in.
#   powershell -ExecutionPolicy Bypass -File scripts\install-windows.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\install-windows.ps1 -Uninstall
param([switch]$Uninstall)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$vbs = Join-Path $PSScriptRoot 'daymark.vbs'
$icon = Join-Path $root 'public\daymark.ico'
$desktop = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Daymark.lnk'
$startup = Join-Path ([Environment]::GetFolderPath('Startup')) 'Daymark.lnk'

if ($Uninstall) {
  Remove-Item $desktop, $startup -ErrorAction SilentlyContinue
  Write-Host 'Removed Daymark shortcuts.'
  return
}

$shell = New-Object -ComObject WScript.Shell
foreach ($path in @($desktop, $startup)) {
  $lnk = $shell.CreateShortcut($path)
  $lnk.TargetPath = "$env:SystemRoot\System32\wscript.exe"
  $lnk.Arguments = "`"$vbs`""
  $lnk.WorkingDirectory = $root
  $lnk.IconLocation = "$icon,0"
  $lnk.Description = 'Daymark - Make room for what matters.'
  $lnk.Save()
}
Write-Host "Desktop shortcut: $desktop"
Write-Host "Starts at sign-in: $startup"
