# Doku kaynakları

Buradaki dokular NASA'nın kamu malı görsellerinden `scripts/build-textures.mjs`
ile üretilir (4096x2048 `-4k` ve 2048x1024 `-2k`). Görsellerin içeriği
değiştirilmedi; yalnızca birleştirildi, küçültüldü ve JPEG olarak kaydedildi.

| Çıktı | Kaynak | İndirme adresi |
|---|---|---|
| `earth-day-*.jpg` | Blue Marble (2002), NASA Goddard Space Flight Center / Scientific Visualization Studio, SVS kayıt 2915 | https://svs.gsfc.nasa.gov/vis/a000000/a002900/a002915/bluemarble-west-4096.png ve `bluemarble-east-4096.png` |
| `earth-night-*.jpg` | Black Marble 2016, NASA Earth Observatory (Joshua Stevens; Suomi NPP VIIRS verisi, Miguel Román, NASA GSFC) | https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144898/BlackMarble_2016_3km.jpg |
| `earth-clouds-*.jpg` | Blue Marble bulut katmanı `cloud_combined_8192.tif`, NASA Visible Earth kayıt 57747 (NASA Goddard Space Flight Center, Reto Stöckli) | Özgün adres https://eoimages.gsfc.nasa.gov/images/imagerecords/57000/57747/cloud_combined_8192.tif indirme sırasında erişilemezdi; dosya Internet Archive'daki birebir kopyasından alındı: https://web.archive.org/web/20261018141030id_/https://eoimages.gsfc.nasa.gov/images/imagerecords/57000/57747/cloud_combined_8192.tif |

## Yeniden üretme

Kaynak dosyaları bir klasöre indir, sonra:

    node scripts/build-textures.mjs <kaynak-klasörü>

Bulut kaynağı klasörde varsa `earth-clouds-*.jpg` de üretilir ve sahne bulut
katmanını kendiliğinden gösterir. Dosya yokken bulut katmanı çizilmez.
