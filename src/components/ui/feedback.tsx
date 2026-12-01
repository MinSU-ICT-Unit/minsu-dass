import { AlertCircle, CheckCircle2, TriangleAlert, X } from 'lucide-react'

export function Feedback({ message, kind, onClose, floating = false }: {
  message: string; kind: 'success' | 'warning' | 'error'; onClose: () => void; floating?: boolean
}) {
  if (!message) return null
  const style = {
    success: 'border-emerald-300 bg-emerald-50 text-emerald-950',
    warning: 'border-amber-300 bg-amber-50 text-amber-950',
    error: 'border-red-300 bg-red-50 text-red-950',
  }
  const Icon = { success: CheckCircle2, warning: TriangleAlert, error: AlertCircle }[kind]
  return <div role={kind === 'error' ? 'alert' : 'status'} className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${style[kind]} ${floating ? 'fixed right-4 top-4 z-50 max-w-[calc(100%-2rem)] shadow-lg' : ''}`}>
    <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true"/>
    <div><strong className="capitalize">{kind}</strong><p className="m-0">{message}</p></div>
    <button type="button" aria-label="Dismiss message" className="ml-auto p-1" onClick={onClose}><X size={16}/></button>
  </div>
}
