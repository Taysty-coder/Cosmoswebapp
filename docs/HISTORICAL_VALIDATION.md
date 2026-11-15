# Tarihsel veri doğrulaması — 15 Kasım 2026

Güncel kapsam `PROJECT_SCOPE.md` dosyasıdır. Bu çalışma ilk önceliğin veri
denetimi bölümünü uygular; istatistik yöntem revizyonu, ülke analizi ve Future
Lab tamamlanmış değildir. Mevcut beş alan, temiz veritabanı ve 3D arayüz korunur.

## Yeniden üretim

Backend klasöründe `.\.test-venv\Scripts\python.exe -m app.data.audit` çalıştırılır.
`data/historical-audit.json` üretilir. Komut ağa çıkmaz ve `clean.sqlite` dosyasına
yazmaz. Eksik istek veya tablo farkı varsa çıkış kodu 1'dir; bu beklenen bir
veri kabul başarısızlığıdır. Ham yanıtlar güncel adaptörlerle bellekte işlenir.
Önbellek SHA256, bayt sayısı, istek adresi ve HTTP durumu denetlenir; önbellek
yanıtının şeması da artık yeniden doğrulanır. POWER sonlu olmayan değerleri
eksik olarak işler. Kalite raporu yanlış birim/kaynak/kalite işaretini geçerli
gözlem olarak saymaz. Ortak ayların tam listesi ve değişken çifti başına ortak
aylar ayrıca kaydedilir. Bunlar korelasyon sonucu değildir.

## Gerçek ölçüm

Sıcaklık ve yağışta her alanda 2001–2025 için 300/300 geçerli ay var.
Ham önbellekten yeniden üretilen NDVI, 2019–2025 hedefinde:

| Alan | Geçerli ay / 84 |
|---|---:|
| Ankara Gölbaşı | 82 |
| Denizli Sarayköy | 84 |
| Antalya Aksu | 19 |
| Trabzon iç | 32 |
| Şanlıurfa Harran | 79 |

Trabzon'da 10 istek parçası önbellekte yok. Antalya'nın zayıf kapsamı kalite
filtresinden kaynaklanıyor; kalite eşiği sonuç elde etmek için gevşetilmedi.
Temiz tabloda olmayan 22 NDVI/EVI satırı ve yeniden hesaplamada farklılaşan
2 satır bulundu. Bu nedenle ham önbellek ile uygulamanın mevcut temiz tablosu
aynı veri anlık görüntüsü değildir. Denetim mevcut tabloyu değiştirmez.
Tüm alan/değişkenlerde (EVI dahil) tam ortak geçerli ay sayısı yalnızca 7;
2019-05–2025-09 ilk–son kesişimi kesintisiz ortak seri değildir.

## Kaynak uygunluğu ve sınırlar

- [NASA POWER aylık API](https://power.larc.nasa.gov/docs/services/api/temporal/monthly/):
  meteorolojik ürün MERRA-2 kaynaklıdır; nokta servisi idari alan ortalaması değildir.
  Ham POWER yanıttaki T2M=C ve PRECTOTCORR=mm/day birimleri adaptörle denetlenir.
- [ORNL TESViS dokümantasyonu](https://modis.ornl.gov/documentation.html):
  ürün, bant, piksel penceresi, kalite ve ölçeklenmiş veri ayrımı doğrulandı.
  Projenin filtresi pixel reliability=0, VI Quality alt iki bit=0 veya 1,
  geçerli piksel oranı en az 0.25; ölçek 0.0001. Bu, resmî servisin bütün
  varsayılan filtreleriyle eşdeğer olduğu iddiası değildir.
- Bir ayda değer olması o ayın bütün kompozitlerinin indirildiğini kanıtlamaz.
  Raporda katalogdaki beklenen NDVI tarihleri ile alınan kompozitler karşılaştırılır.
- POWER hücresi ve MODIS küçük pencere farklı mekânsal desteklerdir.
- NDVI yedi yıllık hedefi mevcut 15 yıllık eğilim eşiğine yetmez. Referans
  2001–2020 dönemi de NDVI anomali hesabına yeterli veri sağlamaz.
- Mevcut Mann–Kendall testi zamansal bağımlılığı düzeltmez. Bu çalışmada yeni
  p-değeri veya korelasyon yayımlanmadı. Sonraki adım mevsimsellik, seri bağımlılığı,
  ortak dönem, belirsizlik ve önceden belirlenmiş çoklu test ailesinin uygulanmasıdır.
- NEX örnekleri bu denetime dahil değildir. Dört ülke için doğrulanmış tarihsel
  alan ortalamaları hâlâ yoktur; ürün/maske kabulü tamamlanmadan üretilemez.

## Doğrulama

- Backend: 148 test geçti; sandbox TestClient beklemesi sonrası yerel izinlerle
  tamamlandı. Mevcut Starlette/httpx kullanımdan kaldırma uyarısı sürüyor.
- Frontend: 56 test geçti; TypeScript/Vite üretim derlemesi başarılı.
  Mevcut büyük JavaScript paket boyutu uyarısı sürüyor.
- Veri denetimi çıkış kodu 1: yukarıdaki eksik parçalar ve tablo farkları nedeniyle
  kabul kapısı açık kalıyor; test başarısı veri eksiksizliği anlamına gelmez.
