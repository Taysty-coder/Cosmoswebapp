import { useState, type FormEvent, type Ref } from 'react'
import { useCosmicStore } from '../store/useCosmicStore'
import { sendChatMessage, MAX_MESSAGE_LENGTH } from '../api/chat'

interface ChatInputProps {
  inputRef: Ref<HTMLInputElement>
  /** Kutuya odaklanınca çağrılır (küçük paneli genişletmek için). */
  onFocus?: () => void
}

export function ChatInput({ inputRef, onFocus }: ChatInputProps) {
  const [value, setValue] = useState('')
  const isLoading = useCosmicStore((state) => state.chat.isLoading)
  const canSend = value.trim().length > 0 && !isLoading

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!canSend) return
    void sendChatMessage(value)
    setValue('')
  }

  return (
    <form onSubmit={handleSubmit} className="flex shrink-0 items-center gap-2 border-t border-electric/15 p-3">
      <label htmlFor="astra-input" className="sr-only">
        AURA’ya mesaj yaz
      </label>
      <input
        id="astra-input"
        ref={inputRef}
        type="text"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onFocus={onFocus}
        placeholder="AURA’ya alanlardaki değişimi sor…"
        autoComplete="off"
        maxLength={MAX_MESSAGE_LENGTH}
        className="min-w-0 flex-1 rounded-lg border border-electric/20 bg-space-black/50 px-3 py-2 text-sm text-ice placeholder:text-metal/70"
      />
      <button
        type="submit"
        disabled={!canSend}
        aria-label="Mesajı gönder"
        className="grid size-9 shrink-0 place-items-center rounded-lg border border-cyan/40 bg-cyan/10 text-cyan transition-colors hover:bg-cyan/20 disabled:cursor-not-allowed disabled:border-metal/20 disabled:bg-transparent disabled:text-metal/50"
      >
        <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M3 10h13M11 5l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </form>
  )
}
