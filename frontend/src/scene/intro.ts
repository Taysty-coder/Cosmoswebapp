import gsap from 'gsap'

/**
 * Açılış animasyonunun ilerleme değerleri (0 → 1). Sahne bileşenleri bunları
 * her karede okur; React durumu değildir, bu yüzden yeniden çizim tetiklemez.
 */
export const intro = { stars: 0, earth: 0, astronaut: 0 }

/**
 * Aynı ilerlemenin shader uniform'u olarak paylaşılan hali. Malzemeler bu
 * nesneleri doğrudan `uReveal` olarak kullanır.
 */
export const revealUniforms = { stars: { value: 0 }, earth: { value: 0 } }

function setProgress(values: Partial<typeof intro>) {
  Object.assign(intro, values)
  syncUniforms()
}

function syncUniforms() {
  revealUniforms.stars.value = intro.stars
  revealUniforms.earth.value = intro.earth
}

/** Açılışta en son beliren arayüz öğeleri bu niteliği taşır. */
const UI_SELECTOR = '[data-intro-ui]'

/**
 * Açılışı oynatır: uzay → Dünya → astronot → arayüz. Azaltılmış hareket
 * istenmişse her şey anında görünür. Dönen fonksiyon animasyonu iptal eder.
 */
export function playIntro(reducedMotion: boolean): () => void {
  const ui = gsap.utils.toArray<HTMLElement>(UI_SELECTOR)

  // `?intro=skip`: geliştirme ve demo provası için açılışı atlar.
  const skip = new URLSearchParams(window.location.search).get('intro') === 'skip'

  if (reducedMotion || skip) {
    setProgress({ stars: 1, earth: 1, astronaut: 1 })
    gsap.set(ui, { clearProps: 'opacity,visibility,transform' })
    return () => {}
  }

  setProgress({ stars: 0, earth: 0, astronaut: 0 })
  gsap.set(ui, { autoAlpha: 0, y: -6 })

  const timeline = gsap
    .timeline({ defaults: { ease: 'power2.out' }, onUpdate: syncUniforms })
    .to(intro, { stars: 1, duration: 1.1 }, 0.1)
    .to(intro, { earth: 1, duration: 1.4 }, 0.6)
    .to(intro, { astronaut: 1, duration: 1.2, ease: 'power3.out' }, 1.5)
    .to(
      ui,
      { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.12, clearProps: 'opacity,visibility,transform' },
      2.3,
    )

  return () => {
    timeline.kill()
    setProgress({ stars: 1, earth: 1, astronaut: 1 })
    gsap.set(ui, { clearProps: 'opacity,visibility,transform' })
  }
}
