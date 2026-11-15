# Görev metinleri — ASTRA Dünya Dedektifi

Faz 0–5 tamamlandı. Faz 6 cila ve demo uygulandı ve doğrulandı; NDVI indirmesi dış kaynak hataları nedeniyle hâlâ eksik.
Çalışma dalı `faz-5`; master’a birleştirilmedi. Güncel teslim ve kontrol listesi: `docs/FAZ6_DEMO.md`.

Her fazı ayrı oturumda çalıştır: ilgili bloğu kopyala,
kodlama aracına yapıştır. Claude Code `CLAUDE.md` dosyasını, Codex `AGENTS.md`
dosyasını okur; ikisi aynı içeriktedir. Codex kullanıyorsan bloktaki
"CLAUDE.md" sözcüğünü "AGENTS.md" yap.

---

## Faz 3 — Veri temeli (yalnızca backend)

```
CLAUDE.md dosyasını oku. Yalnızca Faz 3'ü yap: NASA veri temeli. Arayüze
dokunma. Mevcut backend yapısını önce incele ve ona uy.

Önce dokümantasyonu doğrula, ezberden yazma:
- NASA POWER aylık API: https://power.larc.nasa.gov/docs/services/api/temporal/monthly/
- ORNL DAAC MODIS REST API: https://modis.ornl.gov/rst/ui/
  (MOD13Q1 için ürün sürümünü, bant adlarını, ölçek çarpanlarını, kalite
  bantlarının anlamını ve istek başına tarih sınırını buradan öğren.)

1. Çalışma alanları: `backend/app/data/sites.json` içinde 3–5 sabit alan
   tanımla (kimlik, ad, enlem, boylam, kısa açıklama). Türkiye'den farklı
   iklim tiplerini temsil eden adaylar öner (örn. iç bölge tarım alanı,
   Akdeniz kıyısı, Karadeniz kıyısı, güneydoğu) ve indirmeden ÖNCE listeyi
   bana onaylat.
2. İlk bağlantı testi: tek alan, tek yıl için POWER'dan T2M ve PRECTOTCORR,
   MODIS'ten MOD13Q1 NDVI iste. Yanıtın gerçek yapısını bana özetle:
   anahtarlar, birimler, eksik değer işareti, yıllık özet anahtarı var mı,
   MODIS bant adları ve ölçek çarpanı. Belgedeki varsayımlardan farklı bir
   şey varsa dur ve söyle.
3. İki ayrı kaynak adaptörü yaz (POWER ve MODIS), ortak bir arayüzün arkasında.
   Her biri: zaman aşımı, sınırlı tekrar deneme, eşzamanlılık sınırı, disk
   önbelleği. Hata yanıtı asla veri olarak kaydedilmez.
4. Ham yanıtları değiştirmeden `backend/data/raw/` altına kaydet; yanında
   istek adresi ve indirme zamanı dursun. Bu klasör git'e girmesin.
5. Temizleme ve tek bir aylık tablo (SQLite ya da parquet; hangisi mevcut
   yapıya uygunsa): alan, yıl, ay, değişken, değer, birim, kaynak, kalite.
   - POWER: yıllık özet anahtarını aylık gözlemlere karıştırma. Eksik değer
     işaretini boş değere çevir, sıfıra değil. Yağışın biriminin aylık
     ortalama mı (mm/gün) aylık toplam mı olduğunu doğrula ve kaydet.
   - MODIS: kalite bantlarıyla filtrele (hangi değerleri kabul ettiğini
     konfigürasyonda tut). Alan çevresinde küçük bir pencerenin geçerli
     piksellerinin ortalamasını al; geçerli piksel oranını kaydet. 16 günlük
     kompozitleri aylığa indir ve yöntemi belgeleyerek uygula. EVI aynı
     istekten geliyorsa onu da sakla.
6. Tüm alanlar için 2001–2025 verisini indir. İndirme tekrar çalıştırılabilir
   bir komut olsun (`python -m app.data.fetch` gibi); önbellekte olanı
   yeniden istemesin.
7. Kalite raporu üret (JSON + okunabilir özet): alan ve değişken başına
   beklenen ve gelen ay sayısı, eksikler, tekrarlar, birim, MODIS'te düşük
   kaliteli dönemler. Ortak dönemin gerçekte hangi aralık olduğunu yaz.
8. Uç noktalar: `GET /api/sites`, `GET /api/data-coverage`,
   `GET /api/series?site=&variable=` (aylık seri, birim ve kaynak bilgisiyle).
9. Testler: eksik değer, yıllık özet anahtarı, tekrar eden kayıt, hatalı API
   yanıtı, MODIS kalite filtresi. Testler ağa çıkmasın, örnek yanıt
   dosyalarıyla çalışsın.

Önce kısa plan göster, onayımdan sonra yaz. Bitince kalite raporunun özetini
ve dikkat etmem gereken veri sorunlarını söyle.
```

