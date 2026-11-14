# Ülke iklim modülü — gerçek veri kabul aşaması

> Güncel öncelikler [PROJECT_SCOPE.md](PROJECT_SCOPE.md) dosyasındadır.
> Aşağıdaki kayıt önceki sıcaklık odaklı veri kabul çalışmasını anlatır;
> tarihsel çok değişkenli analiz ve ülke karşılaştırması artık Future Lab'den önce gelir.

15 Kasım 2026 (Europe/Istanbul).

## Durum

Onaylanan planın ilk aşaması uygulanmıştır: yeniden çalıştırılabilir NASA katalog
denetimi, küçük gerçek NEX dosyalarıyla içerik doğrulaması, Earthdata erişim
denetimi ve çevrimdışı testler. **Ülke ortalamaları, toplu veri hazırlığı, API,
ASTRA araçları ve ülke arayüzü henüz uygulanmamıştır.** Veri kabul koşulları
geçmeden sonraki aşamaya geçilmez. Mevcut alan analizi değiştirilmedi.

Katalog doğrulaması gerçek dosya doğrulaması değildir. Küçük bir ülke içi kesit de
ülke ortalaması değildir. Bu nedenle raporlarda `publication_allowed: false`
ve `country_mean_validated: false` değerleri korunur.

Bu oturumun ölçülmüş sonuçları:

- 20/20 NEX katalog kontrolü geçti; gerekli 1.390/1.390 dosya bulundu.
- 80/80 gerçek NetCDF kesiti indirildi ve doğrulandı (toplam 4.560.420 bayt).
- Örnek kesitlerde geçerli değer oranı %100; bu, bütün ülkelerde tüm yılların
  eksiksiz olduğu anlamına gelmez.
- Takvimler: `365_day`, `proleptic_gregorian`, `standard`. Her dosya kendi
  takvimine göre kontrol edildi; bütün yıllar 365/366 güne zorlanmadı.
- İncelenen 80 dosyada lisans alanı `CC-BY-SA 4.0`.
- Yeni 11 kabul testi dâhil **140 backend testi geçti**. İlk sandbox çalışması
  mevcut TestClient aşamasında ilerlemedi; durdurulup normal yerel izinlerle
  yeniden çalıştırılan testler 22,32 saniyede tamamlandı. Tek uyarı mevcut
  Starlette/httpx kullanımının kullanımdan kaldırılma uyarısıdır.
- MERRA-2/maske erişim raporu: `earthdata_login_required`. Tarayıcı girişi yapılmış
  ancak Python için kullanılabilir oturum bulunmamıştır. Bu iki dosyanın gerçek
  veri doğrulaması tamamlanmamıştır.

## Doğru kaynakları nasıl doğruluyoruz?

| Rol | Sabitlenen ürün | Canlı doğrulama |
|---|---|---|
| Geçmiş | NASA GMAO MERRA-2 M2TMNXSLV 5.12.4, T2M | CMR kısa ad + sürüm; tek koleksiyon; Ocak 2000 granülü |
| Gelecek | NASA NEX-GDDP-CMIP6 2.0, tas | 20 THREDDS kataloğu; 1.390 gerekli yıllık dosya; gerçek NetCDF metadata ve takvim |
| Alan maskesi | CIESIN üretimi, NASA SEDAC arşivi GPWv4 National Identifier Grid rev11 4.11 | Güncel CMR koleksiyonu; tam 30_sec_tif granülü |

Challenge Resources → Giovanni → MERRA-2 bağlantısı korunur. NEX, ek NASA
ürünüdür; challenge listesinde doğrudan yer aldığı iddia edilmez.

- Challenge: https://www.spaceappschallenge.org/2026/challenges/earth-system-trend-detective/?tab=resources
- Giovanni: https://giovanni.gsfc.nasa.gov/giovanni/daac-bin/noscript.cgi
- MERRA-2: https://doi.org/10.5067/AP1B0BA5PD2K
- NEX: https://www.nccs.nasa.gov/data-collections/nex-gddp-cmip6/
- NEX v2: https://www.nccs.nasa.gov/wp-content/uploads/2025/06/NEX-GDDP-CMIP6-v2-Tech_Note.pdf
- Güncel maske: https://search.earthdata.nasa.gov/search/granules?p=C3540929882-ESDIS

NASA arşivinde bulunmak, bütün temel modellerin NASA tarafından üretildiği
anlamına gelmez. NEX, farklı kurumların CMIP6 modellerini NASA'nın ayrıntılandırdığı
üründür. Ülke maskesi de CIESIN üretimidir; resmî siyasi sınır verisi değildir.

## Canlı kontrolde bulunan farklar

1. Eski `C1597157684-SEDAC` kaydı 404 döndü. Aynı ürünün güncel kaydı
   `C3540929882-ESDIS`, kısa adı `CIESIN_SEDAC_GPWv4_NATIDEN_R11` olarak bulundu.
   Kod eski kimliği sabitlemez; tam kısa ad ve sürümle keşif yapar.
