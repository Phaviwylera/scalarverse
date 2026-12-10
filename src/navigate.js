/**
 * Scalarverse — keyboard point-to-point navigation.
 *
 * Arrow keys step the inspector through the manifold one star at a time, and
 * the camera flies to whatever the inspector is showing. The stepping rule is
 * the interesting part, because "next point" is not obvious in 3-D:
 *
 *   · The four arrows are a 2-D control surface. Mapping them to world-space
 *     axes (+x/−x/+y/−y) would ignore the camera entirely: at most orientations
 *     "left" would travel in some arbitrary direction on screen, and vertical
 *     steps would move along the world's up-axis rather than the viewer's.
 *
 *   · So the arrows are interpreted in CAMERA space. Left/right/up/down are the
 *     viewer's right/left/up/down, projected onto the screen plane. This is the
 *     only mapping that makes "left" mean the same thing at every orientation.
 *
 *   · The candidate set is capped (default 20000 nearest-by-index window, plus
 *     an explicit index list when the caller has one). A linear scan over 200k
 *     points per keypress is fine in absolute terms but pointless: a step is
 *     always local, and an unbounded search would happily teleport the camera
 *     across the manifold to a marginally better dot product.
 *
 *   · Direction is a score, not a filter. A step requires the candidate to be
 *     AHEAD (positive projection) and then maximises how much of the movement
 *     is along the pressed direction, penalised by lateral drift. A strict
 *     half-space filter would return nothing at the sparse boundary, which is
 *     exactly where the boundary probes live and where the user most wants to
 *     keep stepping.
 *
 * Schema-free: this is camera plumbing, not measurement.
 */

/**
 * Basis for "what does left mean right now".
 *
 * The camera looks at `target` from `position`. Screen-right is perpendicular
 * to the view direction and to world up; screen-up is the remaining axis. The
 * two are orthonormal by construction, which matters because an unnormalised
 * basis silently weights horizontal steps more than vertical ones.
 */
export function screenBasis(camera) {
  const p = camera.position;
  const t = camera.target || { x: 0, y: 0, z: 0 };
  let fx = t.x - p.x, fy = t.y - p.y, fz = t.z - p.z;
  const fl = Math.hypot(fx, fy, fz) || 1;
  fx /= fl; fy /= fl; fz /= fl;               // forward (into the screen)

  // right = forward × worldUp, with worldUp = (0,1,0) written out:
  //   (fx,fy,fz) × (0,1,0) = (fy*0 - fz*1, fz*0 - fx*0, fx*1 - fy*0) = (-fz, 0, fx)
  let rx = -fz;
  const ry = 0;
  let rz = fx;
  const rl = Math.hypot(rx, ry, rz) || 1;
  rx /= rl; rz /= rl;

  // up = right × forward  (guarantees orthonormal, unlike re-deriving from y)
  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;

  return { forward: [fx, fy, fz], right: [rx, ry, rz], up: [ux, uy, uz] };
}

export const DIRECTIONS = ['left', 'right', 'up', 'down'];

/** Camera-space direction vector for an arrow key, or null. */
export function directionVector(dir, basis) {
  const { right, up } = basis;
  const s = { left: -1, right: 1, up: 1, down: -1 }[dir];
  if (s === undefined) return null;
  const axis = (dir === 'left' || dir === 'right') ? right : up;
  return [axis[0] * s, axis[1] * s, axis[2] * s];
}

/** Map a KeyboardEvent.key onto a direction, or null if unhandled. */
export function keyToDirection(key) {
  switch (key) {
    case 'ArrowLeft': return 'left';
    case 'ArrowRight': return 'right';
    case 'ArrowUp': return 'up';
    case 'ArrowDown': return 'down';
    default: return null;
  }
}

/**
 * Step one star from `from` along `dir`.
 *
 * from  — index of the current point (or -1 when nothing is selected)
 * count — number of navigable points (indices 0..count-1)
 * get(i) — [x,y,z] for index i
 *
 * Returns { index, distance, travelled } or null when no candidate lies ahead.
 *
 * Scoring: among candidates with dot(v, dir) > 0,
 *
 *     score = dot / (1 + lateral * lateralPenalty)
 *
 * i.e. prefer "mostly straight ahead, and close". A pure max-dot rule would
 * prefer a distant point that happens to line up; a pure nearest rule would
 * step sideways. The lateral penalty is the tunable.
 */
export function stepFrom({
  from, count, get, dir, basis,
  maxCandidates = 20000,
  candidates = null,
  lateralPenalty = 3,
  maxStep = 0.35,
}) {
  if (!count) return null;
  const d = directionVector(dir, basis);
  if (!d) return null;
  if (from === null || from === undefined || from < 0) {
    // Nothing selected: start from the visible centroid-ish origin.
    return null;
  }
  const [px, py, pz] = get(from);

  const pool = candidates && candidates.length ? candidates : null;
  const total = pool ? pool.length : Math.min(count, maxCandidates);

  let best = null;
  for (let q = 0; q < total; q++) {
    const i = pool ? pool[q] : q;
    if (i === from) continue;
    const [x, y, z] = get(i);
    const vx = x - px, vy = y - py, vz = z - pz;
    const len = Math.hypot(vx, vy, vz);
    if (!(len > 0) || len > maxStep) continue;
    const along = (vx * d[0] + vy * d[1] + vz * d[2]) / len;   // cos angle to the pressed direction
    if (along <= 0.02) continue;                                // must be ahead at all
    const lateral = Math.sqrt(Math.max(0, 1 - along * along));
    const score = along / (1 + lateral * lateralPenalty);
    if (!best || score > best.score) best = { index: i, score, distance: len, along };
  }
  if (!best) return null;
  const [bx, by, bz] = get(best.index);
  return {
    index: best.index,
    score: Number(best.score.toFixed(4)),
    distance: Number(best.distance.toFixed(5)),
    alignment: Number(best.along.toFixed(4)),
    from: [Number(px.toFixed(4)), Number(py.toFixed(4)), Number(pz.toFixed(4))],
    to: [Number(bx.toFixed(4)), Number(by.toFixed(4)), Number(bz.toFixed(4))],
    direction: dir,
  };
}

/**
 * A bounded, index-ordered candidate window around `from`.
 *
 * Stepping is local, so a step is never going to land outside a window this
 * size unless the manifold is pathologically sparse. The window is what keeps
 * a keypress O(window) instead of O(count) and — more importantly — stops the
 * search from teleporting to a distant point that happens to score well.
 */
export function neighbourWindow(from, count, radius = 20000, stride = 1) {
  if (!count || from === null || from === undefined || from < 0) return [];
  const half = Math.floor(radius / 2);
  const lo = Math.max(0, from - half);
  const hi = Math.min(count, lo + radius);
  const out = [];
  for (let i = lo; i < hi; i += stride) out.push(i);
  return out;
}
