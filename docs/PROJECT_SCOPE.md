# Bilimsel analiz kapsamı ve uygulama sırası

15 Kasım 2026 tarihinde kullanıcının netleştirdiği kapsam. Önceki yalnızca
sıcaklık ve gelecek senaryosu odaklı planın önceliklerinin yerine geçer.

## Amaç

Be an Earth System Trend Detective! kapsamında NASA Dünya verileriyle çevresel
değişimi araştırmak; eğilim büyüklüğünü, belirsizliğini, istatistiksel anlamlılığı
ve değişkenler arasındaki gözlemlenen ilişkileri açıklamak.
Hesapları Python yapar; ASTRA yalnızca hesaplanmış ve kaynaklandırılmış
bulguları yorumlar. Korelasyon ve birlikte görülme nedensellik değildir.

## Korunacak yapı

- Mevcut beş Türkiye çalışma alanı ve çalışan backend.
- Tek kalıcı 3D Dünya, mevcut tasarım ve ana ekrandaki ASTRA.
- Nokta/çalışma alanı verileri ile idari ülke ortalamalarının ayrı kimlikleri.
- Eksik verinin açık gösterilmesi; eksik değerlerden sonuç uydurulmaması.

## Öncelik sırası ve kabul ölçütleri

1. Tarihsel veri ve istatistik temeli. Sıcaklık, yağış ve NDVI kapsamını gerçek
   kayıtlarda denetle. Birim, kalite filtresi, eksik ay ve ortak dönemleri doğrula.
   Eğilim testlerinde mevsimsellik ve zamansal bağımlılık varsayımlarını incele;
   uygun yöntem ve belirsizlik hesabını gerekçelendir. Değişken ilişkilerinde
   ortak geçerli zamanları kullan; ortak mevsimsellik ve eğilimin yanıltıcı
   ilişkiler üretmesini ele al. Çoklu test yapılırsa test ailesini ve düzeltmeyi
   önceden tanımla. Yeterli veri olmayan sonuçları yayımlama.
2. Türkiye, Çin, Mısır ve ABD tarihsel karşılaştırması. Değişken başına dört
   ülkede aynı ürün, dönem, birim ve toplulaştırma tanımı kullan. Ülke sınırına
   düşen hücre alanlarına göre ağırlıklandır; geçerli alan oranını sakla.
   NDVI kalite/maskesini ve kapsanan yüzey tanımını açıkla. Başkent veya birkaç
   nokta ülke ortalaması yerine kullanılamaz. Değişkenler arası analiz için
   ayrıca ortak dönem ve mekânsal destek denetlenir. Ülkeler mevcut Dünya
   üzerinden seçilir. Ürünler, gerçek örneklerin kabulü sonrası kesinleşir.
3. ASTRA ve arayüz bütünlüğü. Her bulgu kaynak, yöntem, dönem, birim, örnek
   sayısı, kapsam ve uygun belirsizlik bilgisi taşır. İlişki katsayısı, eğilim
   ve anlamlılık birbirinden ayrılır. ASTRA'nın hesaplanmamış istatistik,
   doğrulanmamış neden veya ülke sonucu üretmediği sınanır.
4. Ayrı Climate Future Lab. NASA NEX-GDDP-CMIP6 gibi projeksiyonlarla ülke,
   gelecek dönemi ve küresel emisyon senaryosu seçimi sunulur. Önce sıcaklık,
   veri ve yöntem kabulünden sonra uygun yağış projeksiyonu eklenir. Model
   topluluğu ve belirsizlik açıklanır. Tarihsel yeniden analiz/uydu verileri,
   modellerin tarihsel deneyleri ve gelecek projeksiyonları ayrı tutulur.
   Tek ülkenin emisyon azaltım yüzdesinden doğrudan yerel sıcaklık etkisi
   hesaplandığı iddia edilmez.

## Kod incelemesinde görülen mevcut durum

- `backend/app/analysis/core.py`: Theil–Sen eğimi ve güven aralığı, temel
  Mann–Kendall testi, anomaliler ve birlikte olay görülme oranları mevcut.
  Mann–Kendall uygulamasında zamansal bağımlılık düzeltmesi yok.
- Değişkenler arası korelasyon analizi henüz bulunmuyor; birlikte olay
  görülme oranı korelasyon analizi yerine geçmez.
- `backend/app/analysis/config.json`: genel dönem 2001–2025; NDVI için
  2019–2025 yapılandırılmış. Eğilim için 15 geçerli yıl gereksinimi var.
  Bu yüzden mevcut NDVI kapsamı uzun dönem eğilimine yeterli kabul edilemez.
  Yapılandırma, verinin fiilen eksiksiz olduğunun kanıtı değildir.
- ASTRA isteminde araç sonuçlarına ve bulgu kimliklerine bağlı açıklama
  kuralları var. Bu kurallar tek başına anlamsal doğruluk garantisi değildir.
- Ülke ortalamaları, ülke API/ASTRA araçları ve ülke arayüzü henüz yok.
- NEX için indirilen küçük örnekler veri erişim/kabul çalışmasıdır;
  ülke serileri veya tamamlanmış Future Lab değildir.

## Veri hacmi ilkesi

İstek sırasında küresel dosyalar indirilmez. Doğrulanmış ürünler çevrimdışı
işlenerek ülke/ay/değişken özetleri önbellekten sunulur. Örneğin dört ülke,
üç değişken ve 25 yıllık aylık kapsam 3.600 değer eder; bu yalnızca temel
özetlerin sayısıdır, ham raster indirme boyutu veya mevcut veri kapsamı değildir.
Ham veri maliyeti gerçek ülke kesitleriyle ayrıca ölçülür. Kaynak izi, kalite ve
yeniden üretilebilirlik için gereken kayıtlar korunur.
