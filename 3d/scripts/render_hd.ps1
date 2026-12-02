# HD stills of IRIS Tower 1 Flat D (Cycles, CPU). Outputs to mav-ios/3d/build/renders/.
$blender = "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"
$root = "C:\Users\Srikrishna\Desktop\Design Projects\New folder\mav-ios\3d"
$plan = "$root\plans\iris_t1_flatD_shell.json"
$out = "$root\build\renders"
New-Item -ItemType Directory -Force $out | Out-Null
$env:MAV_NOEXPORT = "1"
$env:MAV_ROOMLIGHT = "10"

function Render($variant, $name, $samples, $res, $cut, $cam, $ceiling) {
  $env:MAV_SAMPLES = $samples; $env:MAV_RES = $res; $env:MAV_CUT = $cut; $env:MAV_CAM = $cam; $env:MAV_CEILING = $ceiling
  $t = Get-Date
  & $blender -b --factory-startup --python "$root\scripts\build_flat.py" -- $plan $variant "x.usdz" --preview "$out\$name.png" 2>&1 |
    Select-String "PREVIEW_OK|Error|Traceback" | ForEach-Object { $_.Line }
  "{0} done in {1:n1} min" -f $name, ((Get-Date) - $t).TotalMinutes
}

Render "contemporary" "iris-flatD-overview-contemporary" "64" "1600x1000" "1.25" "" ""
Render "warm"         "iris-flatD-overview-warm"         "64" "1600x1000" "1.25" "" ""
Render "contemporary" "iris-flatD-living-dining"         "128" "1600x900"  ""     "19.0,11.4,1.5,6.84,9.13,1.0,20" "1"
"ALL_RENDERS_DONE"
