# Teslim hazırlığı — regresyon ve uçtan uca doğrulama

15 Kasım 2026 · Dal `faz-5` (`66a5d48`); master aynı commit'te.
Kapsam: yeni kod yok. Test, tarayıcı doğrulaması ve belge güncellemesi yapıldı.
Güncel plan `PROJECT_SCOPE.md`; demo akışı ve kontrol listesi `FAZ6_DEMO.md`.

## Regresyon

Çalışma ağacı, başka bir ajanın commit edilmemiş sayfa paneli çalışmasını da
içeriyordu (aşağıda); sonuçlar o hâliyle alınmıştır.

| Denetim | Sonuç |
|---|---|
| Backend `pytest` (`.test-venv`) | 200 geçti; 1 Starlette/httpx kullanım dışı uyarısı |
| Frontend `vitest` | 71 geçti (8 dosya) |
| `oxlint` | Temiz (çıkış kodu 0) |
| `tsc -b && vite build` | Başarılı; JS 1.596,88 kB (gzip 453,29 kB), CSS 40,46 kB |

## Tarayıcı doğrulaması

Yerel çift: backend 8001, Vite 5174, 1024×768, gerçek veri. Hiçbir sayfada konsol
hatası görülmedi.

- **Ana sayfa:** açılış paneli, beş alan, ASTRA paneli.
- **Alan verileri:** Antalya (A) – Trabzon (B) karşılaştırması. Sıcaklık +0,61 ve
  +0,68 °C/10 yıl (ikisi de anlamlı artış). Yağış −0,31 ve +0,15 (mm/gün)/10 yıl
  (ikisi de anlamlı değil). NDVI: Antalya 19/84, Trabzon 76/84 geçerli ay; eğilim
  üretilmiyor, "veri yetersiz" görünüyor.
- **Ülke CO₂:** dört ülke, 2025 tablosu ve %10/%20/%30 azaltım tablosu.
- **Gelecek Lab:** dört örnek kutu grafiği; 2050 SSP2-4.5 tablosu `PHASE5_FUTURE_LAB.md`
  ile aynı (Türkiye +2,17; Çin +1,93; Mısır +1,69; ABD +2,45 °C).
- **Bulgular** ve **Görev hakkında:** açılıyor; 35 bulgu, 5 anlamlı eğilim.
- **ASTRA (tek gerçek Gemini çağrısı):** `FAZ6_DEMO.md` içindeki yeni demo sorusu.
  Yanıt iki karşılaştırma bulgusuna atıf yaptı, sayılar kanıt özetleriyle eşleşti,
  sarı sayı uyarısı çıkmadı, tek öneri kartı geldi. Kart tıklanınca Alan verileri
  sayfası Antalya/Trabzon ve Sıcaklık seçili açıldı. Tam yanıt 30 saniyeden kısa
  sürede geldi (süre ayrıca ölçülmedi).

Denenmeyenler: telefon/tablet boyutları, "Dünya'yı keşfet" sayfası, CO₂ ve Gelecek
Lab'daki "ASTRA ile yorumla" düğmeleri (kota korumak için; Faz 5'te doğrulanmıştı),
üretim build'inin preview üzerinden gezilmesi.

## Bulunan sorun ve yapılan düzeltme

**Demo vakası bayatlamıştı.** `FAZ6_DEMO.md` Theil–Sen/Mann–Kendall dönemindeki
Antalya–Trabzon yağış vakasını anlatıyordu ("Trabzon anlamlı artış, aralıklar
ayrışıyor"). Güncel OLS/HAC/Bonferroni yönteminde iki yağış eğilimi de anlamlı
değil, aralıklar örtüşüyor ve vaka `find_cases` çıktısında yok. Demo vakası,
soru metni, kontrol listesi ve `demo-evidence.json` güncel çıktıdan yenilendi
(`case:antalya-aksu:trabzon-ic:high_temperature` + sıcaklık eğilimi karşılaştırması).
Kod, eşik veya yapılandırma değiştirilmedi.

## Açık konular (kullanıcı kararı)

1. **8000 portundaki eski backend.** Hâlâ eski kodu sunuyor: `/api/future/countries`
   404. Demo öncesi o pencere kapatılıp `baslat.bat` yeniden çalıştırılmalı.
2. **Commit edilmemiş çalışma (başka ajan).** `frontend/src/{about,findings,hooks}/`,
   `ui/home`, `ui/explore`, `ui/PagePanel.tsx` izlenmiyor; `backend/app/analysis/router.py`,
   `EmissionsPanel.tsx`, `AnalysisPanel.tsx`, `VegetationChart.tsx` değişmiş. Commit'li
   dosyalar bunları içe aktardığı için temiz bir klon bu dosyalar olmadan derlenmez.
   Bu oturumda dokunulmadı ve commit edilmedi.
3. **O sayfalardaki ifadeler proje kurallarıyla çelişiyor** (düzeltilmedi, sahibi
   başka ajan):
   - Ana sayfa: "5 BÖLGE · Türkiye İstasyonları". Veri istasyon ölçümü değil;
     POWER yeniden analiz hücresi ve MODIS pikselidir.
   - Görev hakkında: "halüsinasyonsuz bilimsel asistan". Sayı denetimi anlamsal
     doğruluk garantisi değildir; bu iddia verilemez.
   - Bulgular: rozet "İstatistiki Anlamlı (p < 0.05)", filtre "(p < 0.05/15)".
     Analiz Bonferroni düzeltmeli p kullanıyor; iki etiket birbiriyle tutarsız.
4. **Bu oturumun belge değişiklikleri commit edilmedi:** `CLAUDE.md`, `AGENTS.md`,
   `GOREVLER.md`, `docs/PROJECT_SCOPE.md`, `docs/FAZ6_DEMO.md`,
   `docs/demo-evidence.json`, `docs/TESLIM_HAZIRLIGI.md`.
5. `docs/performance-measurements.json` ve `docs/browser-check.json` 14 Kasım
   ölçümleridir; yeni sayfalar eklendikten sonra yeniden ölçülmedi (JS paketi
   1.527 kB → 1.597 kB).
