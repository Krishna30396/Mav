// Cinematic tour: a smooth, pre-planned camera move through the flat (no walking, no head-bob).
// The whole move is planned once as a dense table of camera poses (60 per second), then low-pass
// filtered, so playback is perfectly smooth and the same every time (also used to render it to video).
// In each room the camera settles at an estate-photo corner and pans slowly across the room,
// alternating left → right and right → left, then glides through the doorway to the next room.

const CAM_H = 1.45;          // camera height (m)
const SPEED = 0.95;          // glide speed between rooms (m/s)
const RAMP = 1.3;            // s to ease in / out of each glide
const PAN_T = 5.5;           // s spent panning in each room
const PAN_DEG = 24;          // pan half-angle either side of the room's focal piece
const DOLLY = 0.35;          // m the camera drifts forward during a pan
const HZ = 60;

export function createTour(ctx) {
  const { THREE, camera, controls, walk, P, focal, blocked, onEnter, onExit, onRoom, onState } = ctx;
  const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  const lerpAng = (a, b, k) => a + wrap(b - a) * k;
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const smoother = (x) => x * x * x * (x * (x * 6 - 15) + 10);
  const yawTo = (from, to) => Math.atan2(-(to[0] - from[0]), (to[1] - from[1]));   // plan dx,dy → camera yaw (three: -Z is north)

  let poses = null, chapters = [], total = 0;
  let active = false, playing = false, t = 0, here = null;

  /** Trapezoid speed profile: arc length covered after time tt on a glide of length L. */
  function glide(L) {
    const v = SPEED, ta = Math.min(RAMP, L / v);           // short glides never reach full speed
    const T = L / v + ta;
    const s = (tt) => {
      const a = v / ta;                                     // a·ta = v ; distance during ramp = v·ta/2
      if (tt <= ta) return 0.5 * a * tt * tt;
      if (tt >= T - ta) { const r = T - tt; return L - 0.5 * a * r * r; }
      return 0.5 * v * ta + v * (tt - ta);
    };
    return { T, s };
  }

  function build(order) {
    const raw = [];                // { x, y, yaw, pitch }
    chapters = [];
    const push = (x, y, yaw, pitch) => raw.push({ x, y, yaw, pitch });
    const e = walk.debug.entry;
    let pos = e.outside, yaw = yawTo(e.outside, e.door), room = e.room, first = true, dir = 1;
    for (const id of order) {
      const target = walk.byId[id];
      if (!target) continue;
      const pts = first ? [e.outside, e.door, e.inside] : [pos];
      const r = walk.debug.route(first ? e.room : room, first ? e.inside : pos, id);
      if (r) pts.push(...r.slice(1));
      const vp = walk.viewpoint(target, pts[pts.length - 1]);
      pts.push(vp.stand);
      // pan: settle on the room's focal piece, then sweep across it
      const fy = yawTo(vp.stand, vp.look);
      const pan0 = fy - dir * THREE.MathUtils.degToRad(PAN_DEG), pan1 = fy + dir * THREE.MathUtils.degToRad(PAN_DEG);
      const lookH = ctx.focalHeight ?? 0.9;
      const pitch = THREE.MathUtils.clamp(Math.atan2(lookH - CAM_H, dist(vp.stand, vp.look)), -0.2, -0.05);

      // ---- glide along the route
      const clean = [];
      for (const p of pts) if (!clean.length || dist(clean[clean.length - 1], p) > 0.15) clean.push(p);
      if (clean.length >= 2) {
        chapters.push({ id, name: target.name, t: raw.length / HZ });
        const curve = new THREE.CatmullRomCurve3(clean.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'centripetal', 0.5);
        const L = curve.getLength(), g = glide(L), n = Math.ceil(g.T * HZ);
        const yaw0 = yaw;
        for (let i = 0; i <= n; i++) {
          const tt = Math.min(g.T, i / HZ), s = g.s(tt), u = Math.min(1, s / L);
          const p = curve.getPointAt(u), ahead = curve.getPointAt(Math.min(1, (s + 1.4) / L));
          const travel = ahead.distanceTo(p) > 0.05 ? yawTo([p.x, p.y], [ahead.x, ahead.y]) : yaw0;
          // look the way we're going, easing in from where we were looking and out to the pan's first angle
          const kin = smoother(THREE.MathUtils.clamp(tt / 1.6, 0, 1));
          const kout = smoother(THREE.MathUtils.clamp((tt - (g.T - 2.4)) / 2.4, 0, 1));
          const yw = lerpAng(lerpAng(yaw0, travel, kin), pan0, kout);
          push(p.x, p.y, yw, THREE.MathUtils.lerp(-0.05, pitch, kout));
        }
      } else chapters.push({ id, name: target.name, t: raw.length / HZ });
      // ---- pan, drifting slowly forward
      const fwd = [vp.look[0] - vp.stand[0], vp.look[1] - vp.stand[1]], fl = Math.hypot(...fwd) || 1;
      const end = [vp.stand[0] + (fwd[0] / fl) * DOLLY, vp.stand[1] + (fwd[1] / fl) * DOLLY];
      const dolly = blocked?.(...end) ? 0 : 1;
      const n = Math.ceil(PAN_T * HZ);
      for (let i = 1; i <= n; i++) {
        const k = smoother(i / n);
        push(vp.stand[0] + (end[0] - vp.stand[0]) * k * dolly, vp.stand[1] + (end[1] - vp.stand[1]) * k * dolly, lerpAng(pan0, pan1, k), pitch);
      }
      const last = raw[raw.length - 1];
      pos = [last.x, last.y]; yaw = last.yaw; room = id; first = false; dir = -dir;
    }
    // unwrap yaw, then low-pass everything (gaussian), so no corner of the path is ever felt
    for (let i = 1; i < raw.length; i++) raw[i].yaw = raw[i - 1].yaw + wrap(raw[i].yaw - raw[i - 1].yaw);
    const smooth = (key, sigma) => {
      const r = Math.ceil(sigma * HZ * 3), w = [];
      for (let k = -r; k <= r; k++) w.push(Math.exp(-0.5 * (k / (sigma * HZ)) ** 2));
      return raw.map((_, i) => {
        let a = 0, ws = 0;
        for (let k = -r; k <= r; k++) { const j = Math.min(raw.length - 1, Math.max(0, i + k)); a += raw[j][key] * w[k + r]; ws += w[k + r]; }
        return a / ws;
      });
    };
    const X = smooth('x', 0.18), Y = smooth('y', 0.18), YW = smooth('yaw', 0.45), PT = smooth('pitch', 0.45);
    poses = raw.map((_, i) => ({ x: X[i], y: Y[i], yaw: YW[i], pitch: PT[i] }));
    total = (poses.length - 1) / HZ;
  }

  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  /** Put the camera at tour time tt (seconds). */
  function apply(tt) {
    const f = THREE.MathUtils.clamp(tt * HZ, 0, poses.length - 1), i = Math.floor(f), k = f - i;
    const a = poses[i], b = poses[Math.min(poses.length - 1, i + 1)];
    camera.position.copy(P(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, CAM_H));
    euler.set(a.pitch + (b.pitch - a.pitch) * k, a.yaw + (b.yaw - a.yaw) * k, 0);
    camera.quaternion.setFromEuler(euler);
    const r = walk.roomAt(camera.position.x, -camera.position.z);
    if (r && r !== here) { here = r; onRoom?.(r); }
  }

  function start(order, fromId) {
    if (!poses) build(order);
    if (!active) {
      active = true; here = null;
      onEnter?.();
      controls.enabled = false;
      camera.fov = innerWidth < innerHeight ? 68 : 58;
      camera.near = 0.05;
      camera.updateProjectionMatrix();
    }
    const ch = fromId && chapters.find((c) => c.id === fromId);
    t = ch ? ch.t : 0;
    playing = true;
    apply(t);
    onState?.();
  }
  function step(dt) {
    if (!active || !playing) return;
    t = Math.min(total, t + dt);
    apply(t);
    if (t >= total) { playing = false; onState?.(); }
  }
  function exit() {
    active = false; playing = false; here = null;
    controls.enabled = true;
    camera.near = 0.1;
    onExit?.();
  }
  return {
    get active() { return active; }, get playing() { return playing; }, get t() { return t; }, get total() { return total; },
    get chapters() { return chapters; }, get room() { return here; },
    start, step, exit, apply,
    toggle() { if (t >= total) t = 0; playing = !playing; onState?.(); },
    seek(tt) { t = THREE.MathUtils.clamp(tt, 0, total); apply(t); onState?.(); },
  };
}
