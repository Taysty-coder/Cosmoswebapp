# CO₂ Faz 1 — 15 Kasım 2026

Gerçek OWID CSV ve veri sözlüğü indirildi. Ayrı `data/emissions/raw` dizininde
değiştirilmeden, SHA256, URL, indirme zamanı ve Last-Modified ile saklanır.
`data/emissions/emissions.sqlite` NASA `clean.sqlite` tablosundan bağımsızdır.
Eksik değerler NULL kalır. 1104 ülke/yıl satırı saklandı (eksik ölçümlü tarihsel
satırlar dahil); bu sayı 1104 eksiksiz ölçüm anlamına gelmez. Dört ülkede iki
göstergenin 2001–2025 ortak kapsamı eksiksizdir. Kaynak Last-Modified: 10 Kasım 2026.

Backend klasöründe yeniden indirme: `.\.test-venv\Scripts\python.exe -m app.emissions.fetch`.
Kaynak: https://catalog.ourworldindata.org/emissions/owid_co2/owid_co2.csv
Sözlük: https://catalog.ourworldindata.org/emissions/owid_co2/owid_co2.codebook.csv

## API

- GET `/api/emissions/countries`
- POST `/api/emissions/comparisons`

İstek örneği:
```json
{"countries":["TUR","CHN","EGY","USA"],"start_year":2001,"end_year":2025,"metric":"co2"}
```

`metric`: `co2` (milyon ton) veya `co2_per_capita` (ton/kişi).
Yanıt kaynak izi, tanım, birim, yıllık değerler, yıllık mutlak/yüzde değişimler,
dönemsel yüzde değişim, eksik yıllar ve ortak yılları içerir. Python hesaplar;
eksik önceki yıl için yıllık fark, sıfır başlangıç için yüzde hesaplanmaz.
Dönem içinde eksik yıl varsa dönem değişimi yayımlanmaz. Bunlar betimleyici
değişimlerdir; istatistiksel anlamlılık veya sıcaklık etkisi değildir.

## Doğrulama ve açık işler

156 backend testi geçti; gerçek dosyalar yeni kapsam/birim denetiminden geçti;
gerçek serilerde iki göstergenin her biri için 25 ortak yıl doğrulandı.
Frontend build geçti; mevcut paket boyutu uyarısı sürüyor.

Ülke grafik ekranı, store seçimi ve ASTRA CO₂ araçları sonraki fazdadır.
Çalışan backend süreci yeni rotaları görmek için yeniden yüklenmelidir.
NASA NDVI indiricisi zaten çalışıyordu; kopya süreç başlatılmadı. ORNL 502
hataları sürüyor. İndirmenin bitmesi kalite filtresinden bütün ayların geçmesi
veya NDVI eğiliminin hesaplanabilir olması anlamına gelmez. Mevcut yedi yıllık
hedef 15 yıllık eğilim şartını sağlamıyor. NEX verilerine dokunulmadı.
