# ASTRA Dünya Dedektifi — güncel kapsam

15 Kasım 2026: son kullanıcı kararı önceki ülke sıcaklık/yağış/NDVI ortalaması planının yerine geçer.

## Ana özellik: Türkiye NASA analizleri

Mevcut beş çalışma alanı, POWER sıcaklık/yağış ve MODIS NDVI korunur. Tek kalıcı 3D Dünya, ortak store ve ana ekrandaki ASTRA korunur. Nokta/ızgara verileri idari ortalama değildir. Python hesaplar; Gemini hesaplanmış bulguları yorumlar. Eksikler doldurulmaz. Mevsimsellik, zamansal bağımlılık, belirsizlik ve ortak dönemler denetlenir; korelasyon nedensellik değildir.

## Ülke modülü: yalnızca CO₂

Türkiye (TUR), Çin (CHN), Mısır (EGY), ABD (USA). Kaynak OWID CO₂ and Greenhouse Gas Emissions, temel CO₂ kaynağı Global Carbon Budget. Ayrı backend modülü, ham önbellek ve veritabanı kullanılır; NASA ürünü olarak etiketlenmez.

Tanım: ülkesel fosil yakıt/sanayi CO₂, arazi kullanım değişimi hariç. Toplam milyon ton CO₂/yıl; kişi başına ton CO₂/kişi/yıl. Tüketim temelli emisyonlar, arazi kullanımı dahil değerler ve CO₂-eşdeğeri sera gazı toplamları karıştırılmaz. Yıllık fark ve dönemsel yüzde değişim Python'da hesaplanır. Eksik yıl ve sıfır başlangıç açıkça ele alınır. Ülke emisyonundan doğrudan yerel sıcaklık etkisi hesaplanmaz.

## Fazlar

1. Veri temeli: Türkiye eksik indirmeleri ve tablo eşitlemesi; OWID kaynak doğrulaması, ham CSV/veri sözlüğü, dört ülkenin ayrı veritabanı, Python hesapları ve API testleri.
2. NASA analiz eksikleri: NDVI tarihsel kapsamı, referans dönem ve eğilim şartları; mevsimsellik/seri bağımlılığı ve değişken ilişkileri. Veri kabulü geçmeyen sonuç yayımlanmaz.
3. Ülke grafikleri ve ASTRA: ülke/dönem/gösterge seçimi, ortak store bağlamı, gerçek CO₂ araçları ve bulgu atıfları. Ana Dünya korunur.
4. Sonraki isteğe bağlı özellik: seçilen yılda %10/%20/%30 matematiksel emisyon azaltımı, kalan ve azaltılan miktar; sıcaklık tahmini yok.
5. Ayrı Climate Future Lab: NEX-GDDP-CMIP6 iklim modeli projeksiyonları. Tarihsel karbon envanteri değildir; mevcut küçük örnekler tamamlanmış ülke serileri sayılmaz. Önceki kabul kaydı CLIMATE_IMPLEMENTATION.md'dedir.

## Hackathon kapsam kararı (15 Kasım 2026)

Kullanıcının süreyi kısaltma kararıyla NDVI hedefi **2019–2025** olarak daraltıldı.
2001–2018 hazırlık indiricisi durduruldu; indirilmiş dosyalar korunuyor ve canlı
veriye katılmadı. POWER ve ülke CO₂ için hazır **2001–2025** serileri korunuyor;
bu serileri kısaltmak indirme süresi kazandırmaz. Yedi yıllık NDVI, 15 yıllık
eğilim şartını sağlamaz; eşik düşürülmedi, uzun dönem NDVI eğilimi yayımlanmaz.

## Aktif durum

Faz 2 kodu uygulandı: OLS/HAC-Bonferroni eğilim, ortak aylarda mevsimsellik/eğilim
çıkarılmış betimleyici ilişkiler ve arayüz açıklamaları. Veri setleri, yöntem ve
eksikler `PHASE2_NASA_ANALYSIS.md` içindedir. NDVI uzun dönem kabulü tamamlanmadı;
2001–2018 hazırlık indiricisi yeni kapsam kararıyla durduruldu. 2019–2025 indirme turu tamamlandı;
kalite kaynaklı eksikler sürüyor. İlişki bulguları ASTRA araçlarına ve sohbet kanıtlarına
bağlandı. Faz 3 doğrulaması: 173 backend testi, 61 frontend testi ve build başarılı.

Faz 1 CO₂ kodu backend/app/emissions altında, verisi backend/data/emissions altında. Gerçek dört ülke CSV verisi indirildi; 2001–2025 toplam/kişi başına seriler eksiksiz. Faz 3 ülke grafikleri, dönem/gösterge/yıl seçimi ve ASTRA `compare_emissions` aracı eklendi. Ayrıntılar `PHASE3_COUNTRY_COMPARISON.md` içindedir. İndirmenin tamamlanması kalite filtresinden geçen NDVI değerlerinin eksiksiz olduğu anlamına gelmez.

Faz 4 kodu eklendi (15 Kasım 2026): `/api/emissions/reductions` ve panelde %10/%20/%30 azaltım tablosu. 182 backend, 63 frontend testi geçti. Tarayıcıda ikinci bir yerel backend (8001) üzerinde doğrulandı; Ayrıntılar `PHASE4_REDUCTION_SCENARIO.md` içindedir. ASTRA bağlantısı (`reduction_scenario` aracı) Faz 5 oturumunda eklendi.

Faz 5 uygulandı (15 Kasım 2026): Gelecek Laboratuvarı. 880/880 gerçek NEX-GDDP-CMIP6 kesiti indirildi; ülke başına tek örnek kutu (ülke ortalaması değil), beş model, üç SSP, 2030–2100 arası sekiz tek yıl, 1995–2014 referansı. `/api/future/*`, `frontend/src/future/`, ASTRA `get_projection` aracı. 200 backend, 71 frontend testi geçti; tarayıcıda gerçek veriyle doğrulandı. Ayrıntılar ve sınırlar `PHASE5_FUTURE_LAB.md` içindedir. `faz-5` dalında commit edildi.

Teslim hazırlığı (15 Kasım 2026): beş fazın tamamı uygulanmış durumda; tanımlı yeni
faz yok. Tam regresyon ve tarayıcı doğrulaması `TESLIM_HAZIRLIGI.md` içindedir.
Demo vakası güncel yönteme göre yenilendi (`FAZ6_DEMO.md`).
