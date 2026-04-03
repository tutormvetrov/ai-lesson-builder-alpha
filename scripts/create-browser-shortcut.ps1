param(
  [string]$ShortcutName = "AI Lesson Builder",
  [string]$Url = "http://localhost:3000",
  [string]$DestinationDirectory = "",
  [switch]$Overwrite
)

$ErrorActionPreference = "Stop"

if (-not $DestinationDirectory) {
  $DestinationDirectory = [Environment]::GetFolderPath("Desktop")
}

Add-Type -AssemblyName System.Drawing

function New-LessonBuilderPng {
  param(
    [string]$PngPath
  )

  $size = 256
  $bitmap = New-Object System.Drawing.Bitmap $size, $size
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit

  try {
    $background = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
      (New-Object System.Drawing.Point 0, 0),
      (New-Object System.Drawing.Point $size, $size),
      ([System.Drawing.Color]::FromArgb(16, 73, 164)),
      ([System.Drawing.Color]::FromArgb(43, 145, 255))
    )
    $graphics.FillRectangle($background, 0, 0, $size, $size)

    $cardBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(245, 249, 255))
    $cardRect = New-Object System.Drawing.RectangleF 42, 34, 172, 188
    $graphics.FillRectangle($cardBrush, $cardRect)

    $lineBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(16, 73, 164))
    foreach ($offset in 0..4) {
      $graphics.FillRectangle($lineBrush, 64, 74 + ($offset * 24), 108, 8)
    }

    $bubbleBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
    $graphics.FillEllipse($bubbleBrush, 146, 138, 68, 54)
    $graphics.FillPolygon(
      $bubbleBrush,
      [System.Drawing.Point[]]@(
        (New-Object System.Drawing.Point 152, 181),
        (New-Object System.Drawing.Point 170, 177),
        (New-Object System.Drawing.Point 158, 196)
      )
    )

    $font = New-Object System.Drawing.Font("Segoe UI", 22, [System.Drawing.FontStyle]::Bold)
    $textBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(16, 73, 164))
    $format = New-Object System.Drawing.StringFormat
    $format.Alignment = [System.Drawing.StringAlignment]::Center
    $format.LineAlignment = [System.Drawing.StringAlignment]::Center
    $graphics.DrawString("AI", $font, $textBrush, (New-Object System.Drawing.RectangleF 146, 138, 68, 54), $format)

    $bitmap.Save($PngPath, [System.Drawing.Imaging.ImageFormat]::Png)
  }
  finally {
    if ($null -ne $format) { $format.Dispose() }
    if ($null -ne $font) { $font.Dispose() }
    if ($null -ne $textBrush) { $textBrush.Dispose() }
    if ($null -ne $bubbleBrush) { $bubbleBrush.Dispose() }
    if ($null -ne $lineBrush) { $lineBrush.Dispose() }
    if ($null -ne $cardBrush) { $cardBrush.Dispose() }
    if ($null -ne $background) { $background.Dispose() }
    $graphics.Dispose()
    $bitmap.Dispose()
  }
}

function Convert-PngToIco {
  param(
    [string]$PngPath,
    [string]$IcoPath
  )

  $pngBytes = [System.IO.File]::ReadAllBytes($PngPath)
  $stream = [System.IO.File]::Open($IcoPath, [System.IO.FileMode]::Create)
  $writer = New-Object System.IO.BinaryWriter($stream)

  try {
    $writer.Write([UInt16]0)
    $writer.Write([UInt16]1)
    $writer.Write([UInt16]1)
    $writer.Write([Byte]0)
    $writer.Write([Byte]0)
    $writer.Write([Byte]0)
    $writer.Write([Byte]0)
    $writer.Write([UInt16]1)
    $writer.Write([UInt16]32)
    $writer.Write([UInt32]$pngBytes.Length)
    $writer.Write([UInt32]22)
    $writer.Write($pngBytes)
  }
  finally {
    $writer.Dispose()
    $stream.Dispose()
  }
}

$safeName = ($ShortcutName -replace '[\\/:*?"<>|]', '').Trim()
$iconPath = Join-Path $DestinationDirectory "$safeName.ico"
$pngPath = Join-Path $DestinationDirectory "$safeName.png"
$shortcutPath = Join-Path $DestinationDirectory "$safeName.url"

if ((-not $Overwrite) -and ((Test-Path $iconPath) -or (Test-Path $shortcutPath))) {
  throw "Shortcut or icon already exists. Re-run with -Overwrite to replace them."
}

New-LessonBuilderPng -PngPath $pngPath
Convert-PngToIco -PngPath $pngPath -IcoPath $iconPath
Remove-Item -LiteralPath $pngPath -Force

$shortcutContents = @(
  "[InternetShortcut]",
  "URL=$Url",
  "IconFile=$iconPath",
  "IconIndex=0"
)

Set-Content -LiteralPath $shortcutPath -Value $shortcutContents -Encoding ASCII

Write-Output "Shortcut: $shortcutPath"
Write-Output "Icon: $iconPath"
