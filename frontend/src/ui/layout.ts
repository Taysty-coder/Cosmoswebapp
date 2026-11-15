import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { CAMERA, EARTH_RADIUS, EARTH_SCREEN_X, SPLIT_LAYOUT_MIN_WIDTH, WIDE_LAYOUT_MIN_WIDTH } from '../scene/constants'
import { notifySceneView, sceneView } from '../scene/earthRig'
import { useReducedMotion } from '../scene/useReducedMotion'
import { useCosmicStore } from '../store/useCosmicStore'
import type { ActiveView } from '../store/types'

/**
 * Geniş ekran yerleşimi (GOREVLER.md, "Arayüz planı → Yerleşim kuralları").
 * Ölçüler rem cinsindendir ve styles/tokens.css içindeki kurallarla aynı olmalıdır;
 * biri değişirse öteki de güncellenir.
 */
export const LAYOUT_REM = {
  /** Panellerin ekran kenarına uzaklığı. */
  edge: 1,
  /** Sol şerit genişliği. */
  strip: 24,
  /** Veri sayfası genişliği: min(46rem, 52vw). */
  page: 46,
  pageVw: 52,
  /** Küçük ASTRA paneli: sağ ve alt boşluk, genişlik, yükseklik. */
  chatCollapsedEdge: 1.5,
  chatCollapsedWidth: 22,
  chatCollapsedHeight: 11,
  /** Açık ASTRA paneli genişliği: clamp(22rem, 26vw, 26rem). */
  chatExpandedMin: 22,
  chatExpandedVw: 26,
  chatExpandedMax: 26,
  /** Dünya diski ile panel arasında bırakılan boşluk. */
  gap: 1,
  /** Astronotun ekrandaki boyu (geniş ekran). */
  astronautHeight: 19,
  /** Sağda daha geniş boşluk: astronotun açık kolu sohbet sütunundan biraz taşar. */
  rightGap: 2,
  /** Alan kartının alt sayfası: en çok 38vh yükseklik, üst menünün altı 5rem. */
  sheetVh: 38,
  top: 5,
} as const

/** Dünya diskinin (atmosfer kenarı dahil) yarıçapına eklenen pay. */
const DISC_MARGIN = 1.05
/** Odakta diskin üst ve alt kenarda bıraktığı boşluk (rem; üst menü dahil). */
const FOCUS_VERTICAL_MARGIN = 5

export type ChatMode = 'collapsed' | 'expanded' | 'fullscreen'
export type LeftPanel = 'strip' | 'page' | 'none'

export interface LayoutInput {
  width: number
  height: number
  activeView: ActiveView
  analysisPanelOpen: boolean
  chatMode: ChatMode
  /** Alan kartının alt sayfası açık mı (sol şerit ile sohbet arasında, altta). */
  bottomSheet?: boolean
  /** 1rem'in piksel karşılığı. */
  rem?: number
}

export interface SceneLayout {
  /** Soldan kaplanan piksel (panel + kenar + boşluk). */
  left: number
  /** Sağdan kaplanan piksel. */
  right: number
  /** Dünya'nın yatay merkezi (genişliğin oranı). */
  centerX: number
  /** Dünya'nın dikey merkezi (yüksekliğin oranı); alt sayfa açıkken 0,5'ten küçüktür. */
  centerY: number
  /** Görüntü küçültme çarpanı; boşluk diske yetmezse 1'den büyüktür. */
  scale: number
  /**
   * Bir alana odaklanırken kameranın Dünya merkezine en kısa uzaklığı: disk paneller
   * arasındaki boşluğa sığar. 0 ise sınır yoktur (dar ekran, tam ekran sohbet).
   */
  focusDistance: number
}

/** Hangi görünümde solda hangi panel durur. */
export function leftPanelFor(activeView: ActiveView, analysisPanelOpen: boolean): LeftPanel {
  if (activeView === 'astra') return 'none'
  if (activeView === 'discoveries' || activeView === 'about') return 'page'
  if (activeView === 'home' || activeView === 'explore' || activeView === 'emissions' || activeView === 'future') return 'strip'
  return analysisPanelOpen ? 'strip' : 'none'
}

