import { Component, type ErrorInfo, type ReactNode } from 'react'

interface State {
  error: Error | null
  componentStack: string
}

/**
 * Uygulamanın en dış hata sınırı. Bir bileşen çizim sırasında hata fırlatırsa React tüm
 * ağacı kaldırır ve sayfa bomboş kalır; bu sınır onun yerine hatayı ve yeniden yükleme
 * düğmesini gösterir. Hata uydurulmaz ya da gizlenmez: mesaj olduğu gibi yazılır.
 */
export class AppErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null, componentStack: '' }

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error: error instanceof Error ? error : new Error(String(error)) }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('[app] Uygulama bir çizim hatasıyla durdu:', error, info.componentStack)
    this.setState({ componentStack: info.componentStack ?? '' })
  }

  render() {
    const { error, componentStack } = this.state
    if (!error) return this.props.children
    const where = componentStack.split('\n').map((line) => line.trim()).filter(Boolean).slice(0, 6)
    return (
      <div role="alert" className="grid h-full place-items-center overflow-auto bg-space-black p-6 text-ice">
        <div className="holo-panel max-w-2xl px-5 py-4">
          <p className="font-mono text-xs tracking-[0.3em] text-amber-200 uppercase">⚠ Uygulama hatası</p>
          <p className="mt-2 text-sm leading-relaxed">
            Arayüz bir hata nedeniyle durdu. Sayfayı yeniden yükleyebilirsiniz; hata tekrar ederse aşağıdaki
            metin nedenini bulmak için gereklidir.
          </p>
          <pre className="mt-3 max-h-64 overflow-auto rounded-lg border border-amber-300/30 bg-amber-300/10 px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap text-amber-100">
            {error.name}: {error.message}
            {where.length > 0 && `\n\n${where.join('\n')}`}
          </pre>
          <button
            type="button" onClick={() => window.location.reload()}
            className="mt-3 rounded-md border border-cyan/50 bg-cyan/10 px-3 py-1.5 text-xs text-ice hover:bg-cyan/20"
          >
            Sayfayı yeniden yükle
          </button>
        </div>
      </div>
    )
  }
}
