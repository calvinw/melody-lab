import { useState } from 'react'
import { ChevronDown, Play, Square } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { toggle } from '../player.ts'
import { buildChords, chordName, NAMES, PROGRESSIONS, type Mode } from '../rules/theory.ts'
import { useStore } from '../store.ts'
import { setMode, setProgression, setTonic } from './actions.ts'

const MODES: [Mode, string][] = [['minor', 'Minor'], ['major', 'Major']]

/** The key and the progression in one panel. It stays open, so one after another can be tried while the song plays. */
export function KeyPicker() {
  const { song, playing } = useStore(), [open, setOpen] = useState(false)
  // in a narrow window the sidebar is under the piano roll, with no room to its left
  const beside = window.innerWidth >= 1024
  const list = PROGRESSIONS[song.mode].filter((p) => p.steps.length <= song.bars)
  const chosen = list.find((p) => p.id === song.progression)
  const names = (chosen ? buildChords(chosen, song.tonic, chosen.steps.length) : song.chords).map((c) => (c ? chordName(c) : '–')).join('  ')
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" className="h-auto w-full justify-between gap-3 py-1.5 whitespace-normal" data-testid="key">
          <span className="grid text-left"><span className="font-semibold">{NAMES[song.tonic]} {song.mode}</span><span className="text-muted-foreground">{names}</span></span><ChevronDown />
        </Button>
      </PopoverTrigger>
      <PopoverContent side={beside ? 'left' : 'bottom'} align="start" collisionPadding={12} className="max-h-(--radix-popover-content-available-height) w-[27rem] max-w-[calc(100vw-1.5rem)] overflow-auto">
        <div className="flex items-center justify-between">
          <p className="font-medium">Key</p>
          <Button size="sm" variant="secondary" onClick={toggle}>{playing ? <><Square />Stop</> : <><Play />Play</>}</Button>
        </div>
        <div className="grid grid-cols-6 gap-1.5" role="group" aria-label="Key">
          {NAMES.map((n, i) => <Button key={n} size="sm" aria-pressed={i === song.tonic} variant={i === song.tonic ? 'default' : 'secondary'} onClick={() => setTonic(i)}>{n}</Button>)}
        </div>
        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Mode">
          {MODES.map(([m, name]) => <Button key={m} size="sm" aria-pressed={m === song.mode} variant={m === song.mode ? 'default' : 'secondary'} onClick={() => setMode(m)}>{name}</Button>)}
        </div>
        <p className="mt-1 font-medium">Chords in {NAMES[song.tonic]} {song.mode}</p>
        <div className="grid gap-1" role="group" aria-label="Progression">
          {list.map((p) => (
            <Button key={p.id} variant={p === chosen ? 'default' : 'secondary'} aria-pressed={p === chosen} className="h-auto flex-wrap justify-between gap-x-3 gap-y-0 py-1.5" onClick={() => setProgression(p.id)}>
              <span className="flex gap-2.5 font-semibold">{buildChords(p, song.tonic, p.steps.length).map((c, i) => <span key={i}>{c && chordName(c)}</span>)}</span>
              <span className="text-xs font-normal opacity-75">{p.label}</span>
            </Button>
          ))}
        </div>
        {!chosen && <p className="text-xs text-muted-foreground">You changed some chords yourself. Picking a progression replaces them.</p>}
      </PopoverContent>
    </Popover>
  )
}
