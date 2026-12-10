/**
 * Scalarverse — locating a matched star in the rendered field.
 *
 * A wallet lookup answers with a SAMPLE index. That is the right answer, but
 * it is not the same thing as a visible star: the engine samples up to
 * MAX_RENDER points and the renderer draws only the first `visible` of them.
 * On a 200k population with the default 6,000 drawn, 97% of sample indices are
 * in the geometry buffer but outside the draw range — the camera flies to a
 * star that isn't on screen, and the lookup reads as a failure even though it
 * succeeded.
 *
 * So "locating its star number" needs two steps, and they are different:
 *
 *   reach   — extend the draw range so the matched index is rendered at all
 *   frame   — a fly-to distance that actually shows it
 *
 * Both are pure functions here so the behaviour is testable without a GPU.
 */

/**
 * How many points must be drawn for `index` to be visible, and is that even
 * possible inside the current sample?
 *
 * Returns `{ drawCount, extended, reachable }`:
 *   drawCount  the draw range to set (>= index + 1, clamped to `sampled`)
 *   extended   true when the current range does not already include the index
 *   reachable  false when the index is outside the generated sample entirely
 */
export function revealRange(index, { visible, sampled }) {
  if (!Number.isFinite(index) || index < 0) {
    return { drawCount: visible, extended: false, reachable: false };
  }
  if (index >= sampled) {
    return { drawCount: visible, extended: false, reachable: false };
  }
  const needed = index + 1;
  if (needed <= visible) {
    return { drawCount: visible, extended: false, reachable: true };
  }
  return { drawCount: needed, extended: true, reachable: true };
}

/**
 * A fly-to distance for a located star.
 *
 * The camera's default `flyTo` distance (1.15) is tuned for picking a star out
 * of a neighbourhood you are already looking at. Arriving at a specific point
 * from across the universe wants to be closer, or the matched star is one
 * pixel among thousands and the flight reads as "nothing happened".
 */
export function locateDistance(index, { sampled, size }) {
  // Larger stars get a slightly wider berth so the marker does not sit inside
  // the glow, but never so far that a small star is lost.
  const base = 0.62;
  const s = Number.isFinite(size) ? Math.max(1, Math.min(8, size)) : 3;
  const pad = (s - 1) * 0.045;
  return Number((base + pad).toFixed(3));
}

/**
 * Human-readable state for the lookup panel. The point is that a hit which
 * required extending the draw range says so — otherwise the operator sees the
 * rendered count jump by 190,000 and has no idea why.
 */
export function locateSummary(index, reveal) {
  if (!reveal.reachable) {
    return { text: 'outside the generated sample', extended: false };
  }
  if (!reveal.extended) {
    return { text: 'star #' + (index + 1) + ' was already in view', extended: false };
  }
  return {
    text: 'star #' + (index + 1) + ' was outside the drawn range — render window extended to ' + reveal.drawCount + ' points',
    extended: true,
  };
}
