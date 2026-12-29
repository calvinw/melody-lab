import { expect, it } from 'vitest'
import { Fingers, HOLD, type Spot } from './fingers.ts'
import { anchored, dragged, follow, grabAt, wheelZoom } from './view.ts'

it('keeps what is under the pointer in place while zooming', () => {
  const now = anchored(300, 1000, 2000, 400, 100)
  expect((now + 100) / 2000).toBeCloseTo((300 + 100) / 1000)
  expect(anchored(0, 1000, 500, 400, 100)).toBe(0)
  expect(anchored(600, 1000, 1000, 400, 100, 40)).toBe(600)
  expect(anchored(200, 1000, 1000, 400, 100, 40)).toBe(260)
  expect(wheelZoom(-120)).toBeCloseTo(1.2)
  expect(wheelZoom(-120) * wheelZoom(120)).toBeCloseTo(1)
})
it('scrolls and zooms by the window on the overview strip', () => {
  expect([0.9, 1.1, 2, 2.9, 3.1, 3.5].map((x) => grabAt(x, 1, 2, 0.2))).toEqual(['left', 'left', 'window', 'right', 'right', 'outside'])
  expect(grabAt(1.15, 1, 0.3, 0.2)).toBe('window')
  expect(dragged('window', 1, 2, 2, 3, 8, 0.5)).toEqual([2, 2])
  expect(dragged('window', 1, 2, 2, 99, 8, 0.5)).toEqual([6, 2])
  expect(dragged('left', 1, 2, 1, 2, 8, 0.5)).toEqual([2, 1])
  expect(dragged('left', 1, 2, 1, 9, 8, 0.5)).toEqual([2.5, 0.5])
  expect(dragged('right', 1, 2, 3, 5, 8, 0.5)).toEqual([1, 4])
  expect(dragged('right', 1, 2, 3, 99, 8, 0.5)).toEqual([1, 7])
  expect(dragged('outside', 0, 2, 5, 5, 8, 0.5)).toEqual([4, 2])
})
it('turns the page for the playhead, and back when the loop does', () => {
  expect(follow(0, 400, 200, 1000)).toBe(0)
  expect(follow(0, 400, 390, 1000)).toBe(370)
  expect(follow(600, 400, 990, 1000)).toBe(600)
  expect(follow(600, 400, 0, 1000)).toBe(0)
})

const log = (note = false, atOnce = false) => {
  const said: string[] = [], at = (p: Spot) => `${p.x},${p.y}`
  const f = new Fingers({
    press: (p) => said.push(`press ${at(p)}`), move: (p) => said.push(`move ${at(p)}`), lift: (p) => said.push(`lift ${at(p)}`), undo: () => said.push('undo'), atOnce: () => atOnce,
    hold: (p) => { said.push(`hold ${at(p)}`); return note }, view: (a, b, by, axis) => said.push(`view ${at(a)}>${at(b)} ${by.toFixed(2)} ${axis}`),
  })
  return { f, said }
}
const p = (x: number, y: number) => ({ x, y })
it('reads one finger as a tap, a stroke or a long press', () => {
  let { f, said } = log()
  f.start(1, p(5, 5), 0); f.move(1, p(8, 5), 20); f.end(1, p(8, 5))
  expect(said).toEqual(['press 5,5', 'lift 8,5'])
  ;({ f, said } = log())
  f.start(1, p(5, 5), 0); f.move(1, p(30, 5), 20); f.tick(HOLD + 1); f.end(1, p(30, 5))
  expect(said).toEqual(['press 5,5', 'move 30,5', 'lift 30,5'])
  ;({ f, said } = log(true))
  f.start(1, p(5, 5), 0); f.tick(HOLD); f.move(1, p(90, 5), 600); f.end(1, p(90, 5))
  expect(said).toEqual(['hold 5,5'])
  ;({ f, said } = log(false))
  f.start(1, p(5, 5), 0); f.tick(HOLD); f.end(1, p(5, 5))
  expect(said).toEqual(['hold 5,5', 'press 5,5', 'lift 5,5'])
})
it('starts at once when asked to, and still gives way to a second finger', () => {
  let { f, said } = log(false, true)
  f.start(1, p(5, 5), 0)
  expect(said).toEqual(['press 5,5'])
  f.move(1, p(6, 5), 9); f.end(1, p(6, 5))
  expect(said).toEqual(['press 5,5', 'move 6,5', 'lift 6,5'])
  ;({ f, said } = log(false, true))
  f.start(1, p(0, 0), 0); f.start(2, p(100, 0), 60)
  expect(said).toEqual(['press 0,0', 'undo'])
})
it('reads two fingers as moving and pinching, and takes back a stroke just begun', () => {
  let { f, said } = log()
  f.start(1, p(0, 0), 0); f.start(2, p(100, 0), 50); f.move(1, p(0, 20), 60); f.end(1, p(0, 20)); f.move(2, p(300, 0), 80); f.end(2, p(300, 0))
  expect(said).toEqual(['view 50,0>50,10 1.00 time'])
  f.start(3, p(1, 1), 100); f.end(3, p(1, 1))
  expect(said.slice(1)).toEqual(['press 1,1', 'lift 1,1'])
  ;({ f, said } = log())
  f.start(1, p(0, 0), 0); f.start(2, p(100, 0), 50); f.move(2, p(120, 0), 60); f.move(2, p(240, 0), 70)
  expect(said).toEqual(['view 50,0>60,0 1.00 time', 'view 60,0>120,0 2.00 time'])
  ;({ f, said } = log())
  f.start(1, p(0, 0), 0); f.move(1, p(20, 0), 30); f.start(2, p(20, 90), 100); f.end(1, p(20, 0)); f.end(2, p(20, 90))
  expect(said).toEqual(['press 0,0', 'move 20,0', 'undo'])
  ;({ f, said } = log())
  f.start(1, p(0, 0), 0); f.move(1, p(20, 0), 30); f.start(2, p(20, 90), 900); f.move(2, p(20, 200), 910); f.end(1, p(20, 0))
  expect(said).toEqual(['press 0,0', 'move 20,0', 'lift 20,0'])
})
