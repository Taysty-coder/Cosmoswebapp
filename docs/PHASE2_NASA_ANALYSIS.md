# Faz 2 — NASA analizleri ve veri seti kaydı

## Son geliştirme: 15 Kasım 2026, 02:52 Europe/Istanbul

Bu bölüm aşağıdaki ilk uygulama anlık görüntüsünden daha günceldir.

- 2019–2025 MODIS indirme turu tamamlandı: başarısız istek **0**, temiz tablo
  ham önbellekle eşleşiyor. Kalite sonrası NDVI ay sayıları Ankara 82, Denizli 84,
  Antalya 19, Trabzon 76, Şanlıurfa 79 (hedef 84). İndirme eksikliği ile kalite
  nedeniyle geçersiz aylar ayrı tutuluyor. Uzun dönem eğilim şartı hâlâ sağlanmıyor.
- İlişki bulguları mevcut `get_site_analysis` aracına bağlandı. Python özeti
  katsayı, gerçek dönem, ortak ay sayısı, mekânsal destek ve kaynak içeriyor.
  Frontend sohbet akışı `relationship` türünü kabul ediyor, kanıt çipini gösteriyor.
  Model istemi bu katsayıları yüzde, anlamlılık, tahmin veya neden olarak sunmayı
  yasaklıyor. Bu bir anlamsal doğruluk garantisi değildir; canlı Gemini denemesi
  yapılmadı. API/araç ve SSE testleri çalıştırıldı.
- Alan panelinde ilişkinin dönemi ve kaynakları görünüyor. Eksik sonuç artık
  gerekli toplam ay sayısı ve yetersiz takvim aylarını açıklıyor.
- Hazırlık indiricisi site hatasından sonra diğer sitelere devam ediyor; yeniden
  çalıştırmada önceki hazırlık satırlarını silmiyor. Korunan eski satırlar yeniden
  doğrulama bekliyor olarak işaretleniyor; otomatik yayın izni verilmiyor. Durum
  JSON'u geçici dosyadan atomik değiştirilerek yazılıyor.
- Önceki onay incelemesi kullanım limiti bu turda aşıldı; **2001–2018 hazırlık
  indirme süreci başlatıldı**. Son kontrol: `running`, aktif alan Ankara.
  Henüz tamamlandığı veya veri kabulünden geçtiği iddia edilmez. Durum dosyası:
  `backend/data/ndvi-history/status.json`; günlük: `download.log`.
- Tam backend **164 test**, frontend **57 test**, üretim build başarılı.
  Yeni testler: ilişki kanıt sözleşmesi, takvim ayı eksikleri, hazırlık verisinin
  korunması, kaynak hatasında devam, sohbet akışında ilişki bulgusu kabulü.
  Gerçek veri denetimi `backend/data/phase2-improvements-validation.json` içinde.

15 Kasım 2026. Kod geliştirmesi ve mevcut gerçek veri kontrolü yapıldı;
**uzun dönem NDVI veri kabulü tamamlanmadı**. CO₂ grafikleri/ASTRA ülke araçları
Faz 3'tedir. Mevcut beş alan ve kalıcı 3D Dünya korundu.

## Uygulanan değişiklikler

- Üretim analizinde yıllık sapmalara OLS eğimi ve Newey–West HAC belirsizliği
  eklendi. Eski saf Theil–Sen/Mann–Kendall yardımcıları geçmiş testler için durur;
  üretim servisi yeni `annual_trend` yolunu kullanır. Bu bir yöntem değişikliğidir:
  eski ve yeni eğim değerleri aynı tahmin ediciye ait değildir.
- Yalnızca 12 geçerli aylık sapması olan tam ve ardışık yıllar kabul edilir;
  en az 15 yıl gerekir. Eksik yıllar ardışıkmış gibi sıkıştırılmaz.
- HAC: Bartlett ağırlığı, önceden belirlenen 3 yıllık gecikme, küçük örneklem
  düzeltmesi ve n−2 serbestlik dereceli yaklaşık t çıkarımı. Yıllık ortalama
  takvim ayı sapmalarının eşit ağırlıklı ortalamasıdır; yağış yıllık toplamı değildir.
- Test ailesi önceden 5 alan × 3 değişken = 15 olarak sabitlenmiştir. Eksik NDVI
  yüzünden aile küçültülmez. Dönen p-değeri Bonferroni düzeltmeli; güven aralığı
  %95 aile güven düzeyine yönelik Bonferroni aralığıdır. Tek p ve aralıklar
  yaklaşık HAC varsayımlarına bağlıdır; düzeltme bu varsayımları doğrulamaz.
- HAC kısa serilerde yaklaşık bir yöntemdir, tüm uzun bellek veya doğrusal olmayan
  davranışları çözmez. Artıkların lag-1 katsayısı raporlanır. Tam bilimsel yöntem
  duyarlılık incelemesi yerine geçmez. Grafik bandı yalnızca eğim belirsizliğidir;
  gözlem/tahmin bandı veya kesişim belirsizliği değildir.
- Değişken ilişkileri tam ortak geçerli aylarda hesaplanır. Her iki seri için
  aynı tasarım matrisinde takvim ayı göstergeleri ve doğrusal zaman birlikte
  regresyona alınır; artıklar arasındaki Pearson katsayısı hesaplanır.
- En az 60 ortak ay ve her takvim ayında en az 5 gözlem gerekir. Saf mevsimsellik/
  eğilim çıkarılınca değişkenlik kalmıyorsa katsayı üretilmez. Bu eşikler sonuçlara
  bakılarak değiştirilmedi. İlişkiler betimleyicidir: p, güven aralığı, anlamlılık
  veya nedensellik iddiası yok. Değişen NDVI piksel desteği ayrıca bir sınırlamadır.
