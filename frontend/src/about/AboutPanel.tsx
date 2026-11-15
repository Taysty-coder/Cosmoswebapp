import { useState } from 'react'
import { PagePanel } from '../ui/PagePanel'

type AboutTab = 'overview' | 'sources' | 'methodology' | 'architecture' | 'team'

export function AboutPanel() {
  const [activeTab, setActiveTab] = useState<AboutTab>('overview')

  const tabs: { id: AboutTab; label: string }[] = [
    { id: 'overview', label: 'Genel Bakış' },
    { id: 'sources', label: 'Veri Kaynakları' },
    { id: 'methodology', label: 'Bilimsel Metodoloji' },
    { id: 'architecture', label: 'Teknoloji Mimarisi' },
    { id: 'team', label: 'Ekip ve Görev' },
  ]

  return (
    <PagePanel
      id="about"
      title="Görev Hakkında & Bilimsel Dokümantasyon"
      subtitle="NASA Space Apps Challenge · Yapay Zekâ Destekli Dünya Gözlem ve İklim Platformu"
      badge="v0.2.0"
    >
      {/* Sekmeler */}
      <div className="flex flex-wrap gap-2 border-b border-electric/15 pb-3" role="tablist">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`rounded border px-3 py-1.5 font-mono text-xs transition-colors ${
                isActive
                  ? 'border-cyan bg-cyan/15 text-cyan'
                  : 'border-electric/20 bg-[#070b1c]/50 text-metal hover:border-cyan/40 hover:text-ice'
              }`}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      <div className="mt-4">
        {/* 1. Genel Bakış */}
        {activeTab === 'overview' && (
          <div className="space-y-4 text-xs leading-relaxed text-ice/90">
            <div className="rounded-lg border border-cyan/20 bg-cyan/[0.04] p-4">
              <h3 className="font-semibold text-sm text-cyan">KOZMİK KOMUTA Vizyonu</h3>
              <p className="mt-2 text-metal">
                NASA Mission Control estetiğini modern bir yapay zekâ iklim laboratuvarıyla birleştiren platform;
                Dünya’nın son çeyrek asırlık (2001–2025) çevresel değişimini güvenilir uydu ve reanaliz verileriyle
                kamuoyuna, araştırmacılara ve karar vericilere interaktif biçimde sunar.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-electric/15 bg-[#070b1c]/70 p-3">
                <span className="font-mono text-[10px] text-cyan uppercase">01 · İnteraktif 3D Küre</span>
                <p className="mt-1 text-metal">
                  Gerçekçi yörünge kamerası, NASA Black Marble gece ve Blue Marble gündüz dokuları, atmosfer ve bulut simülasyonu.
                </p>
              </div>
              <div className="rounded-lg border border-electric/15 bg-[#070b1c]/70 p-3">
                <span className="font-mono text-[10px] text-cyan uppercase">02 · Doğrulanmış Analiz</span>
                <p className="mt-1 text-metal">
                  OLS lineer regresyon, Newey-West HAC standart hataları ve Bonferroni p-değeri düzeltmesiyle istatistiki titizlik.
                </p>
              </div>
              <div className="rounded-lg border border-electric/15 bg-[#070b1c]/70 p-3">
                <span className="font-mono text-[10px] text-cyan uppercase">03 · ASTRA Yapay Zekâ</span>
                <p className="mt-1 text-metal">
                  Gemini LLM destekli, gerçek veri tabanına SSE ve function calling ile bağlı, halüsinasyonsuz bilimsel asistan.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* 2. Veri Kaynakları */}
        {activeTab === 'sources' && (
          <div className="space-y-3">
            <div className="rounded-lg border border-electric/15 bg-[#070b1c]/70 p-3">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-xs text-ice">NASA POWER (Prediction Of Worldwide Energy Resources)</h4>
                <span className="font-mono text-[10px] text-cyan">Gözlem / Reanaliz</span>
              </div>
              <p className="mt-1 text-xs text-metal">
                MERRA-2 küresel veri asimilasyon modeli tabanlı meteorolojik değişkenler. 0.5° × 0.5° mekânsal çözünürlükte 2 metrelik yüzey sıcaklığı (T2M) ve düzeltilmiş aylık yağış (PRECTOTCORR) serileri (2001–2025).
              </p>
            </div>

            <div className="rounded-lg border border-electric/15 bg-[#070b1c]/70 p-3">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-xs text-ice">NASA MODIS (Terra & Aqua Uyduları)</h4>
                <span className="font-mono text-[10px] text-cyan">Optik Uydu</span>
              </div>
              <p className="mt-1 text-xs text-metal">
                MOD13Q1 / MYD13Q1 250 metre mekânsal çözünürlüklü 16 günlük kompozitlerden türetilen normalize edilmiş bitki örtüsü fark indeksi (NDVI) ve geliştirilmiş bitki indeksi (EVI).
              </p>
            </div>

            <div className="rounded-lg border border-electric/15 bg-[#070b1c]/70 p-3">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-xs text-ice">Our World in Data (OWID) · Global Carbon Project</h4>
                <span className="font-mono text-[10px] text-cyan">Emisyon İstatistiği</span>
              </div>
              <p className="mt-1 text-xs text-metal">
                Ulusal fosil yakıt, sanayi ve arazi kullanımı karbon dioksit (CO₂) emisyonları, kişi başına emisyon ve küresel emisyon payları veritabanı.
              </p>
            </div>

            <div className="rounded-lg border border-electric/15 bg-[#070b1c]/70 p-3">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-xs text-ice">NASA NEX-GDDP-CMIP6</h4>
                <span className="font-mono text-[10px] text-cyan">İklim Projeksiyonu</span>
              </div>
              <p className="mt-1 text-xs text-metal">
                CMIP6 senaryoları (SSP1-2.6, SSP2-4.5, SSP3-7.0) kapsamında küresel iklim modellerinin yüksek çözünürlüklü istatistiksel ölçek küçültme (downscaling) projeksiyonları (2015–2100).
              </p>
            </div>
          </div>
        )}

        {/* 3. Bilimsel Metodoloji */}
        {activeTab === 'methodology' && (
          <div className="space-y-3 text-xs leading-relaxed text-metal">
            <div className="rounded-lg border border-electric/15 bg-[#070b1c]/70 p-3.5">
              <h4 className="font-semibold text-ice">1. Zaman Serisi Eğilim Analizi (OLS + Newey-West HAC)</h4>
              <p className="mt-1">
                İklim serilerinde artıkların (residuals) otokorelasyonlu ve heteroskedastik yapısı standart en küçük kareler tahmininin varyansını küçümser ve sahte anlamlılık üretir. Platformumuz, ardışık bağımlılıkları hesaba katan 3 yıllık Bartlett çekirdekli Newey-West HAC standart hata kovaryans matrisini kullanır.
              </p>
            </div>

            <div className="rounded-lg border border-electric/15 bg-[#070b1c]/70 p-3.5">
              <h4 className="font-semibold text-ice">2. Çoklu Test Kontrolü (Bonferroni Düzeltmesi)</h4>
              <p className="mt-1">
                5 bölge ve 3 değişken için yürütülen 15 eş zamanlı hipotez testinde Tip I hata (yanlış pozitif) patlamasını önlemek amacıyla anlamlılık eşiği α = 0.05 / 15 ≈ 0.00333 olarak katı bir biçimde kontrol edilir.
              </p>
            </div>

            <div className="rounded-lg border border-electric/15 bg-[#070b1c]/70 p-3.5">
              <h4 className="font-semibold text-ice">3. Referans Normalleri ve Sapma (Anomali)</h4>
              <p className="mt-1">
                Sapmalar, WMO standartlarına uygun olarak 2001–2020 temel referans döneminin her takvim ayı ortalamasından fark olarak hesaplanır. Mevsimsellik bu sayede arındırılır.
              </p>
            </div>

            <div className="rounded-lg border border-electric/15 bg-[#070b1c]/70 p-3.5">
              <h4 className="font-semibold text-ice">4. Veri Bütünlüğü ve Sıfır Sentetik Veri İlkesi</h4>
              <p className="mt-1">
                Platform hiçbir koşulda eksik ayları yapay olarak enterpole etmez ya da doldurmaz. Veri yetersiz olduğunda bu durum açıkça raporlanır.
              </p>
            </div>
          </div>
        )}

        {/* 4. Teknoloji Mimarisi */}
        {activeTab === 'architecture' && (
          <div className="grid gap-3 sm:grid-cols-2 text-xs text-metal">
            <div className="rounded-lg border border-electric/15 bg-[#070b1c]/70 p-3.5">
              <h4 className="font-semibold text-ice">Frontend Mimarisi</h4>
              <ul className="mt-2 list-disc list-inside space-y-1">
                <li><strong className="text-ice">React 19 & TypeScript:</strong> Tip güvenli bileşen hiyerarşisi.</li>
                <li><strong className="text-ice">Three.js & React Three Fiber:</strong> Kalıcı tekil Canvas, 3D Dünya ve astronot modeli.</li>
                <li><strong className="text-ice">Zustand 5:</strong> Merkezi tek kaynak durum yönetimi (`CosmicStore`).</li>
                <li><strong className="text-ice">Tailwind CSS v4:</strong> Koyu uzay temalı CSS token sistemi.</li>
                <li><strong className="text-ice">URL History Senkronizasyonu:</strong> 7 sayfa için `pushState` / `popstate` entegrasyonu.</li>
              </ul>
            </div>

            <div className="rounded-lg border border-electric/15 bg-[#070b1c]/70 p-3.5">
              <h4 className="font-semibold text-ice">Backend Mimarisi</h4>
              <ul className="mt-2 list-disc list-inside space-y-1">
                <li><strong className="text-ice">FastAPI & Python 3.12:</strong> Yüksek performanslı asenkron API.</li>
                <li><strong className="text-ice">SQLite (clean.sqlite, emissions.sqlite):</strong> Hızlı, yerel doğrulanmış veri saklama.</li>
                <li><strong className="text-ice">SSE Streaming & Tool Execution:</strong> LLM araç çağrısı ve kanıt atıfları.</li>
                <li><strong className="text-ice">Google Gemini LLM:</strong> `gemini-3.8-flash` & `gemini-3.5-flash-lite` geri çekilme mimarisi.</li>
              </ul>
            </div>
          </div>
        )}

        {/* 5. Ekip ve Görev */}
        {activeTab === 'team' && (
          <div className="space-y-4 text-xs leading-relaxed text-metal">
            <div className="rounded-lg border border-electric/15 bg-[#070b1c]/70 p-4">
              <h4 className="font-semibold text-sm text-cyan">NASA Space Apps Challenge Projesi</h4>
              <p className="mt-2 text-ice/90">
                Bu platform, NASA Space Apps Challenge kapsamında Dünya bilimi, açık veri ve yapay zekâ odaklı geliştirilmiştir.
              </p>
              <div className="mt-4 border-t border-electric/15 pt-3">
                <span className="block font-mono text-[10px] text-cyan uppercase">Geliştirici & Araştırma Ekibi</span>
                <p className="mt-1 text-ice font-medium">KOZMİK KOMUTA Ekibi</p>
                <p className="mt-0.5 text-metal">Veri Bilimi, Uzay Sistemleri ve Yapay Zekâ Mühendisliği</p>
              </div>
            </div>
          </div>
        )}
      </div>
    </PagePanel>
  )
}
