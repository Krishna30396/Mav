# Capture walk-mode arrival views (headless Chrome, 1600x900) into build/compare.
$chrome = "C:\Program Files\Google\Chrome\Application\chrome.exe"
$out = "C:\Users\Srikrishna\Desktop\Design Projects\New folder\mav-ios\3d\build\compare"
New-Item -ItemType Directory -Force "C:\Temp\mavcap" | Out-Null
foreach ($room in "living", "dining", "mbed", "drawing", "kitchen", "tv") {
  $tmp = "C:\Temp\mavcap\walk-$room.png"
  if (Test-Path $tmp) { Remove-Item $tmp }
  $u = "http://localhost:5620/web/index.html?clean=1&walk=$room&instant=1"
  Start-Process $chrome -ArgumentList '--headless=new', '--window-size=1600,900', '--hide-scrollbars', '--force-device-scale-factor=1',
    '--virtual-time-budget=150000', "--user-data-dir=C:\Temp\mavcap\pw_$room", "--screenshot=$tmp", "`"$u`"" -Wait -WindowStyle Hidden
  if (Test-Path $tmp) { Copy-Item $tmp "$out\walk-$room.png" -Force; "$room ok" } else { "$room FAILED" }
}

$tmp = "C:\Temp\mavcap\plan-top.png"; if (Test-Path $tmp) { Remove-Item $tmp }
Start-Process $chrome -ArgumentList '--headless=new', '--window-size=1600,1100', '--hide-scrollbars', '--force-device-scale-factor=1',
  '--virtual-time-budget=150000', "--user-data-dir=C:\Temp\mavcap\pw_top", "--screenshot=$tmp", "`"http://localhost:5620/web/index.html?clean=1&view=top`"" -Wait -WindowStyle Hidden
if (Test-Path $tmp) { Copy-Item $tmp "$out\plan-top.png" -Force; "top ok" } else { "top FAILED" }
