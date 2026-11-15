# Yeni Faz 5 — Gelecek Laboratuvarı (NEX-GDDP-CMIP6)

15 Kasım 2026. Güncel kapsam `PROJECT_SCOPE.md`, görev metni `GOREVLER.md` sonundadır.
Dört ülkenin (TUR, CHN, EGY, USA) içindeki birer **örnek kutu** için NASA
NEX-GDDP-CMIP6 v2.0 sıcaklık (`tas`) projeksiyonları ayrı bir görünümde gösterilir.
İklim modeli projeksiyonudur; gözlem, tahmin, ülke ortalaması veya karbon envanteri
değildir. CO₂ paneli ve NASA alan analizleriyle karıştırılmaz.

## Veri

- Yapılandırma: `backend/app/climate/future.json` (kutular, referans dönem, senaryo
  yılları, en az model sayısı). Sonuca bakılarak değiştirilmez.
- Kutular (istenen sınırlar; kabul aşamasındaki örnek kutuların aynısı):

  | Ülke | Kutu | Etiket |
  |---|---|---|
  | TUR | 32–33°D, 39–40°K | İç Anadolu, Ankara çevresi |
  | CHN | 115–116°D, 39–40°K | Kuzey Çin Ovası, Pekin'in güneybatısı |
  | EGY | 30–31°D, 26–27°K | Batı Çölü, Asyut'un batısı |
  | USA | 100–99°B, 39–40°K | Büyük Ovalar, Kansas'ın kuzeyi |

  NCSS kutuyu bir hücre genişletir: dönen gerçek ızgara her ülkede 5×5 hücredir
  (0,25°; hücre merkezleri örn. 39,125–40,125°K). Gerçek koordinatlar
  `climate.sqlite` kaynak izinde (`actual_grid`) saklanır.
- Modeller: ACCESS-CM2, GFDL-ESM4, MIROC6, MPI-ESM1-2-HR, MRI-ESM2-0 (`r1i1p1f1`).
- Yıllar: `historical` 1995–2014 (20 yıl, eksiksiz); `ssp126`, `ssp245`, `ssp370`
  için 2030, 2040, …, 2100 (8 tek yıl). Aradaki yıllar indirilmedi ve doldurulmaz.
- İndirme: `python -m app.climate.ingest` (test ortamı; xarray/netCDF4 gerekir).
  5 model × 4 ülke × (20 + 3×8) = **880 kesit**; 80'i kabul aşamasından yeniden
  kullanıldı, 800'ü indirildi. **880/880 dosya doğrulandı, hata yok**; toplam
  50.164.560 bayt. Ham dosyalar `backend/data/climate/raw/future/` altında adres,
  zaman ve SHA256 ile durur; rapor `future-report.json`. Takvimler: `365_day`,
  `proleptic_gregorian`, `standard`; lisans alanı `CC-BY-SA 4.0`.
- Her dosya `validate_nex` ile denetlenir (ürün, sürüm, model, senaryo, birim K,
  eksiksiz takvim, fiziksel aralık). Kutuda eksik hücre varsa dosya reddedilir.
- Tablo: `backend/data/climate/climate.sqlite` → `annual(iso, model, experiment,
  year, tas_c, days, calendar, sha256)`. `backend/data/` git dışındadır; yeni
  bir makinede `audit` → `ingest` yeniden çalıştırılır.

## Hesap (`backend/app/climate/service.py`, yalnızca standart kütüphane)

- Yıllık değer: cos(enlem) ağırlıklı kutu ortalaması, dosyanın kendi takvimindeki
  bütün günler; K − 273,15 = °C.
- Fark: her modelin değeri, **aynı modelin** `historical` 1995–2014 ortalamasından
  çıkarılır. Referans dönemi eksik olan model o ülke için dışarıda kalır.
- Yıl başına model ortancası ve en düşük–en yüksek model. En az 3 model yoksa
  sonuç üretilmez (`insufficient_data`).

## API

- GET `/api/future/countries`: ülkeler, kutular, senaryolar, yıllar, modeller.
- POST `/api/future/projections` `{"countries":["TUR"],"scenarios":["ssp245"]}`:
  ülke başına tarihsel ve senaryo noktaları, referans ortalamaları, yöntem,
  sınırlamalar ve kaynak izi. Veritabanı yoksa 503, geçersiz girdi 422.

