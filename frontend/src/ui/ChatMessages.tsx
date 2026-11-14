import { useEffect, useRef } from 'react'
import { useCosmicStore } from '../store/useCosmicStore'
import type { ChatMessage } from '../store/types'
import { ASTRA_GREETING } from './astra'

function Bubble({ role, text, sources, commands, status }: Pick<ChatMessage, 'role' | 'text' | 'sources' | 'commands' | 'status'>) {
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
        <span className="whitespace-pre-wrap break-words">{text}</span>
        {!isUser && status === 'error' && <p className="mt-2 text-xs text-amber-200">Yanıt tamamlanamadı.</p>}
        {!!sources?.length && (
          <div className="mt-3 border-t border-electric/20 pt-2 text-xs text-metal">
            <p className="mb-1 font-mono uppercase tracking-wider">Context sources</p>
            <ul className="space-y-2">
              {sources.map((source, index) => (
                <li key={`${source.title}-${index}`}>
                  {source.url ? <a className="text-cyan underline underline-offset-2" href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a> : source.title}
                  {source.kind === 'sample' && <span className="ml-2 inline-block rounded border border-metal/30 px-1.5 py-0.5 text-[10px]">Sample data</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
        {!!commands?.length && <p className="mt-2 text-xs text-metal">İstek kaydedildi. Sahne kontrolü Faz 3’te etkinleşecek.</p>}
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
  }, [messages, isLoading])

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3" tabIndex={0} aria-label="Conversation">
      <ul role="log" aria-live="polite" aria-relevant="additions" className="flex flex-col gap-2.5">
        <Bubble role="assistant" text={ASTRA_GREETING} />
        {messages.map((message) => (
          (message.text || message.status === 'error') && <Bubble key={message.id} {...message} />
        ))}
        {isLoading && (
          <li className="flex items-center gap-2 px-1 text-xs text-metal">
            <span className="astra-loading-orbit" aria-hidden="true"><span /></span>
            ASTRA is responding…
          </li>
        )}
        <li ref={endRef} aria-hidden="true" />
      </ul>
    </div>
  )
}
