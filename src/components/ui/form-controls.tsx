import { Children, isValidElement, useRef, useState, type ReactNode } from 'react'
import { CalendarDays, Check, ChevronDown, ChevronUp } from 'lucide-react'
import * as Popover from '@radix-ui/react-popover'
import * as Select from '@radix-ui/react-select'
import { DayPicker, type DropdownProps } from 'react-day-picker'
import 'react-day-picker/style.css'
import { cn } from '../../lib/utils'

type Option = { value: string; label: ReactNode; disabled?: boolean }
const control = 'flex h-10 min-w-0 items-center justify-between gap-2 rounded-md border border-slate-300 bg-white px-3 text-left text-sm text-slate-900 shadow-sm focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-50'

function SelectControl({ options, value, onValueChange, required, disabled, label, className }: {
  options: Option[]; value: string; onValueChange: (value: string) => void
  required?: boolean; disabled?: boolean; label?: string; className?: string
}) {
  // Radix reserves an empty value for the placeholder. Prefix item values so
  // optional filters can still offer an explicit “All” option.
  const blank = options.find(option => option.value === '')
  const items = required ? options.filter(option => option.value !== '') : options
  const selected = items.some(option => option.value === value) ? 'v:' + value : ''
  return <Select.Root value={selected} onValueChange={next => onValueChange(next.slice(2))} required={required} disabled={disabled}>
    <Select.Trigger type="button" data-slot="select-trigger" aria-label={label} aria-required={required} className={cn(control, 'w-fit max-w-full justify-self-start [&>span]:truncate', className)}>
      <Select.Value placeholder={blank?.label ?? 'Select an option'} />
      <Select.Icon asChild><ChevronDown className="size-4 shrink-0 text-slate-500" /></Select.Icon>
    </Select.Trigger>
    <Select.Portal>
      <Select.Content position="popper" sideOffset={4} className="z-[60] max-h-[var(--radix-select-content-available-height)] min-w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-2rem)] overflow-hidden rounded-md border border-slate-200 bg-white text-slate-900 shadow-lg">
        <Select.ScrollUpButton className="flex justify-center py-1"><ChevronUp size={16}/></Select.ScrollUpButton>
        <Select.Viewport className="p-1">
          {items.map(option => <Select.Item key={option.value} value={'v:' + option.value} disabled={option.disabled} className="relative flex cursor-default items-center rounded-sm py-2 pl-3 pr-9 text-sm outline-none data-[disabled]:opacity-40 data-[highlighted]:bg-brand-soft">
            <Select.ItemText>{option.label}</Select.ItemText>
            <Select.ItemIndicator className="absolute right-3"><Check size={16}/></Select.ItemIndicator>
          </Select.Item>)}
        </Select.Viewport>
        <Select.ScrollDownButton className="flex justify-center py-1"><ChevronDown size={16}/></Select.ScrollDownButton>
      </Select.Content>
    </Select.Portal>
  </Select.Root>
}

export function FormSelect({ children, value, onValueChange, required, className, 'aria-label': label }: {
  children: ReactNode; value?: string | number; onValueChange: (value: string) => void
  required?: boolean; className?: string; 'aria-label'?: string
}) {
  const options = Children.toArray(children).flatMap(child => {
    if (!isValidElement<{ value?: string | number; children?: ReactNode }>(child) || child.type !== 'option') return []
    return [{ value: String(child.props.value ?? child.props.children ?? ''), label: child.props.children }]
  })
  return <SelectControl options={options} value={String(value ?? '')} onValueChange={onValueChange} required={required} label={label} className={className}/>
}

function CalendarDropdown({ options, value, onChange, disabled, 'aria-label': label }: DropdownProps) {
  return <SelectControl options={(options ?? []).map(option => ({ ...option, value: String(option.value) }))} value={String(value ?? '')} label={label} disabled={disabled}
    onValueChange={next => onChange?.({ target: { value: next } } as Parameters<NonNullable<DropdownProps['onChange']>>[0])}/>
}

export function DatePicker({ className, value, onValueChange, min, max, required }: {
  className?: string; value: string; onValueChange: (value: string) => void; min?: string; max?: string; required?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const selected = value ? new Date(value + 'T00:00:00') : undefined
  const format = (date: Date) => date.toLocaleDateString('sv-SE')
  return <span className="relative grid gap-1">
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild><button ref={trigger} type="button" data-slot="date-picker" aria-invalid={invalid} className={cn(control, 'w-full', className)}>
        <span>{selected ? selected.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : 'Pick a date'}</span>
        <CalendarDays size={16} className="shrink-0 text-slate-500"/>
      </button></Popover.Trigger>
      <Popover.Portal><Popover.Content aria-label="Choose a date" align="start" sideOffset={6} className="z-50 rounded-lg border border-slate-200 bg-white p-3 shadow-lg">
        <DayPicker mode="single" captionLayout="dropdown" components={{ Dropdown: CalendarDropdown }} selected={selected} defaultMonth={selected}
          startMonth={min ? new Date(min + 'T00:00:00') : new Date(1900, 0)} endMonth={max ? new Date(max + 'T00:00:00') : new Date(new Date().getFullYear() + 20, 11)}
          disabled={date => Boolean((min && format(date) < min) || (max && format(date) > max))}
          onSelect={date => { if (date) { onValueChange(format(date)); setInvalid(false); setOpen(false) } }}/>
      </Popover.Content></Popover.Portal>
    </Popover.Root>
    {!required && value && <button type="button" className="text-button justify-self-start" onClick={() => onValueChange('')}>Clear date</button>}
    {required && <input className="sr-only" aria-hidden="true" tabIndex={-1} required value={value} onChange={() => {}} onInvalid={event => {
      event.preventDefault()
      if (!event.currentTarget.form?.querySelector('[data-slot="date-picker"][aria-invalid="true"]')) trigger.current?.focus()
      setInvalid(true)
    }}/>}
    {invalid && <span role="alert" className="text-sm text-red-700">Choose a date.</span>}
  </span>
}
