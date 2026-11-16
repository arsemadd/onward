# Renders the Daymark compass icon at every size the app, PWA, extension and Windows shortcut need.
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $PSScriptRoot

function New-DaymarkIcon([int]$size) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.Clear([System.Drawing.Color]::Transparent)
  $s = $size / 100.0

  $r = 22 * $s; $d = 2 * $r; $w = $size - 1
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $path.AddArc(0, 0, $d, $d, 180, 90); $path.AddArc($w - $d, 0, $d, $d, 270, 90)
  $path.AddArc($w - $d, $w - $d, $d, $d, 0, 90); $path.AddArc(0, $w - $d, $d, $d, 90, 90)
  $path.CloseFigure()
  $g.FillPath((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(39, 58, 90))), $path)

  $pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(232, 240, 235)), ([Math]::Max(1.5, 4.2 * $s))
  $g.DrawEllipse($pen, 22 * $s, 22 * $s, 56 * $s, 56 * $s)

  $c = 50 * $s
  $top = @((New-Object System.Drawing.PointF $c, (27 * $s)), (New-Object System.Drawing.PointF ($c + 7 * $s), $c), (New-Object System.Drawing.PointF ($c - 7 * $s), $c))
  $bottom = @((New-Object System.Drawing.PointF $c, (73 * $s)), (New-Object System.Drawing.PointF ($c + 7 * $s), $c), (New-Object System.Drawing.PointF ($c - 7 * $s), $c))
  $g.FillPolygon((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(150, 214, 182))), $top)
  $g.FillPolygon((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(214, 232, 222))), $bottom)
  $dot = 6 * $s
  $g.FillEllipse([System.Drawing.Brushes]::White, $c - $dot / 2, $c - $dot / 2, $dot, $dot)
  $g.Dispose()
  return $bmp
}

function Save-Png($bmp, $file) {
  New-Item -ItemType Directory -Force -Path (Split-Path $file) | Out-Null
  $bmp.Save($file, [System.Drawing.Imaging.ImageFormat]::Png)
}

function Get-PngBytes($bmp) {
  $ms = New-Object System.IO.MemoryStream
  $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
  return ,$ms.ToArray()
}

# ICO with embedded PNG frames (supported since Windows Vista).
function Save-Ico([int[]]$sizes, $file) {
  $frames = foreach ($sz in $sizes) { ,(Get-PngBytes (New-DaymarkIcon $sz)) }
  $fs = [System.IO.File]::Create($file)
  $bw = New-Object System.IO.BinaryWriter $fs
  $bw.Write([UInt16]0); $bw.Write([UInt16]1); $bw.Write([UInt16]$sizes.Count)
  $offset = 6 + 16 * $sizes.Count
  for ($i = 0; $i -lt $sizes.Count; $i++) {
    $sz = $sizes[$i]; $len = $frames[$i].Length
    $bw.Write([byte]($(if ($sz -ge 256) { 0 } else { $sz }))); $bw.Write([byte]($(if ($sz -ge 256) { 0 } else { $sz })))
    $bw.Write([byte]0); $bw.Write([byte]0); $bw.Write([UInt16]1); $bw.Write([UInt16]32)
    $bw.Write([UInt32]$len); $bw.Write([UInt32]$offset); $offset += $len
  }
  foreach ($f in $frames) { $bw.Write($f) }
  $bw.Close()
}

Save-Png (New-DaymarkIcon 512) "$root\public\daymark-512.png"
Save-Png (New-DaymarkIcon 192) "$root\public\daymark-192.png"
Save-Png (New-DaymarkIcon 180) "$root\src\app\apple-icon.png"
Save-Png (New-DaymarkIcon 128) "$root\extension\icon.png"
Save-Ico @(16, 32, 48, 64, 256) "$root\public\daymark.ico"
Save-Ico @(16, 32, 48) "$root\src\app\favicon.ico"
Write-Output "Icons written"
