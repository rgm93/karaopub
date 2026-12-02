'use client'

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
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-zinc-900 p-5 text-center"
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
