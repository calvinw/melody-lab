import { useId } from 'react'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

/** A labelled menu. After a choice the focus leaves it, so the editor's keys work straight away. */
export function Pick({ label, value, options, onChange, className = '' }: { label: string; value: string; options: (readonly [string, string])[]; onChange: (v: string) => void; className?: string }) {
  const id = useId()
  return (
    <div className={`grid gap-1 ${className}`}>
      <Label htmlFor={id} className="text-xs text-muted-foreground">{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full"><SelectValue placeholder="Choose" /></SelectTrigger>
        <SelectContent position="popper" onCloseAutoFocus={(e) => e.preventDefault()}>
          {options.map(([v, text]) => <SelectItem key={v} value={v}>{text}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )
}
