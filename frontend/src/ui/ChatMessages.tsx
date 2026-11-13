import { useEffect, useRef } from 'react'
import { useCosmicStore } from '../store/useCosmicStore'
import type { ChatMessage } from '../store/types'
import { ASTRA_GREETING } from './demoReply'

function Bubble({ role, text }: Pick<ChatMessage, 'role' | 'text'>) {
  const isUser = role === 'user'
  return (
    <li className={isUser ? 'flex justify-end' : 'flex justify-start'}>
      <div
        className={
          isUser
            ? 'max-w-[85%] rounded-2xl rounded-br-sm border border-electric/30 bg-electric/15 px-3.5 py-2 text-sm text-ice'
            : 'max-w-[85%] rounded-2xl rounded-bl-sm border border-ice/10 bg-ice/5 px-3.5 py-2 text-sm text-ice/90'
        }
      >
        <span className="sr-only">{isUser ? 'You: ' : 'ASTRA: '}</span>
        {text}
      </div>
    </li>
  )
}

/** Genişlemiş paneldeki mesaj listesi. Yeni mesajlar ekran okuyucuya duyurulur. */
export function ChatMessages() {
  const messages = useCosmicStore((state) => state.chat.messages)
  const isLoading = useCosmicStore((state) => state.chat.isLoading)
  const endRef = useRef<HTMLLIElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages.length, isLoading])

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3" tabIndex={0} aria-label="Conversation">
      <ul role="log" aria-live="polite" aria-relevant="additions" className="flex flex-col gap-2.5">
        <Bubble role="assistant" text={ASTRA_GREETING} />
        {messages.map((message) => (
          <Bubble key={message.id} role={message.role} text={message.text} />
        ))}
        {isLoading && (
          <li className="flex items-center gap-2 px-1 text-xs text-metal">
            <span className="holo-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            ASTRA is responding…
          </li>
        )}
        <li ref={endRef} aria-hidden="true" />
      </ul>
    </div>
  )
}
