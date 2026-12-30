import { expect, it } from 'vitest'
import { EARLY, Outbox } from './midiOut.ts'

const box = () => {
  const said: string[] = []
  const b = new Outbox({ send: ([s, key, force], at) => said.push(`${(s & 0xf0) === 0x90 ? 'on' : 'off'}${(s & 15) + 1} ${key}${(s & 0xf0) === 0x90 ? ` ${force}` : ''} @${at}`) })
  return { b, said }
}
it('hands notes over just before their time, on a channel for each part', () => {
  const { b, said } = box()
  b.add(1, 60, 100, 100, 200, 0); b.add(2, 64, 100, 100, 200, 0); b.add('chords', 48, 80, 0, 400, 0)
  expect(said).toEqual(['on3 48 80 @0'])
  b.flush(100 - EARLY)
  expect(said.slice(1)).toEqual(['on1 60 100 @100', 'on2 64 100 @100'])
  b.flush(500)
  expect(said.slice(3)).toEqual(['off1 60 @200', 'off2 64 @200', 'off3 48 @400'])
  expect(b.busy).toBe(false)
})
it('ends a note before the same one starts again, and only once', () => {
  const { b, said } = box()
  b.add(1, 60, 100, 0, 100, 0); b.add(1, 60, 100, 100, 200, 0); b.flush(300)
  expect(said).toEqual(['on1 60 100 @0', 'off1 60 @100', 'on1 60 100 @100', 'off1 60 @200'])
  said.length = 0
  b.add(1, 62, 100, 300, 900, 300); b.add(1, 62, 100, 400, 500, 300); b.flush(1000)
  expect(said).toEqual(['on1 62 100 @300', 'off1 62 @400', 'on1 62 100 @400', 'off1 62 @500'])
})
it('leaves no note hanging when stopped', () => {
  const { b, said } = box()
  b.add(1, 60, 100, 0, 900, 0); b.add(1, 62, 100, 20, 900, 0); b.add(1, 64, 100, 200, 900, 0)
  b.endAll(5)
  expect(said).toEqual(['on1 60 100 @0', 'on1 62 100 @20', 'off1 60 @5', 'off1 62 @21'])
  expect(b.busy).toBe(false)
})