- Analiz API yanıtına `relationships`, mevcut alan paneline ilişki ayrıntıları
  eklendi; grafik yöntem etiketi güncellendi. ASTRA eğilim araçları mevcut servis
  üzerinden yeni yöntemi kullanır. İlişki bulguları için ayrı ASTRA aracı bu fazda
  eklenmedi.

## Gerçek veri durumu

`backend/data/phase2-validation.json` çalıştırılan kontrolün kaydıdır.
Kontrol anında ham önbellek ve temiz tablo eşleşti. Sıcaklık ve yağış beş alanda
300/300 ay. NDVI 2019–2025 (84 ay) geçerli kapsamı:

| Alan | Geçerli ay |
|---|---:|
| Ankara Gölbaşı | 82 |
| Denizli Sarayköy | 84 |
| Antalya Aksu | 19 |
| Trabzon iç | 65 |
| Şanlıurfa Harran | 79 |

Trabzon için 3 istek parçası eksik; mevcut indirici tekrar denemeyi sürdürüyor.
Sıcaklık/yağış eğilimleri gerçek tablodan yeni yöntemle üretildi. NDVI eğilimleri
referans dönemi yetersiz olduğu için üretilmedi. NDVI ilişkileri Ankara/Denizli'de
eşikleri geçti; diğer üç alanda takvim ayı kapsamı/yeterlilik koşullarını geçmedi.

## Kullanılacak veri setleri

| Amaç | Ürün ve değişken | Birim / dönem | Durum |
|---|---|---|---|
| Türkiye sıcaklık | NASA POWER Monthly Point API, MERRA-2 tabanlı T2M | °C, aylık 2001–2025 | Beş alanda gerçek veri hazır |
| Türkiye yağış | Aynı API, PRECTOTCORR | mm/gün, aylık ortalama günlük yağış; 2001–2025 | Beş alanda gerçek veri hazır |
| Türkiye bitki örtüsü | MODIS Terra MOD13Q1, hedef Collection 6.1; ORNL DAAC TESViS; NDVI + pixel reliability + VI Quality | Birimsiz; 250 m, 16 günlük kompozit; aylığa indirgeniyor | 2019–2025 kısmi; eski dönem bekliyor |
| Ülke CO₂ | OWID CO₂ and Greenhouse Gas Emissions; Global Carbon Budget 2026; co2/co2_per_capita | Mt CO₂/yıl ve t CO₂/kişi/yıl; karşılaştırma 2001–2025 | Ayrı veritabanı/API hazır; grafik/ASTRA Faz 3 |
| Gelecek iklim | NASA NEX-GDDP-CMIP6 v2.0, tas örnekleri | K; model deneyleri/projeksiyonları | Ayrı Future Lab; karbon geçmişi değil |

NDVI ölçeği 0.0001; dolgu −3000; geçerli ham aralık −2000…10000.
Mevcut filtre pixel reliability=0, VI Quality alt iki bit=0 veya 1,
geçerli piksel oranı en az 0.25. Kompozit başlangıç ayına atanır; kabul edilen
kompozitlerin aritmetik ortalaması aylık değerdir. POWER hücresi ile MODIS
penceresi aynı mekânsal destek değildir. Ülke CO₂ ülkesel fosil yakıt/sanayi
emisyonudur; arazi kullanım değişimi, tüketim temelli emisyon ve CO₂-eşdeğeri
sera gazı toplamlarıyla karıştırılmaz.

Kaynaklar:
- https://power.larc.nasa.gov/docs/services/api/temporal/monthly/
- https://modis.ornl.gov/documentation.html
- https://catalog.ourworldindata.org/emissions/owid_co2/readme.md
- https://www.nccs.nasa.gov/data-collections/nex-gddp-cmip6/
- https://www.statsmodels.org/stable/generated/statsmodels.stats.sandwich_covariance.cov_hac.html
- https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.pearsonr.html

## Uzun dönem NDVI hazırlığı

`python -u -m app.data.backfill` komutu 2001–2018 dönemini ayrı
`data/ndvi-history` önbelleğine ve hazırlık tablosuna indirir. Canlı `clean.sqlite`
üzerine yazmaz. Sonrasında kaynak/kalite denetimi, birleştirme ve referans dönem
kapsam doğrulaması gerekir; sırf indirme bitti diye uzun dönem analiz açılmaz.

Başlatma denemesi otomatik onay incelemesinin kullanım limiti hatası nedeniyle
çalıştırılmadı. Bu indirme **başlamadı**; kod hazır olması veri varlığı değildir.
Mevcut 2019–2025 indiricisi bağımsızdır. Hazırlık indiricisinin canlı ağ akışı
henüz doğrulanmadı.

## Testler

İstatistik değişiklikleri sonrası tam backend: 161 test geçti. Ardından arayüz
ve hazırlık indiricisi eklendi; 56 frontend testi ve build geçti; 5 yeni istatistik
testi yeniden geçti. Son durumda gerçek veri analizi de çalıştırıldı.
Kontroller: bilinen doğrusal eğim, sabit seri, eksik yıl, aile düzeltmesi,
saf ortak mevsimsellik/eğilim, tam ortak aylar ve eksik takvim ayı.
Tarayıcıda görsel doğrulama bu fazda yapılmadı. Mevcut Starlette/httpx ve büyük
frontend paket uyarıları sürüyor.
