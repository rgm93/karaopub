'use client'

import { useEffect, useRef } from 'react'

const FOCUSABLE = 'button:not([disabled]), [href], input, select, textarea, iframe, [tabindex]:not([tabindex="-1"])'

export function Modal({
  title,
  children,
  confirmLabel = 'Confirmar',
  confirmDisabled = false,
  onConfirm,
  danger = false,
  onClose,
}: {
  title: string
  children: React.ReactNode
  confirmLabel?: React.ReactNode
  confirmDisabled?: boolean
  onConfirm: () => void
  danger?: boolean
  onClose: () => void
}) {
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    // Si el diálogo contiene un input, lo enfoca directamente: abrir el diálogo
    // es un gesto del usuario, así que en Android también se abre el teclado
    const inner = dialogRef.current?.querySelector<HTMLElement>('input:not([type="checkbox"]):not([type="radio"]):not([type="range"]), textarea')
    ;(inner ?? dialogRef.current)?.focus()
    return () => prev?.focus()
  }, [])

  // Atrapa el foco dentro del diálogo: lo de detrás no debe ser accionable
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      onClose()
      return
    }
    if (e.key !== 'Tab' || !dialogRef.current) return
    const items = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE))
    if (items.length === 0) {
      e.preventDefault()
      return
    }
    const first = items[0]
    const last = items[items.length - 1]
    const active = document.activeElement
    if (e.shiftKey && (active === first || active === dialogRef.current)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && active === last) {
      e.preventDefault()
      first.focus()
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6"
      onClick={onClose}
      onKeyDown={onKeyDown}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="w-full max-w-sm rounded-2xl bg-zinc-900 p-5 text-center outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-bold">{title}</h2>
        <div className="mt-2 text-sm text-zinc-400">{children}</div>
        <div className="mt-5 grid gap-3">
          <button
            onClick={onConfirm}
            disabled={confirmDisabled}
            className={`w-full rounded-xl py-3.5 text-base font-bold disabled:opacity-40 ${
              danger ? 'bg-red-500 text-white hover:bg-red-400' : 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
            }`}
          >
            {confirmLabel}
          </button>
          <button
            onClick={onClose}
            className="w-full rounded-xl bg-zinc-800 py-3 font-bold hover:bg-zinc-700"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  )
}