2. NEX arşivinde aynı yılın eski dosyaları da bulunur. Yalnızca `_v2.0.nc`
   dosyaları seçilir; içerideki `version` alanı ayrıca doğrulanır.
3. İlk gerçek ACCESS-CM2 dosyasındaki `cmip6_license` değeri `CC-BY-SA 4.0`.
   Genel katalogdaki lisans açıklamasıyla farklılık gizlenmez; dosya bazındaki
   değer saklanır, toplu dağıtım öncesinde kaynaklarla birlikte değerlendirilir.
4. `tas` yorumunda tasmax/tasmin'den türetildiği belirtiliyor. Kalıtılmış
   `cell_methods` alanı `time: maximum` içerebiliyor. Bu alan tek başına değişken
   seçmek için kullanılmaz; tas, air_temperature, K, model ve ürün kimliği
   birlikte doğrulanır. Bu durum raporda uyarı olarak tutulur.
5. NCSS istenen kutuyu bir hücre genişletebiliyor. Gerçek koordinatlar
   kaydedilir; ülke ağırlıkları ileride dönen gerçek ızgaraya uygulanmalıdır.
6. Maske için HEAD isteği başarılı olsa bile GET indirmesi Earthdata oturumu
   isteyebilir. Erişim doğrulaması yalnızca HEAD sonucuna dayanmaz.

## Yeniden çalıştırma

Backend klasöründe, Python 3.13 test ortamında:

```powershell
uv pip install --python .test-venv/Scripts/python.exe --cache-dir .runtime/cache -r requirements-dev.txt
.\.test-venv\Scripts\python.exe -m app.climate.audit
.\.test-venv\Scripts\python.exe -m app.climate.samples
.\.test-venv\Scripts\python.exe -m app.climate.earthdata_probe
.\.test-venv\Scripts\python.exe -m pytest tests/test_climate_acceptance.py -q
```

`audit` yalnızca açık katalogları indirir. Çıkış kodu 0, sadece katalog kapsamının
geçtiğini gösterir; bilimsel yayın/arayüz kabulü anlamına gelmez. `samples`, dört
ülkenin içindeki küçük test kutularında beş model × dört deney için 80 kesit
indirir. Kesitler yıl başından sonuna kadar günlük kayıtlardır. Ham dosya ve
adres/zaman/SHA256 bilgisi tutulur; sağlam önbellek yeniden indirilmez.

Raporlar git dışında `backend/data/climate/` altında:

- `acceptance.json`: kaynak kimlikleri, tam dosya envanteri, açık kabul koşulları.
- `sample-report.json`: gerçek dosya, model, senaryo, takvim ve birim denetimleri.
- `earthdata-report.json`: korumalı örneklerin katalog kimlikleri ve erişim durumu.
- `raw/`: değişmeden saklanan kataloglar ve örnek NetCDF dosyaları.

## Earthdata erişimi

Tarayıcıdaki NASA oturumu Python istemcisine otomatik aktarılmaz. Oturum yoksa
`earthdata_probe` sadece `earthdata_login_required` raporlar; şifre istemez ve
kimlik bilgisi yazdırmaz. Kullanıcı isterse **kendi özel terminalinde** şunu
çalıştırabilir:

```powershell
.\.test-venv\Scripts\python.exe -m app.climate.earthdata_probe --login
```

Bu seçenek bilgileri NASA'nın resmî `earthaccess` istemcisine etkileşimli verir;
kalıcı kimlik bilgisi kaydetmez. Sohbete şifre/token gönderilmez. Varsayılan komut
var olan environment/netrc oturumunu kullanabilir; kendisi `.env` okumaz.

## Devam için gerekli kabul koşulları

- Korumalı MERRA-2 dosyasının ürün, sürüm, T2M, Kelvin, tarih ve ızgara denetimi.
- Maske rasterinin ve ülke kodu eşleme tablosunun doğrulanması; Alaska/Hawaii
  dâhil ülke kapsamı; aynı kodların rastgele ISO kodu varsayımıyla kullanılmaması.
- Kesirli ülke alan ağırlıkları, bağımsız hesap karşılaştırması ve Giovanni kontrolü.
- Gerçek ülke kesitlerinden indirme süresi/boyutu ölçümü; nokta kesitinin
  boyutundan tüm ülke maliyeti kesinmiş gibi tahmin yapılmaması.
- Sonrasında ayrı climate.sqlite, geçmiş 1980–2025, referans 1995–2014,
  üç SSP ve beş model, API/ASTRA/arayüz aşamaları onaylanan plana göre uygulanır.

Aktif uygulamaya sahte sayılar, doğrulanmamış ülke ortalamaları veya çalışıyor
görünen boş modül eklenmez.