Kontrol: kalite raporunda her alan için üç değişken (sıcaklık, yağış, NDVI)
ve gerçek ortak dönem görünüyor. Raporu buraya getir, Faz 4'ten önce
birlikte bakalım.

---

## Faz 4 — Analiz ve arayüz

```
CLAUDE.md dosyasını oku. Yalnızca Faz 4'ü yap: analiz katmanı ve arayüz.
Faz 3'ün veri tablosunu ve kalite raporunu önce incele.

Analiz (backend, saf Python fonksiyonları, testli):
1. Mevsimsel sapma: her ayın değeri eksi aynı takvim ayının referans dönem
   ortalaması. Referans dönem konfigürasyonda; ortak dönemin içinden seç ve
   bana onaylat. Her sonuçla referans dönem ve örnek sayısı dursun.
2. Uzun dönem eğilimi: sapmalar üzerinde sade ve savunulabilir bir yöntem
   (örn. yıllık ortalama sapmalarda doğrusal eğilim ve güven aralığı, ya da
   Theil–Sen + Mann–Kendall). Seçimini gerekçesiyle söyle. Çıktı: eğilim,
   açık birim (örn. °C/10 yıl), güven aralığı, dönem, gözlem sayısı.
   Veri yeterlilik eşiği konfigürasyonda; yetersizse sonuç üretme.
3. Değişimin parmak izi (alan başına): sıcaklık eğilimi, yağış eğilimi, NDVI
   eğilimi, yüksek sıcaklıklı ayların oranı, düşük yağışlı ayların oranı,
   ikisinin birlikte görülme oranı, düşük NDVI'li ayların oranı. Eşikler
   önceden tanımlı ve konfigürasyonda. Bunları kuraklık ya da afet teşhisi
   olarak adlandırma.
4. Karşılaştırma: iki alan aynı dönem, referans ve yöntemle; özellik bazında
   farklar, eğilimlerin yönü ve büyüklüğü, belirsizliklerin örtüşüp
   örtüşmediği. Tek bir "yüzde benzerlik" puanı üretme.
5. Uç noktalar: `POST /api/analyses` (tek alan), `POST /api/comparisons`.
   Her bulgunun bir kimliği olsun; Faz 5'te ASTRA bunlara atıf yapacak.
6. Testler: bilinen eğilimli yapay seri, sabit seri, yalnızca mevsimsel seri,
   eksikli seri, alanın kendisiyle karşılaştırılması.

Arayüz:
7. 3D Dünya üzerinde çalışma alanlarını seçilebilir işaretlerle göster.
   Seçilince kamera o alana sinematik geçişle gitsin (GSAP); geçiş sırasında
   yeni seçim gelirse düzgünce yön değiştirsin. İşaret bir noktadır; kaynak
   hücresi sınırı çizme.
8. Analiz paneli (cam, hologram diline uygun): değişken seçimi, sapma zaman
   serisi grafiği, eğilim çizgisi ve güven aralığı, parmak izi özeti.
   Grafik kitaplığı olarak hafif bir seçenek kullan; koyu temaya uydur.
9. Karşılaştırma görünümü: iki alan yan yana, aynı eksenlerle.
10. Her grafikte birim, dönem, kaynak ve "yeniden analiz/model tabanlı veri"
    notu görünsün. POWER ile MODIS'in çözünürlük farkını anlatan kısa, görünür
    bir not ekle.
11. Durumlar: yükleniyor, veri yetersiz, bağlantı hatası. Kullanıcı seçimi
    değiştirirse geç dönen eski sonuç yenisinin üzerine yazmasın.
12. Seçili alan, değişken ve aktif analiz store'da dursun ve her ASTRA
    mesajıyla bağlam olarak gitsin. ASTRA'nın analiz araçları Faz 5'in işi.
13. Klavye erişilebilirliği ve prefers-reduced-motion.

Önce kısa plan göster, onayımdan sonra yaz. Bitince build al, testleri
çalıştır ve neye bakmam gerektiğini söyle.
```

