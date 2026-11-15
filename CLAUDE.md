# KOZMİK KOMUTA — ASTRA DÜNYA DEDEKTİFİ

NASA hackathonu için web platformu. Challenge: "Dünya Sistemlerindeki Değişim
Eğilimlerini Araştıran Bir Dedektif Ol!"

Kullanıcı 3D Dünya üzerinde bir çalışma alanı seçer; sıcaklık, yağış ve bitki
örtüsünün zaman içindeki değişimini inceler, başka alanlarla karşılaştırır ve
ASTRA'dan kanıta bağlı açıklama ve araştırma önerileri alır.

Sunum cümlesi: "ASTRA Dünya Dedektifi, NASA verilerindeki çevresel değişimleri
karşılaştırır; benzer ve ayrışan örüntüleri bulur, bulguları kanıtlarıyla
açıklar ve kullanıcının araştırmasını ilerletecek analizler önerir."

**Güncel plan ve durum `docs/PROJECT_SCOPE.md` dosyasındadır (15 Kasım 2026);
aşağıdaki faz tablosu eski plandır.** Yeni planın Faz 1–5'i uygulandı (ülke CO₂
modülü, NASA analiz revizyonu, ülke grafikleri + ASTRA aracı, azaltım senaryosu,
Gelecek Laboratuvarı). Faz 5 kaydı ve sınırları `docs/PHASE5_FUTURE_LAB.md`
içindedir; Faz 5 `faz-5` dalında commit edildi (başka bir ajanın sayfa paneli
çalışması ayrı ve commit dışında). Gelecek Laboratuvarı
değerleri ülke içi örnek kutuya ait model projeksiyonudur; ülke ortalaması veya
tahmin diye sunma.

Teslim hazırlığı (15 Kasım 2026): tam regresyon ve tarayıcıda uçtan uca doğrulama
yapıldı; kayıt `docs/TESLIM_HAZIRLIGI.md`. Ardından `GOREVLER.md` sonundaki
"Arayüz planı" (A0–A7) başladı; dal `arayuz`. A0–A4 commit edildi (A3 ülke
kartı, A4 seçime göre 3 ASTRA önerisi); sıradaki iş A5. Güncel durum ve sıradaki iş `GOREVLER.md` başındadır. Demo vakası güncel OLS/HAC yöntemine göre yenilendi
(Antalya–Trabzon sıcaklık; eski yağış vakası artık `find_cases` çıktısında yok).

Eski plan durumu: Faz 0–5 tamamlandı. Faz 6 cila ve demo uygulandı ve doğrulandı.
2019–2025 MODIS/NDVI indirmesi tamamlandı (beş alanda 161/161 kompozit, 0 başarısız
istek); kalan boşluklar kalite filtresindendir, Antalya NDVI'sı 84 ayın 19'unda
geçerlidir (`docs/FAZ6_DEMO.md`, "NDVI durumu"). 2001–2018 NDVI geçmişi indirilmedi.
Çalışma dalı `faz-5`; master ile `faz-5` aynı commit'tedir (`66a5d48`, 15 Kasım 2026).
Beş çalışma alanı var.
Sade metin sayı denetimi ve Türkçeleştirme kullanıcı onayıyla uygulandı.
Sayı eşleşmesini anlamsal doğruluk garantisi veya eksik NDVI’yı tamamlanmış veri
gibi sunma. Teslim, demo ve sınırlamalar: `docs/FAZ6_DEMO.md`. Çalışan yapıyı bozma, yeniden yazma.

## Kapsam (ilk sürüm)

- Yalnızca Dünya. Başka gezegen eklenmez.
- 3–6 sabit çalışma alanı (konfigürasyonda tanımlı). Serbest konum seçimi yok.
- Hedef ortak dönem: 2001–2025, aylık.
- Üç ana özellik:
  1. **Değişimin parmak izi**: her alanın değişimini özetleyen sayısal özellikler.
  2. **Karşılaştırmalı vaka bulma**: benzer ve ayrışan alan çiftleri.
  3. **Kanıta bağlı ASTRA önerileri**: tıklanınca çalışan analiz önerileri.
- Sonraki genişleme (şimdi yapılmaz): arazi örtüsü, yüzey sıcaklığı, toprak nemi.

## Veri kaynakları

| Kaynak | Ürün | Değişkenler | Not |
|---|---|---|---|
| NASA POWER | Aylık nokta API'si | T2M (2 m sıcaklık), PRECTOTCORR (yağış) | Yeniden analiz/model tabanlı; istasyon ölçümü değil |
| MODIS Terra | MOD13Q1 Collection 6.1, ORNL DAAC REST API | NDVI, kalite bantları (zorunlu), EVI (alınabiliyorsa) | 250 m, 16 günlük kompozit |

Kurallar:

- Her veri ürünü ayrı bir kaynak bağlantısıdır (ayrı adaptör, ayrı önbellek).
  Bir kaynağın hatası diğerini durdurmaz.
- Parametre adları, birimler, ölçek çarpanları, eksik değer işaretleri ve
  istek sınırları resmî dokümantasyondan ve ilk gerçek yanıttan doğrulanır.
  Ezberden yazılmaz. Desteklenmeyen parametre sessizce değiştirilmez.
