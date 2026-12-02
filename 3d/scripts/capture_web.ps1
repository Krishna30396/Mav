# Screenshot the web viewer from the same cameras as the Blender stills (headless Chrome).
$chrome = "C:\Program Files\Google\Chrome\Application\chrome.exe"
$root = "C:\Users\Srikrishna\Desktop\Design Projects\New folder\mav-ios\3d"
$out = "$root\build\compare"
New-Item -ItemType Directory -Force $out | Out-Null
$cams = Get-Content "$root\build\compare_cams.json" | ConvertFrom-Json
$base = "http://localhost:5620/web/index.html?clean=1"
$shots = @(
  @{ name = "web-overview-contemporary"; size = "1600,1000"; q = "&style=contemporary&cam=$($cams.overview)" },
  @{ name = "web-overview-warm";         size = "1600,1000"; q = "&style=warm&cam=$($cams.overview)" },
  @{ name = "web-living-dining";         size = "1600,900";  q = "&style=contemporary&walls=full&cam=$($cams.interior)" }
)
foreach ($s in $shots) {
  $png = "$out\$($s.name).png"
  $tmp = "C:\Temp\mavcap\$($s.name).png"
  New-Item -ItemType Directory -Force "C:\Temp\mavcap" | Out-Null
  if (Test-Path $tmp) { Remove-Item $tmp }
  & $chrome --headless=new --disable-gpu-sandbox --ignore-gpu-blocklist --enable-unsafe-swiftshader `
    --hide-scrollbars --force-device-scale-factor=1 --window-size=$($s.size) `
    --virtual-time-budget=45000 --run-all-compositor-stages-before-draw `
    --user-data-dir=C:\Temp\mavcap\p_$($s.name) --screenshot=$tmp "$base$($s.q)" 2>$null
  Start-Sleep -Seconds 3
  if (Test-Path $tmp) { Copy-Item $tmp $png -Force }
  if (Test-Path $png) { "{0} {1} KB" -f $s.name, [math]::Round((Get-Item $png).Length / 1KB) } else { "$($s.name) FAILED" }
}