/** Genel görünümde Dünya diskinin ekrandaki yarıçapı (piksel). */
export function earthDiscRadius(height: number): number {
  const halfFov = (CAMERA.fov * Math.PI) / 360
  const angular = Math.asin(Math.min(1, EARTH_RADIUS / CAMERA.distance))
  return ((height / 2) * Math.tan(angular)) / Math.tan(halfFov)
}

/** Disk yarıçapının `radius` piksel olacağı kamera uzaklığı (`earthDiscRadius`'un tersi). */
export function distanceForDiscRadius(radius: number, height: number): number {
  const halfFov = (CAMERA.fov * Math.PI) / 360
  const t = (radius * Math.tan(halfFov)) / (height / 2)
  return EARTH_RADIUS / Math.sin(Math.atan(t))
}

/**
 * Açık panellerden Dünya'nın yerini hesaplar (saf fonksiyon):
 * `merkez = (sol + (genişlik - sol - sağ) / 2) / genişlik`.
 * Dar ekranda (1024 pikselin altı) eski yerleşim korunur.
 */
export function computeSceneLayout({
  width, height, activeView, analysisPanelOpen, chatMode, bottomSheet = false, rem = 16,
}: LayoutInput): SceneLayout {
  if (width < WIDE_LAYOUT_MIN_WIDTH) {
    return { left: 0, right: 0, centerX: width >= SPLIT_LAYOUT_MIN_WIDTH ? EARTH_SCREEN_X : 0.5, centerY: 0.5, scale: 1, focusDistance: 0 }
  }
  // Tam ekran sohbet her şeyi örter; Dünya ortada kalır.
  if (chatMode === 'fullscreen') return { left: 0, right: 0, centerX: 0.5, centerY: 0.5, scale: 1, focusDistance: 0 }

  const r = LAYOUT_REM
  const gap = r.gap * rem
  const panel = leftPanelFor(activeView, analysisPanelOpen)
  const leftWidth = panel === 'strip' ? r.strip * rem : panel === 'page' ? Math.min(r.page * rem, (r.pageVw / 100) * width) : 0
  const left = leftWidth > 0 ? r.edge * rem + leftWidth + gap : 0

  // Küçük sohbet ve üstündeki astronot sağ sütunu kaplar; Dünya ona da binmez.
  const rightGap = r.rightGap * rem
  const right = chatMode === 'expanded'
    ? r.edge * rem + clamp((r.chatExpandedVw / 100) * width, r.chatExpandedMin * rem, r.chatExpandedMax * rem) + rightGap
    : r.chatCollapsedEdge * rem + r.chatCollapsedWidth * rem + rightGap

  const free = Math.max(1, width - left - right)
  const disc = 2 * earthDiscRadius(height) * DISC_MARGIN

  // Alt sayfa açıksa Dünya üst menü ile sayfa arasındaki boşluğa çıkar ve gerekirse küçülür.
  const sheetOpen = bottomSheet && panel === 'strip'
  const top = sheetOpen ? r.top * rem : 0
  const bottom = sheetOpen ? (r.sheetVh / 100) * height + r.edge * rem + gap : 0
  const freeHeight = Math.max(1, height - top - bottom)

  // Odakta disk boşluğa ve üst menü ile alt kenar arasına sığar; genel görünümden yakına gelinmez.
  const scale = Math.max(1, disc / free, sheetOpen ? disc / freeHeight : 1)
  const verticalRoom = sheetOpen ? freeHeight / 2 - gap : height / 2 - FOCUS_VERTICAL_MARGIN * rem
  // Alt sayfa açıkken görüntü `scale` kadar küçülür; disk ekranda yine boşluğa sığsın
  // diye odak uzaklığı küçültülmemiş görüntüye göre hesaplanır.
  const fitRadius = (Math.min(free / 2, verticalRoom) / DISC_MARGIN) * (sheetOpen ? scale : 1)
  const focusDistance = Math.max(CAMERA.minDistance, distanceForDiscRadius(Math.max(1, fitRadius), height))
  return {
    left,
    right,
    centerX: (left + free / 2) / width,
    centerY: sheetOpen ? (top + freeHeight / 2) / height : 0.5,
    scale,
    focusDistance,
  }
}

