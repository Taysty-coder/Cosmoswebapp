import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import gsap from 'gsap'
import { Plane, Vector3 } from 'three'
import { useCosmicStore } from '../store/useCosmicStore'
import { useReducedMotion } from './useReducedMotion'

/**
 * ASTRA'nın (astronot + sohbet paneli) ortak hareket durumu. Tek denetleyici buradadır:
 * sohbet durumu değişince panelin inset değeri ve astronotun `dock` değeri tek GSAP
 * timeline'ında birlikte ilerler. React durumu değildir; sahne her karede okur, yeniden çizim
 * tetiklemez.
 */
export type AstraPhase = 'collapsed_idle' | 'opening' | 'expanded_idle' | 'thinking' | 'responding' | 'closing'

/** Panelin açılma/kapanma ve astronotun yer değiştirme süresi (sn). CSS'e `--astra-dock` olarak yazılır. */
export const DOCK_SECONDS = 0.8
/** GSAP `power2.inOut` eğrisinin CSS karşılığı (easeInOutCubic). */
export const DOCK_EASE_CSS = 'cubic-bezier(0.65, 0, 0.35, 1)'
const DOCK_EASE = 'power2.inOut'

export const presence = {
  /** 0: ana ekrandaki büyük astronot; 1: açık panelin sağ üst köşesindeki küçük astronot. */
  dock: 0,
  /** Tam ekran sohbet (0–1): karartma perdesi koyulaştığı için ışık buna göre artar. */
  full: 0,
  /** ASTRA yanıt bekliyor, henüz metin gelmedi (0–1). */
  think: 0,
  /** Yanıt metni akıyor (0–1). */
  respond: 0,
  /** Yanıt tamamlanınca bir kez 0 → 1 ilerler: tek küçük baş eğme. */
  nod: 0,
  /** Sohbet paneli; küçük astronotun hedefi her karede bunun ölçüsünden hesaplanır. */
  panel: null as HTMLElement | null,
}

/**
 * Küçük astronotun panel kenarının altında kalan kısmını kesen düzlem (dünya uzayı).
 * AstronautRig her karede günceller; astronot malzemeleri `clippingPlanes` olarak kullanır.
 */
export const astronautClip = new Plane(new Vector3(0, 1, 0), 1e6)

const listeners = new Set<() => void>()

/** Hareket durumu sahne dışından değiştiğinde çağrılacak dinleyici (isteğe bağlı çizimde kare ister). */
export function onPresenceChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function notify(): void {
  listeners.forEach((listener) => listener())
}

export interface PhaseInput {
  /** Panel açık (genişlemiş ya da tam ekran). */
  docked: boolean
  /** Açılma/kapanma geçişi sürüyor. */
  moving: boolean
  isLoading: boolean
  /** Akan yanıtın metni gelmeye başladı. */
  hasStreamText: boolean
}

/** Sohbet durumundan ASTRA'nın evresini çıkarır (saf fonksiyon). Geçiş, yükleme durumundan önce gelir. */
export function resolvePhase({ docked, moving, isLoading, hasStreamText }: PhaseInput): AstraPhase {
  if (moving) return docked ? 'opening' : 'closing'
  if (isLoading) return hasStreamText ? 'responding' : 'thinking'
  return docked ? 'expanded_idle' : 'collapsed_idle'
}

/**
 * Store'daki sohbet durumunu `presence` değerlerine bağlar ve evreyi döndürür. Uygulamada
 * bir kez (HoloChat içinde) çağrılır. Hızlı art arda aç/kapa: GSAP aynı değerin üstüne
 * yazarak bulunduğu yerden devam eder; panel de ölçülen son konumdan döner.
 */
export function useAstraPresence(panelRef: RefObject<HTMLElement | null>): AstraPhase {
  const docked = useCosmicStore((state) => state.chat.isOpen || state.chat.isFullscreen)
  const fullscreen = useCosmicStore((state) => state.chat.isFullscreen)
  const isLoading = useCosmicStore((state) => state.chat.isLoading)
  // Yalnızca "metin gelmeye başladı" bilgisi: her token'da değil, bir kez değişir.
  const hasStreamText = useCosmicStore((state) => {
    const last = state.chat.messages[state.chat.messages.length - 1]
    return state.chat.isLoading && last?.role === 'assistant' && last.text.length > 0
  })
  const reducedMotion = useReducedMotion()
  const [moving, setMoving] = useState(false)
  const first = useRef(true)
  const previousRect = useRef<DOMRect | null>(null)
  const [viewport, setViewport] = useState(0)

  useEffect(() => {
    const resize = () => setViewport((value) => value + 1)
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])

  useLayoutEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    presence.panel = panel
    // CSS supplies responsive endpoints; one GSAP timeline owns both the panel
    // and the model. CSS reversal shortening must not desynchronize the two.
    const from = previousRect.current
    panel.style.removeProperty('inset')
    const to = panel.getBoundingClientRect()
    const inset = (rect: DOMRect) => `${rect.top}px ${window.innerWidth - rect.right}px ${window.innerHeight - rect.bottom}px ${rect.left}px`
    const target = { dock: docked ? 1 : 0, full: fullscreen ? 1 : 0 }
    if (first.current || reducedMotion || !from) {
      first.current = false
      previousRect.current = to
      gsap.killTweensOf(presence, 'dock,full')
      Object.assign(presence, target)
      setMoving(false)
      notify()
      // Azaltılmış harekette panel anında yer değiştirir; yeni ölçü bir sonraki karede okunur.
      const frame = requestAnimationFrame(notify)
      return () => cancelAnimationFrame(frame)
    }
    setMoving(presence.dock !== target.dock)
    const timeline = gsap.timeline({
      defaults: { duration: DOCK_SECONDS, ease: DOCK_EASE },
      onUpdate: () => {
        previousRect.current = panel.getBoundingClientRect()
        notify()
      },
      onComplete: () => {
        panel.style.removeProperty('inset')
        previousRect.current = panel.getBoundingClientRect()
        setMoving(false)
        notify()
      },
    })
    timeline.fromTo(panel, { inset: inset(from) }, { inset: inset(to) }, 0)
    timeline.to(presence, target, 0)
    return () => { timeline.kill() }
  }, [docked, fullscreen, reducedMotion, viewport, panelRef])

  const thinking = isLoading && !hasStreamText
  const responding = isLoading && hasStreamText
  const wasLoading = useRef(false)
  useEffect(() => {
    const target = { think: thinking ? 1 : 0, respond: responding ? 1 : 0 }
    const finished = wasLoading.current && !isLoading
    wasLoading.current = isLoading
    if (reducedMotion) {
      gsap.killTweensOf(presence, 'think,respond,nod')
      Object.assign(presence, target, { nod: 0 })
      notify()
      return
    }
    gsap.to(presence, { ...target, duration: 0.6, ease: 'sine.inOut', overwrite: 'auto', onUpdate: notify })
    // Yanıt hatasız tamamlandıysa tek küçük baş eğme.
    const messages = useCosmicStore.getState().chat.messages
    if (finished && messages[messages.length - 1]?.status === 'complete') {
      gsap.fromTo(presence, { nod: 0 }, { nod: 1, duration: 0.9, ease: 'sine.inOut', overwrite: 'auto', onUpdate: notify })
    }
  }, [thinking, responding, isLoading, reducedMotion])

  useEffect(() => () => {
    gsap.killTweensOf(presence)
  }, [])

  return resolvePhase({ docked, moving, isLoading, hasStreamText })
}
