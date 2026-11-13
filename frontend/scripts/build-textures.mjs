/**
 * NASA kaynak görsellerinden Dünya dokularını üretir.
 *
 * Kullanım: node scripts/build-textures.mjs <kaynak-klasörü>
 *
 * Kaynak klasöründe beklenen dosyalar ve indirme adresleri
 * public/textures/SOURCES.md içinde listelenir. Bulut dosyası isteğe bağlıdır;
 * yoksa atlanır ve sahne bulut katmanı olmadan çalışır.
 */
import { existsSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const srcDir = resolve(process.argv[2] ?? 'textures-src')
const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'textures')
mkdirSync(outDir, { recursive: true })

/** Kalite profilleri: dosya soneki → genişlik (yükseklik = genişlik / 2). */
const SIZES = { '4k': 4096, '2k': 2048 }

const src = (name) => join(srcDir, name)
const need = (name) => {
  if (!existsSync(src(name))) throw new Error(`Kaynak dosya eksik: ${src(name)}`)
  return src(name)
}

async function writeSizes(makeImage, baseName, quality) {
  for (const [suffix, width] of Object.entries(SIZES)) {
    const file = join(outDir, `${baseName}-${suffix}.jpg`)
    const image = await makeImage()
    await image
      .resize(width, width / 2, { kernel: 'lanczos3' })
      .jpeg({ quality, mozjpeg: true })
      .toFile(file)
    console.log('yazıldı', file)
  }
}

// Gündüz: Blue Marble batı ve doğu yarıları (her biri 4096x4096, eşdikdörtgen)
// yan yana birleştirilir → 8192x4096.
const west = need('bluemarble-west-4096.png')
const east = need('bluemarble-east-4096.png')
await writeSizes(
  async () => {
    const joined = await sharp({
      create: { width: 8192, height: 4096, channels: 3, background: '#000' },
    })
      .composite([
        { input: west, left: 0, top: 0 },
        { input: east, left: 4096, top: 0 },
      ])
      .png()
      .toBuffer()
    return sharp(joined)
  },
  'earth-day',
  86,
)

// Gece: Black Marble 2016 (13500x6750).
const night = need('BlackMarble_2016_3km.jpg')
await writeSizes(async () => sharp(night, { limitInputPixels: false }), 'earth-night', 84)

// Bulut (isteğe bağlı): gri tonlamalı bulut haritası.
const cloudName = ['cloud_combined_8192.tif', 'cloud_combined_2048.jpg'].find((n) =>
  existsSync(src(n)),
)
if (cloudName) {
  await writeSizes(
    async () => sharp(src(cloudName), { limitInputPixels: false }).greyscale(),
    'earth-clouds',
    82,
  )
} else {
  console.log('bulut kaynağı yok, atlandı')
}