Kontrol: bir alan seç → kamera gider, gerçek veriden sapma grafiği ve
belirsizlikli eğilim görünür. İkinci alanı seç → yan yana karşılaştırma.

---

## Faz 5 — ASTRA dedektif (tamamlandı)

```
CLAUDE.md ve AGENTS.md dosyalarını oku. Mevcut mimariyi koru.
1. Gemini get_site_analysis, compare_sites ve find_cases araçlarıyla gerçek analizleri çağırsın.
2. Bulgular Python tarafından hesaplanıp kimlik, kaynak, birim ve dönemle sunulsun.
3. ASTRA yalnızca bu yanıtta hesaplanan bulgulara kimlikleriyle atıf yapsın.
4. suggest_analysis öneri kartını oluştursun; kart ancak kullanıcı tıklayınca
   alanı, karşılaştırmayı ve değişkeni seçip analiz panelini açsın.
5. Veri yetersizliğini ve model/bağlantı/kota hatalarını açık göster.
6. İlk turdaki uygun hatalarda yedek model kullan; aynı metni iki kez üretme.
7. Testler ve build geçsin; gerçek veriyle öneri → analiz akışını doğrula.
```

Not: Araçlar ve kartlar tamamlandı. Model metninin sayı tutarlılığı Faz 6'da ayrıca denetlenir.

## Faz 6 — Cila ve demo

```
Yalnızca Faz 6'yı yap. Çalışan yapıyı bozma, yeniden yazma; faz-5 dalında kal.
1. Onaylı dış hata sınırını commit et. index.html farkını göster ve onayla commit et.
2. MODIS indirme eksiklerinin nedenini bul, önbelleği koruyarak tamamlamayı dene;
   kalite raporunu güncelle. Eksikleri uydurma veya eşikleri gevşetme.
3. Alan listesi ve kalite raporunu aynı beş alanla tutarlı hale getir.
4. CLAUDE.md, AGENTS.md ve bu dosyadaki faz durumunu güncelle.
5. Sayı denetimini önce onaylat: tamamlanmış yanıttaki sayıları o yanıtın bulgu
   özetleriyle karşılaştır; eşleşmeyenleri görünür işaretle, otomatik düzeltme yapma.
6. find_cases çıktısından gerçek bir vaka seç. Üç dakikalık soru → kart → ekran
   akışını yaz; istatistiksel belirsizliği ve NDVI yetersizliğini açıkça belirt.
7. Beklerken geçen süre ve dürüst durum mesajı göster. Kota ve model seçeneklerini sun.
8. İlk yüklemeyi, dokuları ve JS paketini ölç; en etkili iki üç iyileştirmeyi öner.
9. Telefon, tablet ve yatay ekranlarda sohbet, analiz ve öneri kartını dene;
   taşma, örtüşme ve erişilemeyen düğmeleri düzelt.
10. Arayüzü tek dile indirmeyi onaylat ve uygula.
11. Demo kontrol listesine Ctrl+Shift+R ile eski modülleri temizleme adımını ekle.
12. Son build, frontend/backend testleri ve gerçek tarayıcı doğrulamasını raporla.
```

Onaylar: dış hata sınırı, index.html çeviri koruması, sade sayı denetimi ve
Türkçeleştirme kullanıcı tarafından onaylandı. Model ayarları ve analiz eşikleri
bu cila çalışmasında değiştirilmez. Mevcut NDVI hedefi 2019–2025 (84 ay),
POWER 2001–2025 (300 ay); NDVI grafiği gözlemleri gösterir, uzun dönem eğilimi üretmez.

---

# Yeni plan (15 Kasım 2026) — `docs/PROJECT_SCOPE.md`

