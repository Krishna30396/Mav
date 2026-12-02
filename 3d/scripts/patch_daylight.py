"""One-off patch: Day / Evening lighting for walk mode (Day = natural light, default)."""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
W = os.path.join(HERE, "..", "web")

# ---- interior.js: a light level that scales the pool, cove strip and downlight lenses
p = os.path.join(W, "interior.js"); s = open(p, encoding="utf-8").read()
s = s.replace("""    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.72, 0.42).multiplyScalar(4.0), toneMapped: true });
    group.add(new THREE.Mesh(mergeGeometries(strip), glow));""",
"""    glowStrip.color.copy(STRIP_ON);
    group.add(new THREE.Mesh(mergeGeometries(strip), glowStrip));""")
s = s.replace("""  const rooms = plan.rooms.filter""", """  const STRIP_ON = new THREE.Color(1.0, 0.72, 0.42).multiplyScalar(4.0);
  const LENS_ON = new THREE.Color(1.0, 0.8, 0.55).multiplyScalar(7);
  const glowStrip = new THREE.MeshBasicMaterial({ color: STRIP_ON.clone() });
  let level = 1;                       // 1 = evening (lights on), ~0.12 = daytime (lights barely on)
  const rooms = plan.rooms.filter""", 1)
s = s.replace("const lensMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.8, 0.55).multiplyScalar(7) });",
              "const lensMat = new THREE.MeshBasicMaterial({ color: LENS_ON.clone() });")
s = s.replace("L.intensity = (id === roomId ? 40 : 22) * dens * (s.cove ? 1.1 : 1);",
              "L.intensity = (id === roomId ? 40 : 22) * dens * (s.cove ? 1.1 : 1) * level;")
s = s.replace("key.intensity = 28 * Math.min(", "key.intensity = level * 28 * Math.min(")
s = s.replace("  return { group, focus, lightSpots };", """  let lastFocus = null;
  const focusRaw = focus;
  function setLevel(k) {
    level = k;
    glowStrip.color.copy(STRIP_ON).multiplyScalar(Math.max(0.05, k));
    lensMat.color.copy(LENS_ON).multiplyScalar(Math.max(0.08, k));
    if (lastFocus) focusRaw(...lastFocus);
  }
  return { group, focus: (...a) => { lastFocus = a; focusRaw(...a); }, setLevel, lightSpots };""")
open(p, "w", encoding="utf-8").write(s)

# ---- viewer.js: presets + toggle
p = os.path.join(W, "viewer.js"); v = open(p, encoding="utf-8").read()
old = """  scene.environmentIntensity = 0.22;                 // keep reflections, drop the blue sky fill
  hemi.color.set('#ffe9cf'); hemi.groundColor.set('#d9c4a6'); hemi.intensity = 0.55;   // warm bounce
  sun.intensity = 4.2;
  renderer.toneMappingExposure = 1.08;
  bloom.enabled = true;"""
new = """  setLight(lightMode);
  bloom.enabled = true;"""
assert old in v, "enterWalk block"
v = v.replace(old, new)
v = v.replace("let saved = null;", """let saved = null;
let lightMode = 'day';
/** Day: sunlight through the windows + soft sky, artificial light almost off. Evening: warm downlights + cove. */
function setLight(mode) {
  lightMode = mode;
  if (mode === 'day') {
    scene.environmentIntensity = 0.55;
    hemi.color.set('#f4f1ea'); hemi.groundColor.set('#cfc6b8'); hemi.intensity = 0.55;
    sun.color.set('#fff6ea'); sun.intensity = 6.5;
    renderer.toneMappingExposure = 1.0;
    bloom.strength = 0.12;
    interior.setLevel(0.12);
  } else {
    scene.environmentIntensity = 0.18;
    hemi.color.set('#ffe9cf'); hemi.groundColor.set('#d9c4a6'); hemi.intensity = 0.4;
    sun.color.set('#ffcf9a'); sun.intensity = 1.2;
    renderer.toneMappingExposure = 1.05;
    bloom.strength = 0.25;
    interior.setLevel(1);
  }
  const b = document.querySelector('#walk-light');
  if (b) b.textContent = mode === 'day' ? 'Evening' : 'Day';
}""")
v = v.replace("$('#walk-skip').onclick = () => walk.skip();",
              "$('#walk-skip').onclick = () => walk.skip();\n$('#walk-light').onclick = () => setLight(lightMode === 'day' ? 'evening' : 'day');")
open(p, "w", encoding="utf-8").write(v)

p = os.path.join(W, "index.html"); h = open(p, encoding="utf-8").read()
h = h.replace('<button class="chip" id="walk-skip">Skip</button>',
              '<button class="chip" id="walk-light">Evening</button>\n    <button class="chip" id="walk-skip">Skip</button>')
open(p, "w", encoding="utf-8").write(h)
print("patched")
