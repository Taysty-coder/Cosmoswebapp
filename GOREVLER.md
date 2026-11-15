# Görev metinleri — ASTRA Dünya Dedektifi

Eski planın Faz 0–6'sı ve yeni planın (dosyanın sonu) Faz 1–5'i tamamlandı.
2019–2025 NDVI indirmesi tamamlandı; kalan boşluklar kalite filtresindendir.
Çalışma dalı `arayuz` (`faz-5`'ten açıldı). Dosyanın sonundaki "Arayüz planı"
(A0–A7) uygulanıyor: A0 tamamlandı (15 Kasım 2026; `baslat.bat` eski süreçleri
kapatıyor, sayfa panelleri commit edildi). A1 tamamlandı (15 Kasım 2026; yerleşim
`frontend/src/ui/layout.ts`, Dünya merkezi `sceneView.centerX`; geniş ekranda alan
odağı diski boşluğa sığdıracak uzaklıkta kalır, boşluk yetmezse görüntü küçülür).
A5 notu: astronot şimdilik sağ altta, sabit 19rem boyda; T duruşu sürüyor.
A2 tamamlandı ve A1 ile birlikte commit edildi (`af54b63`): `frontend/src/ui/site/`
altında `SiteRail`, `SiteCard`, `SiteSheet` (Grafik · Ayrıntı); alt sayfa durumu
store'da `siteSheet`, açıkken Dünya yukarı çıkar (`sceneView.centerY`).
A3 tamamlandı (15 Kasım 2026; A4 ile birlikte commit edildi): `frontend/src/ui/country/` altında
`CountryView` (veriyi bir kez yükler), `CountryRail` (dört ülke, çoklu seçim;
`toggleCountry` CO₂ ve projeksiyon seçimlerini birlikte değiştirir), `CountryCard`
(CO₂ kutusu: toplam, yıllık fark, dönem %, kişi başı, küçük grafik; projeksiyon
kutusu: ortanca ve en düşük–en yüksek model, örnek alan notu; nedensellik notu) ve
`CountrySheet` (Grafik · Tablo · Azaltım · Projeksiyon). Kart iki CO₂ isteği atar
(`co2` ve `co2_per_capita`). Tam sayfa paneller kalktı: içerikleri
`emissions/EmissionsViews.tsx` ve `future/ProjectionView.tsx` içinde. Menüde tek
madde "Ülkeler". Projeksiyon sekmesi `future` görünümüdür (/future, ASTRA `future`
bağlamı); diğer sekmeler `emissions` (/co2). Dünya'daki ülke işaretleri
`/api/future/countries` örnek kutu merkezlerinden (`scene/SiteMarkers.tsx`,
`scene/markerLayer.ts`); alan işaretleri yalnızca `explore` ve `data` görünümünde.
Görev metninden sapma: seçiciler sekmeye göre değişir (CO₂ sekmelerinde gösterge,
başlangıç, bitiş, incelenen yıl; Projeksiyon sekmesinde senaryo ve yıl); beşi
alt sayfa genişliğine tek satırda sığmıyordu.
A4 tamamlandı (15 Kasım 2026; A3 ile birlikte commit edildi): `frontend/src/ui/suggestions.ts`
(`buildSuggestions`, saf; bağlam başına tam 3 öneri: ana sayfa, tek alan, iki alan, tek
ülke, çok ülke, Bulgular) ve `ui/SuggestionChips.tsx` (`useSuggestions` store'dan bağlamı
kurar). Seçim değişince öneriler yenilenir ve sohbet başlığı bir kez parlar
(`.suggestion-glow`). Her şablon gerçek backend ile denendi; hepsi araç çağırıp bulguya
atıf yaptı. Görev metninden sapmalar (kullanıcı isteğiyle):
- Açık sohbette öneriler giriş kutusunun üstünde değil, sohbetin içinde, karşılama
  mesajından hemen sonra başlıklı blok olarak durur; her yanıttan sonra yeniden görünür.
  Yanıt ASTRA'nın kendi "Önerilen analizler" kartını taşıyorsa hazır sorular gösterilmez.
  Küçük sohbette giriş satırının üstünde tek satır çip vardır; son mesaj tek satıra indi.
- Bulgular'ın ilk şablonu "En güçlü üç bulguyu özetle" yerine "Çalışma alanlarında öne
  çıkan vakaları özetle" (araçlarda "en güçlü" sıralaması yok). Ülke şablonları "seçili
  ülkeler" yerine ülke adlarını yazar; azaltım sorusu birim adı vermez ("ne kadar eder").
  NDVI seçiliyken ilk soru eğilim ve dönem iddiası taşımaz.
- Kaldırılan düğmeler: alan kartında "ASTRA'ya sor", ülke alt sayfasında iki "ASTRA ile
  yorumla", azaltım tablosunda "ASTRA ile senaryoyu yorumla", Bulgular'da her bulgunun
  "ASTRA'ya Açıklat" düğmesi. Ana sayfa panelindeki soru kutusu ve hazır sorular da kalktı.
A4 ile birlikte yapılan ek işler:
- Sol şerit 22rem'den 24rem'e genişledi (`LAYOUT_REM.strip` ve `styles/tokens.css`).
  1280 piksel ve üstünde Dünya'nın boyutu değişmedi; 1024 pikselde disk 221'den 190 piksele indi.
- Panel kaydırma çubukları açık mavi (`.holo-panel`, Electric Blue).
- `api/chat.ts`: `withEarlierFindings` (ASTRA önceki turda hesaplanan bulguya aracı yeniden
  çağırmadan atıf yaparsa bulgu yanıta eklenir; hiç hesaplanmamış kimlik yine tanınmaz) ve
  `fixYearRanges` (model dönemi yanlış kopyalarsa, ör. 2001–2005 ya da 2001–2001, kanıttaki
  tek uygun aralıkla düzeltilir; kullanıcının sorduğu aralığa dokunulmaz). `updateMessage`
  artık `text` de alır. `backend/app/chat/prompt.py`'ye yılları rakam rakam kopyalama kuralı eklendi.
Bilinen sınırlar: ASTRA bazen güven aralığı gibi sayıları da yanlış kopyalıyor (ör. +0,13
yerine +1,13); bunu yalnızca mevcut sayı denetimi işaretler, düzeltmez. Küçük sohbetteki
çip satırı yana kaydırılır, kaydırma çubuğu gizlidir. Öneri bileşeninin tıklama davranışı
için DOM testi yok (ortamda jsdom yok); render ve gerçek tarayıcıda denendi.
Sıradaki iş: A5.
A6'ya ek not: `emissions/EmissionsViews.tsx` (`EmissionsNotes`) uyarı kutusundaki "istasyon gözlemleri"
ifadesi de düzeltilecek.
Güncel demo ve kontrol listesi: `docs/FAZ6_DEMO.md`; teslim doğrulaması: `docs/TESLIM_HAZIRLIGI.md`.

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
plana aittir. Yeni Faz 1–5 tamamlandı; kayıtları `docs/` altındadır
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

---

# Arayüz planı (15 Kasım 2026) — Dünya görünür, bilgi seçince gelir

Bu bölüm yalnızca arayüzü yeniden düzenler. Veri, analiz yöntemi, eşikler, ASTRA
araçları ve `/api/chat` sözleşmesi değişmez. Fazlar `A0`–`A7` diye adlandırıldı;
eski planın Faz 0–6'sı ve yeni planın Faz 1–5'i ile karışmasın.

Her fazı ayrı oturumda çalıştır: bloğu kopyala, kodlama aracına yapıştır.
Sıra önemlidir; A1 bitmeden A2–A5'e geçme.

## Hedef

1. Dünya her sayfada görünür kalır. Geniş ekranda hiçbir panel Dünya'nın üstüne
   binmez; paneller kenarda durur, görüntü boş alanın ortasına kaydırılır.
2. Büyük tablolar varsayılan görünümden kalkar. Bir alan (il) ya da ülke
   seçilince yalnızca o seçime ait küçük bir bilgi kartı çıkar; grafik ve tablo
   ancak istenince açılır.
3. Alan ya da ülke seçilince ASTRA kendiliğinden 3 soru önerir.
4. Astronot, sohbet açılınca küçülüp panelin sağ üst köşesine yerleşir.
5. "Görev hakkında" sayfası "Vizyonumuz" olur.
6. Site tek komutla, port çakışması ve 404 olmadan açılır.

## Bugünkü durum (koddan doğrulandı)

| Sorun | Nedeni | Yer |
|---|---|---|
| `Port 5173 is already in use` | Önceki Vite süreci açık; `strictPort: true` ikinciyi durduruyor | `frontend/vite.config.ts`, `baslat.bat` |
| Gelecek Lab ve Bulgular HTTP 404 | 8000 portunda eski backend süreci eski kodu sunuyor; `/api/future/*` ve `/api/findings` onda yok | `baslat.bat` eski süreci kapatmıyor |
| Paneller Dünya'yı örtüyor | `.analysis-panel` geniş ekranda `inset: 40% 43% 2.75rem 1rem`; genişlemiş sohbet `inset: 14% 4% 10% 58%` | `frontend/src/styles/tokens.css` |
| Aynı seçim iki yerde | Alan düğmeleri hem `ExplorePanel` hem `AnalysisPanel` içinde; ayrıca sol altta "Alan analizi" düğmesi | `ui/explore`, `ui/analysis`, `ui/ViewPlaceholder.tsx` |
| Astronot T duruşunda | Model tek parça ağ, iskeleti ve animasyonu yok; duruşu kodla değiştirilemez | `public/models/SOURCES.md`, `scene/Astronaut.tsx` |
| Sohbet astronotun eline bağlı | Küçük panel `--hand-x` / `--hand-y` ile konumlanıyor; bağ ters yönde kurulmalı | `scene/AstronautRig.tsx`, `ui/HoloChat.tsx` |
| Kurallarla çelişen ifadeler | "Türkiye İstasyonları", "5 İstasyon", "halüsinasyonsuz", iki farklı p etiketi | `ui/home`, `ui/explore`, `about`, `findings` |
| Commit edilmemiş sayfa panelleri | Temiz klon bunlar olmadan derlenmiyor | `docs/TESLIM_HAZIRLIGI.md`, açık konu 2 |

## Değişmeyecekler

- `frontend/src/api/types.ts` ve `frontend/src/commands/schema.ts` ortak zemindir;
  bu planda değişmez. `ActiveView` kimlikleri (`home`, `explore`, `data`,
  `emissions`, `future`, `discoveries`, `astra`, `about`) aynı kalır; yalnızca
  görünen adlar, menü ve yerleşim değişir.
- Tek kalıcı Canvas, ortak store, ASTRA'nın her sayfada erişilebilir olması.
- Python hesaplar, arayüz biçimlendirir. Kartlardaki her sayı mevcut API
  yanıtından gelir; arayüzde yeni hesap yapılmaz.
- Mobil (1024 pikselin altı) kuralları bu planda yalnızca bozulmasın diye
  denetlenir; yeniden tasarlanmaz.

## Yerleşim kuralları (geniş ekran, 1024 piksel ve üstü)

| Bölge | Konum ve ölçü | İçerik |
|---|---|---|
| Sol şerit | `left: 1rem; top: 5rem; width: 24rem; max-height: calc(100vh - 7rem)` | Seçim düğmeleri ve bilgi kartı |
| Alt sayfa | Sol şerit ile sohbet arasında; `max-height: 38vh`; varsayılan kapalı | Grafik ya da ayrıntı tablosu |
| ASTRA küçük | `right: 1.5rem; bottom: 1.5rem; width: 22rem`; başlık + giriş satırı | Son mesajın tek satırı, 3 öneri |
| ASTRA açık | `right: 1rem; top: 5rem; bottom: 1rem; width: clamp(22rem, 26vw, 26rem)` | Sohbet |
| ASTRA tam ekran | Bugünkü kural korunur | Yalnızca `astra` görünümünde |
| Veri sayfası | `left: 1rem; top: 5rem; bottom: 1rem; width: min(46rem, 52vw)` | Bulgular, Vizyonumuz, tam tablo |

Dünya'nın yatay merkezi sabit `EARTH_SCREEN_X = 0.29` olmaktan çıkar; açık
panellere göre hesaplanır: `merkez = (sol + (genişlik - sol - sağ) / 2) / genişlik`.
Burada `sol` açık sol panelin, `sağ` açık sohbetin kapladığı pikseldir. Değer
`sceneView` içinde tutulur ve 0,6 saniyede yumuşak geçer. Sol şerit varken
dikey kayma (`SITE_FOCUS.lift`) geniş ekranda sıfırdır.

---

## A0 — Başlatma ve temiz zemin

```
CLAUDE.md dosyasını oku. Yalnızca A0'ı yap. Arayüz bileşenlerine dokunma.

1. baslat.bat: backend ve frontend'i başlatmadan önce 8000 ve 5173 portlarını
   dinleyen süreçleri bul ve kapat (netstat -ano + taskkill /F /PID). Örnek:
     for %%P in (8000 5173) do (
       for /f "tokens=5" %%I in ('netstat -ano ^| findstr /R /C:":%%P .*LISTENING"') do taskkill /F /PID %%I >nul 2>&1
     )
   Komutu Türkçe Windows'ta dene; "LISTENING" sözcüğü yerelleştirilmişse
   ona göre düzelt. Kapatılan süreç varsa ekrana tek satır yaz.
2. Başlattıktan sonra /api/health ve /api/future/countries adreslerini dene.
   İkincisi 404 dönerse "Eski backend çalışıyor" uyarısını göster; tarayıcıyı
   yine de aç.
3. Commit edilmemiş sayfa panellerini (frontend/src/{about,findings,hooks}/,
   ui/home, ui/explore, ui/PagePanel.tsx ve değişmiş dosyalar) gözden geçir,
   tsc -b ve testler geçiyorsa bana farkın özetini göster; onayımla faz-5
   dalından `arayuz` dalı aç ve commit et.
4. frontend ve backend testlerini, oxlint'i ve build'i çalıştır; sonucu yaz.
```

Bitti ölçütü: `baslat.bat` art arda iki kez çalıştırıldığında hata vermiyor;
Gelecek Lab ve Bulgular 404 göstermiyor; çalışma ağacı temiz, dal `arayuz`.

## A1 — Yerleşim iskeleti

```
CLAUDE.md ve GOREVLER.md içindeki "Arayüz planı" bölümünü oku. Yalnızca A1'i
yap. Panellerin içeriğini değiştirme; yalnızca nerede durduklarını değiştir.

1. scene/earthRig.ts içindeki sceneView'a `centerX` ekle (başlangıç 0.5).
   scene/viewOffset.ts ve scene/AstronautRig.tsx sabit EARTH_SCREEN_X yerine
   bunu okusun. Değer yukarıdaki formülle hesaplanır.
2. Yeni dosya frontend/src/ui/layout.ts: açık panellerden (aktif görünüm,
   seçili alan, sohbet modu) sol ve sağ kaplanan pikseli hesaplayan saf
   fonksiyon ve bunu sceneView.centerX'e GSAP ile yazan `useSceneLayout`
   kancası. Azaltılmış harekette anında yaz. Fonksiyon için birim testi yaz.
3. styles/tokens.css: .analysis-panel, .emissions-panel ve PagePanel kullanan
   sayfalar yukarıdaki "Sol şerit" ya da "Veri sayfası" ölçülerine geçsin.
   .holo-chat üç modu tablodaki ölçülere geçsin. 1024 pikselin altındaki
   kurallara dokunma.
4. Küçük sohbeti astronotun eline bağlayan kuralları (--hand-x, --hand-y,
   .holo-tether, data-hand) kaldır. Astronot şimdilik sağ altta, küçük
   sohbetin üstünde dursun; A5'te panele bağlanacak.
5. SITE_FOCUS.lift ve overviewLift geniş ekranda 0 olsun; mobil değer kalsın.
6. ui/ViewPlaceholder.tsx içindeki sol alt "Alan analizi" düğmesini kaldır.
7. 1366x768 ve 1920x1080'de her görünümün ekran görüntüsünü al. Hiçbir panelin
   Dünya diskiyle örtüşmediğini görüntüden doğrula; örtüşen varsa düzelt.
```

Bitti ölçütü: sekiz görünümün hepsinde Dünya diski tam görünüyor; sohbet açılıp
kapanınca Dünya yumuşakça yana kayıyor; testler ve build geçiyor.

## A2 — Alan (il) kartı

Keşfet ile Alan verileri tek akışta birleşir: alan seçilir, kamera oraya gider,
sol şeritte kart çıkar.

```
CLAUDE.md ve "Arayüz planı" bölümünü oku. Yalnızca A2'yi yap. Analiz
hesaplarına ve /api uç noktalarına dokunma.

1. Yeni bileşen ui/site/SiteRail.tsx sol şeridi doldurur:
   - Üstte beş alan düğmesi (tek sıra, kaydırılabilir). Dünya'daki işarete
     tıklamak aynı seçimi yapar (mevcut selectSite).
   - Alan seçili değilken tek satır yönlendirme: "Bir çalışma alanı seç".
   - Seçiliyken SiteCard.
2. ui/site/SiteCard.tsx, mevcut analiz sonucundan (store.analysis) şunları
   gösterir; yeni hesap yapmaz:
   - Alan adı, koordinat, tek satır açıklama.
   - Üç ölçüm kutusu: Sıcaklık, Yağış, Bitki örtüsü (NDVI). Her kutuda birim,
     dönem, eğilim değeri ve belirsizliği, anlamlılık etiketi. Eğilim
     üretilmeyen değişkende "Veri yetersiz" ve nedeni (NDVI 2019–2025).
   - Her kutuda küçük çizgi grafik (mevcut seri verisiyle, eksen yazısı yok).
   - "Grafiği aç" düğmesi alt sayfada mevcut ChartCard'ı açar.
   - "Karşılaştır" düğmesi mevcut compareMode'u açar; ikinci alan seçilince
     alt sayfada iki ChartCard ve ComparisonTable görünür.
   - Kaynak satırı: "NASA POWER yeniden analiz hücresi · MODIS 250 m piksel".
3. Fingerprint ve ComparisonTable varsayılan görünümden kalkar; yalnızca alt
   sayfada "Ayrıntı" sekmesinde durur.
4. `explore` ve `data` görünümleri aynı SiteRail'i gösterir. ExplorePanel ve
   AnalysisPanel'in yinelenen seçim satırlarını kaldır; AnalysisPanel'in
   yükleniyor / hata / veri yetersiz durumlarını SiteCard'a taşı.
5. Yıl kaydırıcısı ve dönem düğmeleri alt sayfaya taşınır.
6. Metin düzeltmeleri: "Türkiye İstasyonları" ve "5 İstasyon" yerine
   "5 çalışma alanı". Alan adı idari ortalama gibi sunulmaz.
7. Bileşen testleri: seçili alan yok, yükleniyor, hata, NDVI yetersiz, iki
   alan karşılaştırma.
```

Bitti ölçütü: bir alan seçildiğinde ekranda yalnızca sol kart ve Dünya var;
grafik ancak "Grafiği aç" ile geliyor; hiçbir sayı arayüzde hesaplanmıyor.

Not — nem: veri tabanında nem yok. POWER'dan yalnızca `T2M` ve `PRECTOTCORR`
indirildi. Nem istenirse ayrı bir veri işi gerekir (aşağıda A2b).

### A2b — Nem değişkeni (isteğe bağlı, ayrı oturum)

```
CLAUDE.md'yi oku. Yalnızca A2b'yi yap.
1. NASA POWER aylık API belgesinden bağıl nem parametresinin adını, birimini
   ve eksik değer işaretini doğrula; ezberden yazma. Tek alan, tek yıl için
   dene ve yanıtın yapısını bana göster.
2. Onayımla backend/app/data/pipeline.json'a ekle, beş alan için 2001–2025
   indir, kalite raporunu güncelle.
3. Analiz katmanına dördüncü değişken olarak ekle; aynı eğilim yöntemi ve
   Bonferroni sayısı güncellenmiş hâliyle. Çoklu test sayısı değiştiği için
   mevcut anlamlılık sonuçlarının değişip değişmediğini raporla.
4. SiteCard'a dördüncü kutuyu ekle. Testler ve build geçsin.
```

Uyarı: değişken sayısı artınca Bonferroni düzeltmesi sıkılaşır; bugün anlamlı
görünen bazı eğilimler anlamlı çıkmayabilir. Bu sonuç gizlenmez.

## A3 — Ülke kartı

```
CLAUDE.md ve "Arayüz planı" bölümünü oku. Yalnızca A3'ü yap. Emisyon ve
projeksiyon hesaplarına dokunma.

1. Dünya'ya dört ülke işareti ekle (TUR, CHN, EGY, USA). Konum olarak
   backend/app/climate/future.json içindeki örnek kutuların merkezini kullan
   (/api/future/countries yanıtından oku, koda sabit yazma). İşaret etiketi
   ülke adıdır. İşaretler yalnızca `emissions` ve `future` görünümlerinde
   görünür; alan işaretleri yalnızca `explore` ve `data` görünümlerinde.
2. Yeni bileşen ui/country/CountryRail.tsx sol şeridi doldurur: dört ülke
   düğmesi (çoklu seçim, mevcut emissionsSelection ve futureSelection ile
   eşitlenir) ve seçili her ülke için CountryCard.
3. ui/country/CountryCard.tsx:
   - CO₂ kutusu: incelenen yılın toplam değeri, yıllık fark, dönem yüzdesi;
     kişi başına değer ikinci satırda. Birimler görünür. Küçük çizgi grafik.
   - Projeksiyon kutusu: seçili senaryo ve yıl için model ortancası ve en
     düşük–en yüksek değer; altında "Ülke içi örnek alan; ülke ortalaması
     değildir" notu. Veri yoksa kutu hata satırı ve "Tekrar dene" gösterir.
   - "Karşılaştırma grafiğini aç" alt sayfada mevcut EmissionsChart'ı açar.
   - "Tabloyu aç" alt sayfada mevcut ülke tablosunu ve ReductionTable'ı açar.
4. EmissionsPanel ve FutureLabPanel'in tam sayfa hâlleri kalkar; içerikleri
   alt sayfa sekmeleri olur (Grafik · Tablo · Azaltım · Projeksiyon).
   Gösterge, başlangıç, bitiş, incelenen yıl ve senaryo seçicileri alt
   sayfanın başlığında tek satırda durur.
5. Menüde "Ülke CO₂" ve "Gelecek Lab" tek madde olur: "Ülkeler". `future`
   görünümü aynı rayı Projeksiyon sekmesi açık olarak gösterir; /future ve
   /co2 adresleri çalışmaya devam eder.
6. CO₂ ile projeksiyon aynı kartta yan yana durduğu için kartta şu not
   görünür: "Emisyon ve sıcaklık projeksiyonu arasında nedensel bağ kurulmaz."
7. Bileşen testleri: tek ülke, dört ülke, projeksiyon 503, emisyon verisi
   eksik yıl.
```

Bitti ölçütü: ülke seçildiğinde yalnızca kart ve Dünya görünüyor; büyük tablo
ancak "Tabloyu aç" ile geliyor; eski adresler kırılmıyor.

## A4 — Seçime göre 3 ASTRA önerisi

Öneriler modelden değil, hazır şablonlardan üretilir: anında gelir, kota
harcamaz ve araçların yanıtlayamayacağı bir soru önerilmez. Öneri tıklanmadan
hiçbir istek gitmez.

```
CLAUDE.md ve "Arayüz planı" bölümünü oku. Yalnızca A4'ü yap. Backend'e ve
api/types.ts dosyasına dokunma.

1. Yeni dosya frontend/src/ui/suggestions.ts: saf fonksiyon
   buildSuggestions(context) -> tam 3 öğe { id, label, message }.
   Girdi: activeView, seçili alan adı, karşılaştırma alanı, değişken, seçili
   ülkeler, gösterge, incelenen yıl, senaryo. Çıktıda rakam yalnızca yıl ve
   senaryo adı olarak geçebilir; ölçüm değeri geçmez.
2. Şablonlar (yer tutucular seçimden dolar):
   Alan seçili, değişken Sıcaklık:
     - "{alan} için 2001–2025 sıcaklık eğilimi anlamlı mı?"
     - "{alan} alanında yağış ve bitki örtüsü nasıl değişti?"
     - "{alan} ile en çok ayrışan alanı bul."
   Alan seçili, değişken Yağış ya da NDVI: ilk soru o değişkene göre yazılır,
   ikincisi diğer iki değişkeni sorar.
   İki alan seçili:
     - "{A} ile {B} alanlarını {değişken} açısından karşılaştır."
     - "Bu iki alan hangi değişkende en çok ayrışıyor?"
     - "Benzer örüntü gösteren başka bir alan çifti var mı?"
   Tek ülke seçili:
     - "{ülke} için {başlangıç}–{bitiş} CO₂ değişimini özetle."
     - "{ülke} emisyonunu yüzde yirmi azaltırsa kaç milyon ton eder?"
     - "{ülke} için {yıl} yılı {senaryo} projeksiyonunu yorumla."
   Birden çok ülke seçili:
     - "Seçili ülkelerin CO₂ değişimini karşılaştır."
     - "Kişi başına bakınca sıralama değişiyor mu?"
     - "{yıl} yılı için {senaryo} projeksiyonlarını karşılaştır."
   Bulgular: "En güçlü üç bulguyu özetle." · "Anlamlı çıkmayan eğilimler
   hangileri?" · "Ayrışan alan çiftlerini listele."
   Seçim yokken (ana sayfa): bugünkü dört hazır sorudan üçü.
3. Yeni bileşen ui/SuggestionChips.tsx: ChatInput'un hemen üstünde üç düğme.
   Küçük sohbette de görünür. Seçim değişince 200 ms içinde yenilenir.
   Tıklanınca openChat() ve sendChatMessage(message). chat.isLoading iken
   devre dışı. aria-label: "ASTRA önerisi: {label}".
4. Alan ya da ülke ilk kez seçildiğinde küçük sohbetin başlığında bir kez
   yumuşak bir parlama göster (öneriler yenilendi işareti). Otomatik mesaj
   gönderme.
5. HomeMissionControl içindeki sabit SUGGESTIONS listesi ve ExplorePanel,
   EmissionsPanel, FindingsPanel içindeki tek tek "ASTRA ile yorumla"
   düğmeleri kalkar; hepsi SuggestionChips'e bağlanır.
6. Birim testleri: her bağlam için tam 3 öğe, yer tutucu kalmaması, ölçüm
   değeri içermemesi, seçim değişince kimliklerin değişmesi.
7. Her şablonu gerçek backend ile birer kez dene; ASTRA'nın araç çağırıp
   bulguya atıf yaptığını doğrula. Yanıtlayamadığı şablonu listeden çıkar,
   yerine çalışan bir soru koy ve bana bildir.
```

Bitti ölçütü: alan ya da ülke seçilince, sohbet kapalıyken bile 3 öneri
görünüyor; tıklanan her öneri kanıtlı bir yanıt üretiyor.

## A5 — Astronot sohbetin köşesinde

Model iskeletsiz olduğu için kollar oynatılamaz. Bu fazda T duruşu
kullanılarak çözülür: astronot küçülür, panelin sağ üst köşesine gelir ve
uzanan kolu panelin üst kenarına yaslanır.

```
CLAUDE.md ve "Arayüz planı" bölümünü oku. Yalnızca A5'i yap. Model dosyasını
değiştirme.

1. Yeni dosya scene/chatAnchor.ts: sahnenin okuduğu, React durumu olmayan
   nesne { x, y, active } (piksel). ui/HoloChat.tsx panelin sağ üst köşesini
   getBoundingClientRect ile ölçüp buraya yazar: ResizeObserver, pencere
   boyutu değişimi ve mod geçişi süresince her karede (transitionend'e kadar).
2. scene/AstronautRig.tsx:
   - `dock` değeri 0–1 (GSAP, 0.7 sn, "back.out(1.4)"); sohbet `expanded` ya da
     `fullscreen` iken 1, `collapsed` iken 0.
   - Konum: serbest konum ile chatAnchor'ın kamera uzayındaki karşılığı
     arasında dock ile ara değer. Piksel → kamera uzayı dönüşümünde mevcut
     halfWidth/halfHeight hesabını ve sceneView.centerX kaymasını kullan.
   - Ölçek: serbestte 1, bağlıyken yaklaşık 0.32. Bağlı konumda gövde köşenin
     sağ üstünde, Dünya tarafındaki kol panelin üst kenarının hemen üstünde
     dursun; elin ucu panel içinde kalmasın. Sabitleri dosyanın başında topla.
   - Geçiş düz çizgi değil hafif yay olsun (orta noktada yukarı 6–8 % sapma).
3. Durum hareketleri (azaltılmış harekette hepsi kapalı, konum anında yazılır):
   - Serbest: çok yavaş üç eksenli süzülme (bugünkü ±0.018 yerine yaklaşık
     ±0.12 rad, 20–30 sn periyot). Kollar açık duruş böylece süzülme gibi okunur.
   - Bağlı, boşta: hafif yukarı aşağı salınım.
   - ASTRA yanıt beklerken (chat.isLoading): gövde panele doğru birkaç derece
     eğilir, vizör malzemesinin emissiveIntensity değeri 1.2 sn periyotla atar.
   - Yanıt tamamlanınca: tek küçük baş sallama (rotation.x, 0.4 sn).
4. Işık: bağlıyken panelin cyan ışığı göğse vursun; mevcut iki pointLight'ı
   elin değil panel köşesinin konumuna göre yerleştir.
5. Astronot bağlıyken tıklanırsa sohbet küçülür; serbestken tıklanırsa açılır.
   Canvas içinde olduğundan erişilebilirlik için aynı işlev sohbet başlığındaki
   düğmede zaten var; yenisini ekleme.
6. 1024–1280 piksel genişlikte astronotun menüyle ve sohbet başlığındaki
   düğmelerle örtüşmediğini ekran görüntüsüyle doğrula.
7. Performans: geçiş sırasında kare süresini ölç; A1 öncesine göre belirgin
   düşüş varsa ölçümü kareye değil 30 Hz'e indir.
```

Bitti ölçütü: sohbet açılınca astronot yay çizerek köşeye yerleşiyor, kapanınca
geri dönüyor; yanıt beklerken görünür biçimde tepki veriyor; hiçbir düğmeyi
örtmüyor.

### A5b — İskeletli model (isteğe bağlı, elle hazırlık gerekir)

Gerçek bir tutunma duruşu için iskeletli model gerekir. Bu adımın ilk kısmı
kodlama aracıyla yapılamaz:

1. Elle: mevcut `astronaut.glb` Blender'da FBX'e çevrilir, Mixamo'da otomatik
   iskelet eklenir, bir "süzülme" ve bir "asılı durma" animasyonu seçilir,
   Blender'da tek GLB'de birleştirilip Draco ile sıkıştırılır.
2. Kod: `useAnimations` ile iki klip arasında 0.4 sn geçiş; `dock` değeri hangi
   klibin oynayacağını seçer. `public/models/SOURCES.md` güncellenir
   ("değiştirilmeden kullanılır" ifadesi artık doğru olmaz).

Mixamo'nun bu modeli kabul edip etmeyeceği denenmeden bilinemez; kabul etmezse
A5 çözümü kalır.

## A6 — Vizyonumuz, menü ve metinler

```
CLAUDE.md ve "Arayüz planı" bölümünü oku. Yalnızca A6'yı yap.

1. ui/viewLabels.ts: `about` etiketi "Vizyonumuz". hooks/useUrlSync.ts:
   VIEW_TO_PATH.about = '/vizyon'; PATH_TO_VIEW içinde '/about' ve '/vizyon'
   ikisi de `about` görünümüne gider. Testi güncelle.
2. about/AboutPanel.tsx başlığı "Vizyonumuz" olur; içerik dört kısa bölüm:
   - Neden: Dünya'daki değişimi kanıtıyla, herkesin okuyabileceği biçimde
     göstermek.
   - Ne gösteriyoruz: beş çalışma alanı (sıcaklık, yağış, bitki örtüsü),
     dört ülke (CO₂ ve sıcaklık projeksiyonu); kaynak ve dönemleriyle.
   - Nasıl okunur: eğilim, belirsizlik ve "veri yetersiz" ne demek; korelasyon
     nedensellik değildir.
   - Sınırlar: nokta ve piksel verisi idari ortalama değildir; NDVI 2019–2025;
     projeksiyon ülke ortalaması ya da tahmin değildir.
   Yöntem, veri kaynakları ve teknoloji ayrıntısı "Yöntem" sekmesinde kalır.
3. "halüsinasyonsuz" ifadesini kaldır; yerine "ASTRA yalnızca hesaplanmış
   bulgulara atıf yapar; sayıları Python üretir" yaz.
4. findings/FindingsPanel.tsx: rozet ve filtre aynı ifadeyi kullansın:
   "Bonferroni düzeltmeli p < 0,05". İki farklı eşik yazısı kalmasın.
5. ui/Navbar.tsx menüsü beş madde: Ana sayfa · Keşfet · Ülkeler · Bulgular ·
   Vizyonumuz. Sağda ayrı bir "ASTRA" düğmesi sohbeti açar (bugünkü `astra`
   görünümü). `data` ve `future` görünümleri menüde görünmez ama çalışır.
6. Ana sayfa (ui/home/HomeMissionControl.tsx): sol şeritte yalnızca başlık,
   tek cümle, durum satırı ve iki düğme (Keşfet, Ülkeler). Üç istatistik
   kutusu tek satırlık metne iner. Soru kutusu kalkar; soru ASTRA'ya sorulur.
7. Alt bilgi satırı (görsel kaynakları) sol şeritle örtüşmeyecek biçimde
   sağa ya da ortaya alınır.
```

Bitti ölçütü: menüde beş madde ve ASTRA düğmesi var; "Görev hakkında" hiçbir
yerde geçmiyor; kurallarla çelişen dört ifade düzelmiş.

## A7 — Doğrulama ve kayıt

```
CLAUDE.md ve "Arayüz planı" bölümünü oku. Yalnızca A7'yi yap. Yeni özellik
ekleme.

1. Backend pytest, frontend vitest, oxlint, tsc -b ve vite build.
2. Gerçek veriyle tarayıcı turu, 1366x768 ve 1920x1080: ana sayfa, alan seç,
   grafiği aç, ikinci alanla karşılaştır, ülke seç, tabloyu aç, projeksiyon,
   Bulgular, Vizyonumuz, ASTRA aç/kapat/tam ekran. Her adımda Dünya diskinin
   görünür olduğunu ekran görüntüsünden doğrula.
3. 390x844 ve 768x1024'te taşma ve erişilemeyen düğme olmadığını denetle.
4. Üç öneriden her bağlam için birini gerçek Gemini çağrısıyla dene (kota
   için toplam en çok altı çağrı).
5. Klavye turu: Tab sırası, Escape ile alt sayfa ve sohbetin kapanması, odak
   halkasının görünürlüğü.
6. JS paket boyutunu ve ilk yüklemeyi ölç; docs/performance-measurements.json
   güncelle.
7. docs/ARAYUZ_YENIDEN_TASARIM.md yaz (ne değişti, ekran görüntüleri,
   denenmeyenler). CLAUDE.md, AGENTS.md, docs/PROJECT_SCOPE.md ve
   docs/FAZ6_DEMO.md içindeki sayfa adlarını ve demo adımlarını güncelle.
```

Bitti ölçütü: tüm denetimler geçiyor; demo akışı yeni arayüzle baştan sona
yürüyor; belgeler yeni sayfa adlarını kullanıyor.

## Bu planın dışında kalanlar

- "Emisyon yüzde yirmi azalırsa sıcaklık nasıl değişir" sorusu: mevcut veri
  bunu yanıtlamaz (2035 yılı yok, azaltım sıcaklığa bağlı değil, değerler ülke
  ortalaması değil). Ayrı bir veri ve yöntem kararı gerekir.
- Mobil yeniden tasarım.
- Yeni çalışma alanı ya da ülke eklemek.
