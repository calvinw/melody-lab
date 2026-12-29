// The view's sums: zooming around a point, and following the playhead. No screen in here. The gestures and their limits
// follow LYNX SHARE's piano roll, so this can go there: wheel up and down, Shift+wheel sideways, Ctrl+wheel (Cmd on a Mac)
// for time, with Alt for taller rows, two fingers to move and pinch.
export const ROW_MIN = 10, ROW_MAX = 60, BAR_MAX = 1600

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

/** The new scroll, in pixels, after a length of `was` becomes `now`, so that what lay under `from` lies under `to` (both
 *  measured from the view's edge). The same for time and for rows. */
export const anchored = (scroll: number, was: number, now: number, view: number, from: number, to = from) =>
  clamp(((scroll + from) / was) * now - to, 0, Math.max(0, now - view))

/** How much one wheel event zooms: a fifth for each notch of a mouse wheel, in proportion for a trackpad's pinch. */
export const wheelZoom = (delta: number) => (Math.abs(delta) >= 50 ? (delta < 0 ? 1.2 : 1 / 1.2) : Math.exp(-delta * 0.01))

/** Where the view goes to keep the playhead in sight: it turns a page when the playhead gets to the right edge, and goes
 *  back when the loop does. All in pixels. */
export function follow(scroll: number, view: number, head: number, length: number, margin = 20): number {
  const atEnd = scroll + view >= length - 1
  if (head >= scroll && (atEnd || head <= scroll + view - margin)) return scroll
  return clamp(head - margin, 0, Math.max(0, length - view))
}

/** What a press on the overview strip takes hold of: the window onto the song, one of its ends, or the rest of the strip.
 *  Everything in one unit; `reach` is how far from an end still counts. */
export type Grab = 'window' | 'left' | 'right' | 'outside'
export function grabAt(at: number, start: number, length: number, reach: number): Grab {
  const inside = Math.min(reach, length / 3), end = start + length // a small window can still be moved by its middle
  if (at >= start - reach && at <= start + inside) return 'left'
  if (at >= end - inside && at <= end + reach) return 'right'
  return at > start && at < end ? 'window' : 'outside'
}
/** The window after dragging what was grabbed from `from` to `to`: its ends change its length, which zooms; anywhere
 *  outside brings its middle there. */
export function dragged(grab: Grab, start: number, length: number, from: number, to: number, total: number, least: number): [start: number, length: number] {
  const by = to - from, end = start + length
  if (grab === 'left') { const at = clamp(start + by, 0, Math.max(0, end - least)); return [at, end - at] }
  if (grab === 'right') return [start, clamp(length + by, Math.min(least, total - start), total - start)]
  return [clamp(grab === 'window' ? start + by : to - length / 2, 0, Math.max(0, total - length)), length]
}

/** What keys and buttons ask of the piano roll on the screen; it fills these in. */
export const view: { zoom: (by: number) => void; bars: (n: number | 'all') => void } = { zoom: () => {}, bars: () => {} }
