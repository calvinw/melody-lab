import { useId, type ReactNode } from 'react'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

/** A labelled menu, the label above it or beside it. After a choice the focus leaves it, so the editor's keys work straight away. */
export function Pick({ label, value, options, onChange, className = '', beside = false, before }: { label: string; value: string; options: (readonly [string, string])[]; onChange: (v: string) => void; className?: string; beside?: boolean; before?: ReactNode }) {
  const id = useId()
  return (
    <div className={`grid ${beside ? `${before ? 'grid-cols-[64px_auto_auto_minmax(0,1fr)]' : 'grid-cols-[64px_minmax(0,1fr)]'} items-center gap-2` : 'gap-1'} ${className}`}>
      <Label htmlFor={id} className={beside ? '' : 'text-xs text-muted-foreground'}>{label}</Label>
      {before}
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full"><SelectValue placeholder="Choose" /></SelectTrigger>
        <SelectContent position="popper" onCloseAutoFocus={(e) => e.preventDefault()}>
          {options.map(([v, text]) => <SelectItem key={v} value={v}>{text}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )
}