Yukarıdaki Faz 3–6 eski plana aittir ve tamamlandı. Aşağıdaki numaralar yeni
plana aittir. Yeni Faz 1–4 tamamlandı; kayıtları `docs/` altındadır
(`EMISSIONS_IMPLEMENTATION.md`, `PHASE2_NASA_ANALYSIS.md`,
`PHASE3_COUNTRY_COMPARISON.md`, `PHASE4_REDUCTION_SCENARIO.md`).

## Yeni Faz 5 — Climate Future Lab (NEX-GDDP-CMIP6) (uygulandı)

Durum (15 Kasım 2026): aşağıdaki daraltılmış kapsam uygulandı ve gerçek veriyle
doğrulandı; kayıt `docs/PHASE5_FUTURE_LAB.md`. Senaryo yılları 2030–2100 arası
sekiz tek yıldır.

Amaç: dört ülke (TUR, CHN, EGY, USA) için NASA NEX-GDDP-CMIP6 v2.0 sıcaklık
(`tas`) projeksiyonlarını ayrı bir "Gelecek Laboratuvarı" görünümünde göstermek.
Bu bir iklim modeli projeksiyonudur; gözlem, tahmin veya karbon envanteri
değildir. CO₂ paneli ve NASA alan analizleriyle karıştırılmaz.

Önceki kabul kaydı: `docs/CLIMATE_IMPLEMENTATION.md`. Mevcut durum: 20/20 katalog
kontrolü ve 80 küçük gerçek NetCDF kesiti (5 model × 4 deney × 4 ülke) doğrulandı.
Ülke ortalaması, MERRA-2 geçmişi ve ülke maskesi **doğrulanmadı** (Earthdata
oturumu gerekiyor).

Hackathon kapsamı (süre kısıtı nedeniyle daraltılmış öneri; onay bekliyor):

- Ülke ortalaması üretilmez. Her ülke için tek, önceden sabitlenmiş **örnek
  kutu** kullanılır ve arayüzde "ülke içi örnek alan; ülke ortalaması değildir"
  diye etiketlenir. Kutu koordinatları konfigürasyonda durur.
- Değişken yalnızca `tas`. Kelvin → °C dönüşümü Python'da yapılır.
- Deneyler: `historical` + üç SSP. Beş model; model yayılımı (en düşük–en yüksek)
  ve model ortancası gösterilir. Tek model sonucu "gelecek" diye sunulmaz.
- Gösterge: referans döneme (1995–2014, aynı modelin `historical` çalışması)
  göre yıllık ortalama sıcaklık farkı. Model farklı takvim kullanıyorsa kendi
  takvimiyle ortalanır.
- MERRA-2 geçmişi ve GPWv4 maskesi bu kapsamın dışındadır; Earthdata erişimi
  olmadan eklenmez.

Adımlar:

1. Veri: seçilen yıllar için eksik kesitleri indir (ham dosya, adres, zaman,
   SHA256 saklanır); `backend/data/climate/climate.sqlite` içine model × deney ×
   yıl × ülke tablosu yaz. Eksik yıl doldurulmaz.
2. Hesap: referans dönem ortalaması, yıllık fark, model ortancası ve yayılımı.
   En az üç model yoksa o yıl/deney için sonuç üretilmez.
3. API: `GET /api/future/countries`, `POST /api/future/projections`. Yanıtta
   kaynak izi, birim, referans dönem, model listesi ve sınırlamalar bulunur.
4. Arayüz: ayrı görünüm; ülke ve senaryo seçimi, yayılım bandı + ortanca çizgisi,
   "model projeksiyonu" etiketi ve kutu açıklaması. Tek kalıcı 3D Dünya korunur.
5. ASTRA: `get_projection` aracı ve bulgu atıfları; kaynak türü NASA NEX.
   İstem: projeksiyon kesinlik bildirmez; CO₂ panelindeki ülke emisyonlarıyla
   nedensel bağ kurulmaz; kutu ülke ortalaması diye sunulmaz.
6. Testler (sentetik veriyle), gerçek veri denetimi, tarayıcı doğrulaması ve
   `docs/PHASE5_FUTURE_LAB.md`.

Bitti ölçütü: dört ülkede en az bir SSP için gerçek dosyalardan üretilmiş
ortanca ve yayılım arayüzde görünür; ASTRA bunları atıfla açıklar; hiçbir yerde
ülke ortalaması veya kesin tahmin iddiası yoktur.