/**
 * Astronotun ekrandaki yeri (genişlik/yükseklik oranı) ve boyu. Geniş ekranda küçük
 * sohbetin ortasının üstünde, alt kenarı panelin hemen üstündedir (`from: 'bottom'`) ve
 * boyu sabit `heightPx` pikseldir ki kolları sohbet sütununa sığsın. Dar ekranda eski
 * konum (gövde merkezi) ve ekran yüksekliğiyle orantılı boy korunur (`heightPx: null`).
 */
export function astronautAnchor(
  width: number,
  height: number,
  rem = rootRem(),
): { x: number; y: number; from: 'center' | 'bottom'; heightPx: number | null } {
  if (width < WIDE_LAYOUT_MIN_WIDTH) return { x: 0.845, y: 0.56, from: 'center', heightPx: null }
  const r = LAYOUT_REM
  const x = width - (r.chatCollapsedEdge + r.chatCollapsedWidth / 2) * rem
  const bottom = height - (r.chatCollapsedEdge + r.chatCollapsedHeight + r.gap) * rem
  const heightPx = Math.min(r.astronautHeight * rem, bottom - 6 * rem)
  return { x: x / width, y: bottom / height, from: 'bottom', heightPx }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

let cachedRem: number | null = null
/** Kök yazı boyutu (piksel); ilk okunuşta önbelleğe alınır. */
function rootRem(): number {
  if (cachedRem === null) {
    const parsed = typeof document === 'undefined' ? NaN : parseFloat(getComputedStyle(document.documentElement).fontSize)
    cachedRem = Number.isFinite(parsed) && parsed > 0 ? parsed : 16
  }
  return cachedRem
}

function useWindowSize() {
  const [size, setSize] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }))
  useEffect(() => {
    const update = () => setSize({ width: window.innerWidth, height: window.innerHeight })
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  return size
}

/** Geçiş süresi (sn). */
const LAYOUT_DURATION = 0.6

/**
 * Açık panellere göre `sceneView.centerX` ve `scale` değerlerini yazar. Değişimler
 * 0,6 saniyede yumuşakça geçer; azaltılmış harekette ve ilk açılışta anında yazılır.
 */
export function useSceneLayout(): void {
  const activeView = useCosmicStore((state) => state.activeView)
  const analysisPanelOpen = useCosmicStore((state) => state.analysisPanelOpen)
  const isOpen = useCosmicStore((state) => state.chat.isOpen)
  const isFullscreen = useCosmicStore((state) => state.chat.isFullscreen)
  const bottomSheet = useCosmicStore((state) => state.siteSheet !== null || state.countrySheet !== null)
  const { width, height } = useWindowSize()
  const reducedMotion = useReducedMotion()
  const first = useRef(true)

  const chatMode: ChatMode = isFullscreen ? 'fullscreen' : isOpen ? 'expanded' : 'collapsed'

  useLayoutEffect(() => {
    const { centerX, centerY, scale, focusDistance } = computeSceneLayout({
      width, height, activeView, analysisPanelOpen, chatMode, bottomSheet, rem: rootRem(),
    })
    // Kamera geçişi (scene/SiteFlight.tsx) bir sonraki odakta bu sınırı okur.
    sceneView.focusDistance = focusDistance
    gsap.killTweensOf(sceneView)
    if (first.current || reducedMotion) {
      first.current = false
      sceneView.centerX = centerX
      sceneView.centerY = centerY
      sceneView.scale = scale
      notifySceneView()
      return
    }
    gsap.to(sceneView, { centerX, centerY, scale, duration: LAYOUT_DURATION, ease: 'power2.inOut', onUpdate: notifySceneView })
  }, [width, height, activeView, analysisPanelOpen, chatMode, bottomSheet, reducedMotion])

  useEffect(() => () => {
    gsap.killTweensOf(sceneView)
  }, [])
}
