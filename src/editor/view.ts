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

/** What keys and buttons ask of the piano roll on the screen; it fills these in. */
export const view: { zoom: (by: number) => void; bars: (n: number | 'all') => void } = { zoom: () => {}, bars: () => {} }