## Arayüz

`frontend/src/future/` — menüde "Gelecek Lab" (`/future`). Ülke ve senaryo seçimi,
incelenen yıl; ülke başına küçük grafik (gri: tarihsel model çalışması, camgöbeği:
senaryo ortancası ve model aralığı; her senaryo yılı ayrı nokta), incelenen yıl
tablosu, "Model projeksiyonu" etiketi, kutu açıklaması ve sınırlamalar. Seçim
ortak store'dadır (`futureSelection`); ASTRA'ya `future` bağlamı olarak gider.
Tek kalıcı 3D Dünya değişmedi.

## ASTRA

- Araç: `get_projection(countries, scenario, year?)`. Bulgu kimliği
  `projection:TUR:ssp245:2050`, türü `projection`; kaynak türü `nex`.
- İstem: projeksiyon kesinlik bildirmez; kutu ülke ortalaması diye sunulmaz;
  model aralığı olasılık aralığı değildir; CO₂ panelindeki emisyonlarla nedensel
  bağ kurulmaz; azaltım senaryosu dereceye çevrilmez.

## Faz 4 eksiği (bu oturumda kapatıldı)

ASTRA artık azaltım senaryosunu araçla alır: `reduction_scenario(countries, year,
metric)`; bulgu kimliği `reduction:TUR:co2:2020`. CO₂ panelindeki tabloya "ASTRA
ile senaryoyu yorumla" düğmesi eklendi. Oranlar sabit %10/%20/%30'dur.

## Doğrulama

- Backend **200 test** (16 yeni: `tests/test_phase5_future.py`; sentetik veri),
  frontend **71 test**, `tsc -b` hatasız, üretim derlemesi başarılı.
- Gerçek veri, 2050 SSP2-4.5 (ortanca; en düşük … en yüksek; 5 model):
  Türkiye +2,17 (+0,83 … +2,89); Çin +1,93 (+0,76 … +2,60); Mısır +1,69
  (+1,44 … +1,94); ABD +2,45 (+1,37 … +3,68) °C.
- Tarayıcı (yerel çift: backend 8001, Vite 5174): dört ülke grafiği ve tablo
  göründü; senaryo SSP3-7.0 / yıl 2100 seçilince tablo güncellendi (Türkiye +4,16).
  ASTRA "bu projeksiyonu yorumla" isteğinde dört `projection` bulgusuna atıf yaptı,
  kaynak "Model projeksiyonu" etiketiyle geldi. CO₂ panelinde "ASTRA ile senaryoyu
  yorumla" dört `reduction` bulgusuna atıf yaptı. Konsolda hata yok; 375 piksellik
  ekranda sayfa taşmıyor.

## Sınırlar ve açık işler

- Ülke ortalaması, MERRA-2 geçmişi ve GPWv4 maskesi **yok** (Earthdata oturumu
  gerekir); `country_mean_validated: false` korunur.
- Senaryo değerleri tek yıl değerleridir; yıldan yıla doğal değişkenlik nedeniyle
  ortanca on yıldan on yıla inip çıkabilir. Çok yıllık ortalama için ara yılların
  indirilmesi gerekir (yapılmadı).
- Beş model, CMIP6 topluluğunun tamamı değildir; aralık olasılık aralığı değildir.
- ASTRA bir yanıtta kutu etiketini kendi sözleriyle yazdı ("Ankara güneyi");
  kanıt satırındaki Python metni doğrudur. Sayı denetimi bunu yakalamaz.
- 8000 portundaki eski backend süreci hâlâ eski kodu sunuyor (yeni rotalara 404).
  O terminal penceresi kapatılıp `baslat.bat` yeniden çalıştırılmalı.
- Bu oturum sırasında başka bir ajan aynı frontend dosyalarını değiştiriyordu
  (sayfa panelleri, URL eşitleme). `FutureLabPanel.tsx` o ajan tarafından yeniden
  biçimlendirildi; içerik burada anlatıldığı gibidir. Faz 5 `faz-5` dalında commit edildi; o ajanın
kendi dosyaları (`hooks/`, `ui/home`, `ui/explore`, `findings/`, `about/`,
`PagePanel.tsx`) commit dışında bırakıldı ve ortak dosyalar onları içe aktarır.
