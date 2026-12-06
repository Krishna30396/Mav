// Walk-through mode: eye-level POV that walks from the front door, through real doorways,
// into a chosen room; then drag to look around and tap the floor to step elsewhere.
// Routing uses only the measured plan: every door / opening / slider joins the two rooms on
// either side of it; open-plan seams (living–dining) join too.

const EYE = 1.6;            // eye height (m)
const SPEED = 1.05;         // walking speed (m/s): an unhurried indoor pace
const LOOK_AHEAD = 1.6;     // m of path ahead the head turns towards
const BOB = 0.012;          // head-bob amplitude (m)

export function createWalk(ctx) {
  const { THREE, camera, controls, renderer, plan, P, onEnter, onExit, onRoom, floorMeshes } = ctx;

  // ---------------------------------------------------------------- rooms
  const rooms = plan.rooms.map((r) => {
    const xs = r.poly.map((p) => p[0]), ys = r.poly.map((p) => p[1]);
    return { ...r, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  });
  const byId = Object.fromEntries(rooms.map((r) => [r.id, r]));
  const roomAt = (x, y) => rooms.find((r) => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1) || null;
  const centre = (r) => [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2];
  const clampIn = (r, x, y, m = 0.45) => [Math.min(r.x1 - m, Math.max(r.x0 + m, x)), Math.min(r.y1 - m, Math.max(r.y0 + m, y))];

  // ---------------------------------------------------------------- graph: room → [{to, via: [points]}]
  const adj = Object.fromEntries(rooms.map((r) => [r.id, []]));
  let entry = null;   // { room, outside: [x,y], door: [x,y], inside: [x,y] }
  for (const o of plan.openings) {
    if (!['door', 'opening', 'slider'].includes(o.kind)) continue;
    const [x0, y0, x1, y1] = o.rect;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const n = o.axis === 'x' ? [0, 1] : [1, 0];           // wall normal
    const d = 0.55;
    const a = [cx - n[0] * d, cy - n[1] * d], b = [cx + n[0] * d, cy + n[1] * d];
    const ra = roomAt(...a), rb = roomAt(...b);
    if (ra && rb && ra !== rb) {
      adj[ra.id].push({ to: rb.id, via: [a, [cx, cy], b], door: o.id });
      adj[rb.id].push({ to: ra.id, via: [b, [cx, cy], a], door: o.id });
    } else if (o.id === 'main_door' && (ra || rb)) {
      const inside = ra ? a : b, outside = ra ? [cx + (cx - a[0]) * 3, cy + (cy - a[1]) * 3] : [cx + (cx - b[0]) * 3, cy + (cy - b[1]) * 3];
      entry = { room: (ra || rb).id, outside, door: [cx, cy], inside };
    }
  }
  // open-plan seams: rooms whose rectangles share an edge with no wall between them
  for (const ra of rooms) for (const rb of rooms) {
    if (ra === rb || ra.kind === 'out' || rb.kind === 'out') continue;
    if (Math.abs(ra.x1 - rb.x0) < 0.02) {
      const lo = Math.max(ra.y0, rb.y0), hi = Math.min(ra.y1, rb.y1);
      if (hi - lo > 1.0 && !adj[ra.id].some((e) => e.to === rb.id)) {
        const y = (lo + hi) / 2, x = ra.x1;
        adj[ra.id].push({ to: rb.id, via: [[x - 0.6, y], [x + 0.6, y]], door: 'seam' });
        adj[rb.id].push({ to: ra.id, via: [[x + 0.6, y], [x - 0.6, y]], door: 'seam' });
      }
    }
  }
  if (!entry) entry = { room: rooms[0].id, outside: centre(rooms[0]), door: centre(rooms[0]), inside: centre(rooms[0]) };

  const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);

  /** Dijkstra over rooms; returns the list of plan points from `fromPt` in `fromRoom` to `toRoom`. */
  function route(fromRoom, fromPt, toRoom) {
    const best = { [fromRoom]: { cost: 0, pt: fromPt, prev: null, via: null } };
    const open = new Set([fromRoom]), done = new Set();
    while (open.size) {
      let cur = null;
      for (const id of open) if (!cur || best[id].cost < best[cur].cost) cur = id;
      open.delete(cur); done.add(cur);
      if (cur === toRoom) break;
      for (const e of adj[cur]) {
        if (done.has(e.to)) continue;
        const c = best[cur].cost + dist(best[cur].pt, e.via[0]) + dist(e.via[0], e.via[e.via.length - 1]);
        if (!best[e.to] || c < best[e.to].cost) {
          best[e.to] = { cost: c, pt: e.via[e.via.length - 1], prev: cur, via: e.via };
          open.add(e.to);
        }
      }
    }
    if (!best[toRoom]) return null;
    const chain = [];
    for (let id = toRoom; best[id].prev; id = best[id].prev) chain.unshift(best[id].via);
    return [fromPt, ...chain.flat()];
  }

  /** Where to stop in a room and what to look at: a little inside the doorway you came through. */
  function viewpoint(room, arrivedAt) {
    const f = ctx.focal?.[room.id];
    if (f) {
      // stand in the reachable corner farthest from the room's focal piece, look at it (estate-photo framing)
      const m = 0.65;
      const cands = [[room.x0 + m, room.y0 + m], [room.x1 - m, room.y0 + m], [room.x0 + m, room.y1 - m], [room.x1 - m, room.y1 - m],
        [(room.x0 + room.x1) / 2, room.y0 + m], [(room.x0 + room.x1) / 2, room.y1 - m], [room.x0 + m, (room.y0 + room.y1) / 2], [room.x1 - m, (room.y0 + room.y1) / 2]];
      // keep clear of tall furniture and of door swings (an open leaf would fill the frame)
      const doors = plan.openings.filter((o) => o.kind === 'door').map((o) => [(o.rect[0] + o.rect[2]) / 2, (o.rect[1] + o.rect[3]) / 2]);
      const clear = (p) => !(ctx.blocked?.(p[0], p[1])) && doors.every((q) => dist(p, q) > 1.25);
      let best = null, bd = -1;
      for (const p of cands) { const d = dist(p, f) - 0.15 * dist(p, arrivedAt); if (clear(p) && d > bd) { bd = d; best = p; } }
      if (best) return { stand: best, look: f };
    }
    const c = centre(room);
    const w = room.x1 - room.x0, d = room.y1 - room.y0;
    const dir = [c[0] - arrivedAt[0], c[1] - arrivedAt[1]];
    const L = Math.hypot(...dir) || 1;
    const step = Math.min(L * 0.5, 0.6 + Math.min(w, d) * 0.06);   // just inside the doorway, like an estate photographer
    const stand = clampIn(room, arrivedAt[0] + (dir[0] / L) * step, arrivedAt[1] + (dir[1] / L) * step, 0.5);
    // look across the room towards its far side, slightly down
    const look = [arrivedAt[0] + (dir[0] / L) * (L + Math.max(w, d) * 0.35), arrivedAt[1] + (dir[1] / L) * (L + Math.max(w, d) * 0.35)];
    return { stand, look };
  }

  // ---------------------------------------------------------------- state
  let active = false, here = null, anim = null;
  let yaw = 0, pitch = -0.08;
  const tmp = new THREE.Vector3();

  function setLookFromTarget(target) {
    tmp.copy(target).sub(camera.position);
    yaw = Math.atan2(-tmp.x, -tmp.z);
    pitch = Math.atan2(tmp.y, Math.hypot(tmp.x, tmp.z));
  }
  function applyLook() {
    camera.quaternion.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
  }

  /** Animate along plan points (all at eye height). */
  function walkAlong(points, look, onDone) {
    const pts = [];
    for (const p of points) {      // drop near-duplicates (catmull-rom hates them)
      if (!pts.length || dist(pts[pts.length - 1], p) > 0.15) pts.push(p);
    }
    if (pts.length < 2) pts.push([pts[0][0] + 0.01, pts[0][1]]);
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y]) => P(x, y, EYE)), false, 'centripetal', 0.5);
    const length = curve.getLength();
    const lookV = P(look[0], look[1], ctx.focalHeight ?? 0.95);
    anim = { curve, length, s: 0, lookV, onDone, q0: camera.quaternion.clone() };
  }

  function step(dt) {
    if (!anim) return;
    const a = anim;
    a.s = Math.min(a.length, a.s + dt * SPEED * (a.s < 0.8 ? 0.55 + a.s * 0.56 : 1));   // ease in
    const u = a.s / a.length;
    const pos = a.curve.getPointAt(u);
    pos.y += Math.sin(a.s * Math.PI * 2 / 0.72) * BOB * Math.min(1, (a.length - a.s) / 0.8);
    camera.position.copy(pos);
    // head looks along the path, then turns to the room view over the last 2.2 m
    const ahead = a.curve.getPointAt(Math.min(1, (a.s + LOOK_AHEAD) / a.length));
    ahead.y = EYE - 0.12;
    const blend = THREE.MathUtils.smoothstep(a.s, a.length - 2.2, a.length);
    const target = ahead.lerp(a.lookV, blend);
    const m = new THREE.Matrix4().lookAt(camera.position, target, camera.up);
    const q = new THREE.Quaternion().setFromRotationMatrix(m);
    camera.quaternion.slerp(q, Math.min(1, dt * 3.2));
    const r = roomAt(pos.x, -pos.z);
    if (r && r !== here) { here = r; onRoom?.(r); }
    if (a.s >= a.length) {
      anim = null;
      setLookFromTarget(a.lookV);
      pitch = Math.max(-0.12, Math.min(0.02, pitch));   // eye-level, slightly down
      applyLook();                                         // finish the head turn into the room
      a.onDone?.();
    }
  }

  // ---------------------------------------------------------------- public: walk to a room
  function walkTo(roomId) {
    const target = byId[roomId];
    if (!target) return;
    const first = !active;
    if (first) {
      active = true;
      onEnter?.();
      controls.enabled = false;
      camera.fov = innerWidth < innerHeight ? 70 : 62;
      camera.near = 0.05;
      camera.updateProjectionMatrix();
      const [ox, oy] = entry.outside;
      camera.position.copy(P(ox, oy, EYE));
      camera.lookAt(P(entry.door[0], entry.door[1], EYE - 0.1));
      here = null;
    }
    const fromRoom = first ? entry.room : (here?.id || entry.room);
    const fromPt = [camera.position.x, -camera.position.z];
    let pts = first ? [entry.outside, entry.door, entry.inside] : [fromPt];
    const r = route(first ? entry.room : fromRoom, first ? entry.inside : fromPt, roomId);
    if (r) pts = pts.concat(r.slice(1));
    const arrived = pts[pts.length - 1];
    const vp = viewpoint(target, arrived);
    pts.push(vp.stand);
    walkAlong(pts, vp.look);
  }

  /** Walk to an arbitrary floor point (tap to step). */
  function walkToPoint(x, y) {
    const r = roomAt(x, y);
    if (!r || !here) return;
    const fromPt = [camera.position.x, -camera.position.z];
    const path = r === here ? [fromPt] : (route(here.id, fromPt, r.id) || [fromPt]);
    const dest = clampIn(r, x, y, 0.35);
    // keep looking the way we were heading
    const dir = [dest[0] - fromPt[0], dest[1] - fromPt[1]];
    const L = Math.hypot(...dir) || 1;
    walkAlong([...path, dest], [dest[0] + (dir[0] / L) * 3, dest[1] + (dir[1] / L) * 3]);
  }

  function exit() {
    active = false; anim = null; here = null;
    controls.enabled = true;
    camera.near = 0.1;
    onExit?.();
  }

  // ---------------------------------------------------------------- look + tap-to-step input
  const el = renderer.domElement;
  let drag = null;
  el.addEventListener('pointerdown', (e) => {
    if (!active) return;
    drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now() };
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (!active || !drag || anim) return;
    const k = 0.0042 * (camera.fov / 60);
    yaw += (e.clientX - drag.x) * k;
    pitch = Math.max(-1.1, Math.min(0.9, pitch + (e.clientY - drag.y) * k));
    drag.x = e.clientX; drag.y = e.clientY;
    applyLook();
  });
  el.addEventListener('pointerup', (e) => {
    if (!active || !drag) return;
    const moved = Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0);
    drag = null;
    if (moved > 6 || anim) return;
    // tap: step to that spot on the floor
    const nd = new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(nd, camera);
    const hit = ray.intersectObjects(floorMeshes, false)[0];
    if (hit && hit.distance < 25) walkToPoint(hit.point.x, -hit.point.z);
  });
  el.addEventListener('wheel', (e) => {
    if (!active) return;
    camera.fov = Math.max(38, Math.min(82, camera.fov + e.deltaY * 0.03));
    camera.updateProjectionMatrix();
  }, { passive: true });

  return {
    get active() { return active; },
    get walking() { return !!anim; },
    get room() { return here; },
    rooms: rooms.filter((r) => r.kind !== 'out' || r.name === 'Sitout'),
    walkTo, exit, step, viewpoint, roomAt, byId,
    skip() { if (anim) { anim.s = anim.length - 0.001; } },
    debug: { adj, entry, route },
  };
}