- Ham yanıt değiştirilmeden saklanır; indirme zamanı ve istek adresi kaydedilir.
- Eksik değer sıfırla doldurulmaz, aradeğerleme yapılmaz.
- MODIS: kalite bantlarıyla filtreleme zorunlu; filtreden kalan piksel oranı
  kaydedilir.
- **Çözünürlük farkı açıkça ele alınır.** POWER kaba bir ızgara hücresini,
  MODIS 250 m pikselleri temsil eder; 16 günlük NDVI aylığa indirgenir.
  Bu farklar arayüzde ve ASTRA açıklamalarında belirtilir. Haritada
  yakınlaştırmak veri çözünürlüğünü artırmaz.
- Çalışma alanı adı bir etikettir; idari sınır ortalaması gibi sunulmaz.

## Analiz ilkeleri

- Hesabı Python yapar (pandas, NumPy, SciPy/statsmodels). LLM sayı üretmez.
- Her sayısal bulgunun birimi, dönemi, gözlem sayısı ve kaynağı vardır.
- Eğilim belirsizliğiyle birlikte verilir. Anlamlı bulunmayan sonuç "değişim
  yok" diye sunulmaz. Korelasyon nedensellik olarak sunulmaz.
- Eşikler ve olay tanımları önceden belirlenir, konfigürasyonda durur; ilginç
  vaka çıkarmak için sonradan değiştirilmez.
- Veri yetersizse sonuç üretilmez, bu söylenir. Demo için sonuç uydurulmaz.
- Benzerlik puanı olasılık ya da "yüzde benzerlik" gibi sunulmaz.
- Sade tut: bu bir hackathon. Sürümleme sistemi, iş kuyruğu, çok tablolu şema
  kurma. SQLite ya da dosya tabanlı tek temiz tablo ve ham JSON önbelleği yeter.

## Değişmez mimari kararlar

1. **ASTRA ana ekranda yaşar.** Ayrı sohbet sayfası yok; hologram panel her
   sayfada erişilebilir.
2. **Tek ve kalıcı 3D Canvas** uygulama düzeyinde durur.
3. **Ortak store (Zustand).** Seçili çalışma alanı, dönem, değişken, aktif
   analiz ve sohbet tek yerde. 3D sahne, grafikler ve ASTRA aynı store'u okur.
4. **LLM kod üretmez, araç seçer.** Gemini yalnızca tanımlı araçları çağırır;
   girdiler backend'de doğrulanır. Serbest SQL, shell ya da Python yok.
5. **Hologram panel gerçek HTML'dir.**
6. **API anahtarları yalnızca backend'de** (`.env`, asla commit edilmez,
   okunmaz, yazdırılmaz).
7. Görsel Dünya dokuları analitik veri katmanlarından ayrıdır. İşlenmemiş
   alanlar için veri varmış gibi küresel renkli harita gösterilmez.

## Teknoloji

- Frontend: React, TypeScript, Vite, Tailwind, Three.js / R3F / Drei, GSAP,
  Zustand, Zod
- Backend: Python, FastAPI, pandas, NumPy, SciPy/statsmodels, Pydantic
- AI: Gemini API (function calling), model adı ortam değişkeninden

## Tasarım sistemi

- Deep Space Black `#030712`, Dark Navy `#0B1026`, Metallic Gray `#94A3B8`,
  Ice White `#F8FAFC`
- Vurgu: Electric Blue `#38BDF8`, Cyan `#22D3EE`; Cosmic Purple `#8B5CF6` az
- Aşırı neon ve kart yığını yok. Cam paneller, ince hologram kenarlıklar.
- Grafikler koyu temaya uygun, etiketleri okunaklı, birimleri görünür;
  anlam yalnızca renkle taşınmaz.

## Çalışma kuralları

- Yer tutucu özelliği tamamlanmış gibi gösterme.
- Bir oturumda yalnızca istenen fazı yap.
- Büyük işten önce kısa plan sun, onaydan sonra yaz.
- Faz sonunda build ve testler geçmeli; ne yaptığını ve nasıl test edileceğini
  özetle.

## Fazlar

| Faz | Hedef | Bitti ölçütü |
|---|---|---|
| 0–2 | İskelet, görsel çekirdek, ASTRA + Gemini | Tamamlandı |
| 3. Veri temeli | POWER ve MODIS bağlantıları, ham saklama, kalite kontrolü, temiz aylık tablo | Tamamlandı; 2019–2025 NDVI indirmesi tamam, boşluklar kalite kaynaklı |
| 4. Analiz ve arayüz | Sapma, eğilim, parmak izi, karşılaştırma; Dünya'da alan seçimi, kamera geçişi, grafik paneli | Tamamlandı; gerçek analiz ve karşılaştırma çalışıyor |
| 5. ASTRA dedektif | Gemini analiz araçları, kanıta bağlı açıklama, öneri kartları, vaka bulma | Tamamlandı; gerçek araçlar, bulgu atıfları ve öneri kartları çalışıyor. Metin sayı denetimi Faz 6’da |
| 6. Cila ve demo | Performans, mobil, gerçek demo vakası | Cila, gerçek vaka ve tarayıcı doğrulaması tamamlandı; 2019–2025 NDVI indirmesi kapandı |

Görev metinleri `GOREVLER.md` dosyasında.
