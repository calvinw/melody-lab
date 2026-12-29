import { set, useStore } from '../store.ts'
import { Pick } from './Pick.tsx'

/** How fast and how long the notes come when a rhythm is played live. */
export function LivePanel() {
  const s = useStore()
  return (
    <>
      <h2 className="font-semibold">Live</h2>
      {s.paint === 'last' ? <p className="text-xs text-muted-foreground">Set Paint rhythm to Calm, Medium or Busy to choose how fast notes come and how long they are.</p> : <>
        <Pick beside label="Speed" value={String(s.liveSpeed)} onChange={(v) => set({ liveSpeed: +v })} options={[['1', 'As written'], ['2', '2× as fast'], ['3', '3× (triplets)'], ['4', '4× as fast']]} />
        <Pick beside label="Note length" value={String(s.liveLength)} onChange={(v) => set({ liveLength: +v })} options={[['0.25', 'Very short'], ['0.5', 'Short'], ['1', 'Full']]} />
      </>}
      <hr />
    </>
  )
}
