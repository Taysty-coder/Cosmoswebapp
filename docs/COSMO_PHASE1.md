# COSMO · Marka, navigasyon ve NDVI

15 Kasım 2026. Çalışma yerel proje üzerinde yapıldı.

React/Vite uygulamasının tek Three.js Canvas'ı ve Zustand store'u kullanılmaya devam ediyor. Gezinme tarayıcı geçmişini aynı store ile eşliyor; eski URL'ler (/explore`, `/regions`, `/data`, `/co2`, `/emissions`, `/findings`, `/discoveries`, `/astra`, `/about`, `/future`) çalışıyor. AURA mevcut sohbet panelini açıyor. Tam ekran görünümünün dahili anahtarı FastAPI'ye iletilmiyor; mevcut istek sözleşmesine uygun sayfa bağlamı gönderiliyor. FastAPI uç noktaları, Gemini araçları ve veri sağlayıcı adaptörleri değişmedi.

Dünya Atlası'nın sol şeridinde konum, bölge açıklaması ve NASA POWER eğilimlerinin kısa özeti var. Aynı alan Bölgesel Analizler'e taşınıyor; uygulama düzeyindeki mevcut yükleyici aynı sonucu yeniden kullanıyor. Bölgesel grafikler, karşılaştırma, OWID ülke kartları, projeksiyon ve bilimsel bulgular erişilebilir. Gök Olayları menüde “Yakında” olarak yer alıyor. Misyonumuz sayfasında yalnızca ana başlık değişti.

## NDVI yöntemi ve gerçek veri kapsamı

Uzun dönem eğilimi 2001–2020 referansında her takvim ayı için en az 15 yıl gerektirir. Ardışık tam yıllar ve minimum yıl sayısı, OLS, Newey–West HAC ve Bonferroni kuralları korunuyor. Tarihsel seri ileride temiz tabloya eklenirse aynı hesap tarafından kullanılabilir. Bugünkü temiz tabloda tarihi referans için yeterli NDVI yok. Kısa dönem sonuçları uzun dönem parmak izine, bilimsel bulgulara veya AURA'nın kanıt kimliklerine eklenmez.

2019–2025 özeti yalnızca MODIS kalite filtresinden geçmiş ölçümleri kullanır. Aylık fark bir önceki yılın aynı ayına göredir. Yıllık ortalamalar 12 geçerli ay gerektirir; bir önceki yılla fark en az 10 ortak takvim ayı varsa hesaplanır. Mevsim ve dönem ortalamalarında takvim ayları eşit ağırlıktadır ve her bileşen için en az beş gözlem gerekir. Boşluklar çizgide kesinti olarak kalır.

Kısa dönem eğimi doğrusal zaman ile takvim ayı göstergelerinin birlikte regresyonundan gelir. En az 60 geçerli ay ve her takvim ayında en az beş gözlem gerekir. Bu eşikler kısa dönem özetine aittir. Eğim betimleyicidir; p değeri, anlamlılık iddiası veya dönem dışına tahmin üretilmez. Mevsimsellik ve boşlukların neden ayrı ele alındığına ilişkin arka plan: [USGS — aylık serilerde eğilim analizi](https://pubs.usgs.gov/publication/70011649).

| Çalışma alanı | Geçerli ay | Kısa dönem betimleyici eğimi |
| --- | ---: | --- |
| Ankara (Gölbaşı güneyi) | 82/84 | −0,00116 NDVI/yıl |
| Denizli (Sarayköy ovası) | 84/84 | −0,00150 NDVI/yıl |
| Antalya (Aksu ovası) | 19/84 | Kapsama koşulları sağlanmadı |
| Trabzon (iç kesim) | 76/84 | Takvim ayı bazında kapsama koşulu sağlanmadı |
| Şanlıurfa (Harran Ovası) | 79/84 | Takvim ayı bazında kapsama koşulu sağlanmadı |

## Değişen dosyalar

- Marka ve gezinme: `frontend/index.html`, `frontend/src/App.tsx`, `ui/Navbar.tsx`, `ui/viewLabels.ts`, `ui/home/HomeMissionControl.tsx`, `hooks/useUrlSync.ts`, `store/useCosmicStore.ts`, `styles/tokens.css`.
- Atlas ve analiz arayüzü: `ui/site/AtlasSummary.tsx`, `SiteRail.tsx`, `SiteSheet.tsx`, `SiteCard.tsx`, `site.test.tsx`, `ui/analysis/VegetationChart.tsx`, `ui/analysis/parts.tsx`, `analysis/types.ts`, `ui/country/CountryRail.tsx`; Misyonumuz başlığı: `about/AboutPanel.tsx`. Kısa frontend yolları `frontend/src` altındadır.
- AURA: `frontend/src/ui/{astra.ts,HoloChat.tsx,ChatInput.tsx,ChatMessages.tsx,ChatProgress.tsx,SuggestionChips.tsx,SuggestionChips.test.tsx}`, `frontend/src/api/{chat.ts,types.ts,chat.test.ts}`, `backend/app/chat/{prompt.py,router.py}`.
- NDVI: `backend/app/analysis/{config.json,service.py,vegetation.py}`, `backend/tests/test_analysis.py`.

## Doğrulama

- Frontend üretim derlemesi ve 166 frontend testi geçti. Vite, sıkıştırma öncesi 500 kB üzeri JavaScript paketi uyarısı veriyor.
- FastAPI ve Gemini regresyonları dahil 202 backend testi geçti. FastAPI test istemcisinin httpx kullanımı için bir bağımlılık uyarısı var.
- Chrome: 320×568, 390×844, 844×390 ve 1440×900. Menüde klavye ile açma ve Escape, eski adres, tarayıcı geri/ileri, haritada sürükleme/yakınlaştırma, seçili bölgenin geçişi, tek analiz isteği, NDVI grafiği, ülke kartı ve sohbet doğrulandı. WebGL Canvas sayfa geçişinde yeniden kurulmadı ve masaüstünde astronot modeli yüklendi.
- Canlı NASA POWER isteği sıcaklık ve yağış için 12'şer aylık veriyle beklenen birimleri döndürdü. Canlı Gemini isteği tam ekran AURA panelinden HTTP 200 ve akışlı metin yanıtı verdi. NDVI, projenin gerçek yerel MODIS tablosuyla doğrulandı.
