import { useCosmicStore } from '../store/useCosmicStore'

/**
 * Faz 1B: backend henüz yok. ASTRA her mesaja aynı sabit cevabı verir ve bunun
 * demo olduğunu açıkça söyler. Faz 2'de bu dosyanın yerini gerçek /api/chat
 * istemcisi alacak.
 */
export const ASTRA_GREETING = "Hello, Explorer. I'm ASTRA. Where shall we explore today?"

export const DEMO_REPLY =
  "I'm running in demo mode, so I can't answer questions yet. This is a fixed reply — live answers arrive once I'm connected to mission control."

const DEMO_REPLY_DELAY_MS = 600

/** Kullanıcı mesajını ekler ve kısa bir gecikmeyle sabit demo cevabını yazar. */
export function sendDemoMessage(text: string) {
  const message = text.trim()
  const store = useCosmicStore.getState()
  if (!message || store.chat.isLoading) return

  store.addMessage({ role: 'user', text: message })
  store.setChatLoading(true)

  window.setTimeout(() => {
    const { addMessage, setChatLoading } = useCosmicStore.getState()
    addMessage({ role: 'assistant', text: DEMO_REPLY })
    setChatLoading(false)
  }, DEMO_REPLY_DELAY_MS)
}
