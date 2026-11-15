/** Alan şeridinin ortak durum kutuları: yükleniyor ve bağlantı hatası. */

export function Loading({ label }: { label: string }) {
  return (
    <p role="status" className="flex items-center gap-2 py-6 text-xs text-metal">
      <span className="astra-loading-orbit" aria-hidden="true"><span /></span>
      {label}
    </p>
  )
}

export function ErrorBox({ message, onRetry, title = 'Bağlantı hatası' }: { message: string; onRetry: () => void; title?: string }) {
  return (
    <div role="alert" className="rounded-lg border border-amber-300/30 bg-amber-300/10 px-3 py-2.5 text-xs leading-relaxed text-amber-100">
      <span className="mb-1 block font-mono tracking-wider uppercase">⚠ {title}</span>
      {message}
      <button type="button" onClick={onRetry} className="mt-2 block rounded-md border border-amber-200/40 px-2.5 py-1 hover:bg-amber-200/10">
        Tekrar dene
      </button>
    </div>
  )
}
