// What fingers on the piano roll mean, as LYNX SHARE's Touch mode reads them. No screen in here: it is told where fingers
// go and says what to do. A finger that lands is held back until its meaning is clear:
//  - it moves: a stroke with the tool, from where it landed;  - it lifts: a tap;
//  - it stays: a long press;                                  - a second one lands: two fingers move and pinch the view.
// One thing more than LYNX: a second finger just after a stroke began takes the stroke back.
export interface Spot { x: number; y: number }
export interface Does {
  press(at: Spot): void
  move(at: Spot): void
  lift(at: Spot): void
  /** True when a stroke starts as soon as a finger lands, without waiting to see what it means. */
  atOnce(): boolean
  /** Forget the stroke that `press` began. */
  undo(): void
  /** True when the long press did something; otherwise the finger goes on as a stroke. */
  hold(at: Spot): boolean
  /** What was under `from` goes to `to`, and time or rows get `by` times as big. */
  view(from: Spot, to: Spot, by: number, axis: 'time' | 'rows'): void
}
/** How far a finger may shake (pixels), a long press, how late a second finger may land (ms), and how far two fingers
 *  spread before they zoom. */
export const SLOP = 10, HOLD = 500, LATE = 200, SPREAD = 14

const between = (a: Spot, b: Spot): Spot => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

export class Fingers {
  private does: Does
  private state: 'idle' | 'held' | 'stroke' | 'two' | 'spent' = 'idle'
  private down = new Map<number, Spot>()
  private first = { id: -1, at: { x: 0, y: 0 }, time: 0, began: 0 }
  private pinch: { axis: 'time' | 'rows'; apart: number; zooming: boolean } | null = null
  constructor(does: Does) { this.does = does }

  /** A finger is waiting for `tick` to make it a long press. */
  get waiting() { return this.state === 'held' }

  start(id: number, at: Spot, time: number) {
    this.down.set(id, at)
    if (this.state === 'idle') {
      this.state = 'held'
      this.first = { id, at, time, began: 0 }
      if (this.does.atOnce()) this.stroke(time)
    } else if (this.down.size === 2 && (this.state === 'held' || (this.state === 'stroke' && time - this.first.began < LATE))) {
      if (this.state === 'stroke') this.does.undo()
      this.state = 'two'
      const [a, b] = this.down.values(), dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y)
      this.pinch = { axis: dx >= dy ? 'time' : 'rows', apart: Math.hypot(dx, dy), zooming: false }
    }
  }
  move(id: number, at: Spot, time: number) {
    const was = this.down.get(id)
    if (!was) return
    if (this.state === 'two' && this.pinch) {
      if (this.down.size < 2) return
      const [a, b] = this.down.values(), from = between(a, b)
      this.down.set(id, at)
      const [c, d] = this.down.values(), p = this.pinch, apart = Math.hypot(c.x - d.x, c.y - d.y)
      if (!p.zooming && Math.abs(apart - p.apart) > SPREAD) { p.zooming = true; p.apart = apart }
      const by = p.zooming && p.apart > 1 && apart > 1 ? apart / p.apart : 1
      if (p.zooming) p.apart = apart
      return this.does.view(from, between(c, d), by, p.axis)
    }
    this.down.set(id, at)
    if (id !== this.first.id) return
    if (this.state === 'held' && Math.hypot(at.x - this.first.at.x, at.y - this.first.at.y) > SLOP) this.stroke(time)
    if (this.state === 'stroke') this.does.move(at)
  }
  end(id: number, at: Spot, cancelled = false) {
    if (!this.down.delete(id)) return
    if (id === this.first.id) {
      if (this.state === 'held' && !cancelled) { this.does.press(this.first.at); this.does.lift(at); this.state = 'spent' }
      else if (this.state === 'stroke') { if (cancelled) this.does.undo(); else this.does.lift(at); this.state = 'spent' }
    }
    // a finger left over from a pinch does nothing until all are up
    if (!this.down.size) { this.state = 'idle'; this.pinch = null }
  }
  tick(time: number) {
    if (this.state !== 'held' || time - this.first.time < HOLD) return
    if (this.does.hold(this.first.at)) this.state = 'spent'
    else this.stroke(time)
  }
  private stroke(time: number) {
    this.state = 'stroke'
    this.first.began = time
    this.does.press(this.first.at)
  }
}
