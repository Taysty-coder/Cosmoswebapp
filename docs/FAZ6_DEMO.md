# Faz 6 — Cila ve demo teslimi

14 Kasım 2026 · Dal: `faz-5`; master aynı commit'tedir.

Faz 0–5 tamamlandı. Faz 6 arayüz ve demo işleri uygulanmıştır; doğrulama
sonuçları aşağıdadır. **Güncelleme (15 Kasım 2026):** 2019–2025 MODIS indirmesi
tamamlandı; kalan NDVI boşlukları kalite filtresinden kaynaklanır (bkz. "NDVI durumu").
**Teslim hazırlığı (15 Kasım 2026):** demo vakası, demo akışı ve kontrol listesi
güncel yönteme ve yeni sayfalara göre yenilendi; güncel doğrulama
[TESLIM_HAZIRLIGI.md](TESLIM_HAZIRLIGI.md) içindedir. "Yapılanlar", performans ve
sondaki "Doğrulama" bölümleri 14 Kasım kaydıdır.

## Yapılanlar

- Dış React hata sınırı: `77ba72d`. Onaylanan otomatik çeviri koruması: `8535b31`.
- Türkçe karşılama, menüler, durumlar ve erişilebilirlik etiketleri.
- Tamamlanan yanıtın sayıları, yalnızca o yanıtın Python bulgu özetleriyle karşılaştırılır.
  Ondalık ayırıcıları ve eksi işareti normalize edilir; tarih aralıkları birlikte
  kontrol edilir. Atıf kimlikleri, liste sıra numaraları ve sabit kaynak/parametre
  adları ayrılır. Eşleşmeyen sayılar sarı vurgulanır; yanıt değiştirilmez.
  Bu kontrol anlam, birim, alan veya nedensellik doğrulaması değildir; eşleşen bir
  sayının yanlış alana atfedilmesini yakalamayabilir. Yuvarlama farkı uyarı üretebilir.
- Beklerken geçen süre ve gecikme açıklaması görünür. İstemci hangi modelin çalıştığını
  bilmediğinden yedek modele geçildiğini iddia etmez. Mevcut zaman aşımı korunur.
- 1024 px altında analiz açıkken sohbet başlık boyutuna iner. Sohbet genişlediğinde
  analiz gizlenir; kart tıklaması sohbeti küçültüp analizi gösterir. Masaüstünde
  küçük sohbet analiz panelinin üstüne gelmez. Uzun kart metinleri satır kırar.
- Kalite raporu yalnızca aktif beş alanı ve ilgili değişkenin hedef dönemini sayar;
  veri var ama tarih aralıkları kesişmiyorsa bunu doğru gerekçeyle bildirir.

## Veriden doğrulanmış vaka

Kaynak: mevcut SQLite tablosuyla gerçek `ToolSession.handle(find_cases)` çıktısı
(15 Kasım 2026'da yeniden üretildi). Tekrar incelenebilir sayılar ve bulgu
kimlikleri: [demo-evidence.json](demo-evidence.json). Tarama beş alanın on çiftini
incelemiştir (8 ayrışan, 10 benzer vaka). Eşikler değiştirilmedi.

**Eski vaka geçersiz.** 14 Kasım'daki `case:antalya-aksu:trabzon-ic:PRECTOTCORR_trend`
vakası Theil–Sen/Mann–Kendall yöntemine aitti. Yeni Faz 2'de yöntem OLS + Newey–West
HAC + Bonferroni oldu; bu yöntemle iki yağış eğilimi de anlamlı değildir (Antalya
−0,31, aralık −0,73 … +0,11; Trabzon +0,15, aralık −0,02 … +0,33), aralıklar örtüşür
ve vaka artık `find_cases` çıktısında yoktur. "Trabzon'da anlamlı yağış artışı"
veya "aralıklar ayrışıyor" demeyin.

Güncel vaka: `case:antalya-aksu:trabzon-ic:high_temperature` (son dönem oranları
ayrışıyor), sıcaklık eğilimi karşılaştırmasıyla birlikte.
Dönem 2001–2025, referans 2001–2020. NASA POWER/MERRA-2; her alanda 300 geçerli ay.

| Alan | Sıcaklık eğilimi, °C/10 yıl | %95 aralık | Yüksek sıcaklıklı ay oranı, tüm dönem | Son dönem (2021–2025) |
|---|---:|---|---:|---:|
| Antalya, Aksu | +0,61 (anlamlı artış, p = 0,002) | +0,17 … +1,05 | %26,0 (78/300) | %51,7 (31/60) |
| Trabzon, iç kesim | +0,68 (anlamlı artış, p < 0,001) | +0,28 … +1,08 | %23,3 (70/300) | %36,7 (22/60) |

Anlatı: iki alanda da anlamlı ısınma eğilimi var ve eğim aralıkları örtüşüyor;
buna karşın son beş yılda yüksek sıcaklıklı ayların oranı Antalya'da 15,0 yüzde
puanı daha fazla. "Yüksek sıcaklıklı ay", o takvim ayının referans dönem
dağılımında 80. yüzdeliğin üstündeki aydır; referans dönemde tanım gereği yaklaşık
%20 beklenir. Oran farkının belirsizliği hesaplanmadı; son dönem 60 aydır ve fark
rastlantısal olabilir. Aralıkların örtüşmesi eğilimlerin eşit olduğunu kanıtlamaz.
"Antalya daha hızlı ısınıyor" demeyin. Oranı kuraklık, sıcak dalgası veya afet
teşhisi diye adlandırmayın. Alanlar idari sınır ortalaması değil, etiketli
noktalardır; değerler MERRA-2 ızgara hücresine aittir.

## Üç dakikalık demo

1. **0:00–0:20 — Giriş.** Ana sayfayı açın. "NASA verisindeki değişimleri
   hesaplayıp bulgularıyla açıklayan bir dedektif" deyin. Beş çalışma alanını gösterin.
2. **0:20–1:00 — Soru.** ASTRA sohbetini genişletip şu metni gönderin:
   "find_cases ile vakaları tara. Antalya ve Trabzon için sıcaklık eğilimlerini ve
   son dönem yüksek sıcaklıklı ay oranlarını bulgu kimlikleriyle kısaca karşılaştır
   ve bu sıcaklık karşılaştırmasını açan tek öneri kartı sun. Oran farkının
   belirsizliğinin hesaplanmadığını açıkça belirt."
   Bekleme durumunu ve süreyi gösterin. 15 Kasım provasında tam yanıt 30 saniyeden
   kısa sürede geldi; bu bir süre garantisi değildir.
3. **1:00–1:30 — Kanıt.** Yanıttaki numaralı atıfları ve "Kanıt · hesaplanan
   bulgular" bölümünü gösterin: +0,61 ve +0,68 °C/10 yıl; son dönem %51,7 ve %36,7.
   Oran farkının belirsizliğinin hesaplanmadığını vurgulayın. Sarı sayı uyarısı
   varsa durup Python kanıt özetini esas alın; uyarıyı gizlemeyin.
4. **1:30–2:00 — Kart.** "Antalya (Aksu ovası) ile Trabzon (iç kesim) alanlarını
   karşılaştır" kartına basın. Alan verileri sayfası açılır; A/B alanları ve
   Sıcaklık seçilir; aynı eksenli iki sapma grafiği ve özellik karşılaştırması
   görünür. Mobilde grafikler alt alta; tablo kendi içinde yatay kaydırılabilir.
5. **2:00–2:25 — Sınırlar.** Güven aralıklarını ve model tabanlı veri notunu
   gösterin. NDVI'ya geçin: 2019–2025 gözlemleri ve boşluklar görünür (Antalya
   19/84 geçerli ay). 15 yıllık yeterlilik koşulu sağlanmaz; uzun dönem NDVI
   eğilimi sunmayın. Ölçüm çözünürlüğü farkını belirtin.
6. **2:25–2:50 — Ek modüller (isteğe bağlı, süre varsa).** "Ülke CO₂": dört
   ülkenin OWID/Global Carbon Budget serisi ve %10/%20/%30 matematiksel azaltım
   tablosu; NASA verisi değildir, sıcaklık etkisi hesaplanmaz. "Gelecek Lab":
   NEX-GDDP-CMIP6 model projeksiyonu; ülke içi örnek kutu, ülke ortalaması veya
   tahmin değildir. Bu iki modülü alan analizleriyle nedensel olarak bağlamayın.
7. **2:50–3:00 — Kapanış.** "ASTRA hesap yapmıyor; analiz araçlarının hesapladığı
   bulguları açıklıyor ve araştırmayı açılabilir kartlarla ilerletiyor" deyin.

Kota veya bağlantı engelinde: yeniden tekrar tekrar mesaj göndermeyin.
Alan verileri → Antalya → Sıcaklık → İkinci alanla karşılaştır → Trabzon yoluyla
aynı gerçek analizi gösterin. Bunun LLM bağlantısından bağımsız manuel yol
olduğunu söyleyin; kaydedilmiş yanıtı canlı yanıt gibi sunmayın.

## NDVI durumu

Güncel makine raporu: `backend/data/quality_report.json` ve `.md`.
İndirme tamamlandıktan sonraki kopya: [FAZ6_KALITE.md](FAZ6_KALITE.md).
Ham veriler korunur; boşluklar doldurulmaz, kalite eşikleri gevşetilmez.
Mevcut çalışma alanında NDVI hedefi 2019–2025 olarak daraltılmıştır; bu,
2001–2025 NDVI indirmesinin tamamlandığı anlamına gelmez. 2001–2018 geçmişi
(`app.data.backfill`, `backend/data/ndvi-history/`) kapsam daraltılınca
durduruldu; canlı tabloya girmedi.

**İndirme durumu (15 Kasım 2026, 02:48):** `resume_ndvi.ps1` altıncı turda
0 başarısız istekle bitti. Beş alanın her birinde 2019–2025 için 161/161
kompozit önbellekte. Önceki eksiklerin nedeni ORNL alt küme isteklerindeki
502/503/504 ve bağlantı hatalarıydı; yeniden denemelerle kapandı.

**Kalan boşluklar indirme değil, kalite kaynaklıdır.** Geçerli ay sayısı (84
üzerinden): Denizli 84, Ankara 82, Şanlıurfa 79, Trabzon 76, Antalya 19.
Antalya (Aksu) penceresinde piksellerin yaklaşık %71'i `pixel_reliability = 1`
(sınırda), %19'u bulutlu; yalnızca %10'u kabul edilen `0` (iyi) sınıfında.
Önceden belirlenmiş eşik (yalnızca `0`, en az %25 geçerli piksel) nedeniyle
161 kompozitin 139'u reddedilir. Sınırda sınıfının neden baskın olduğu
doğrulanmadı. Eşik sonuca bakılarak değiştirilmez; Antalya NDVI'sı yetersiz
veri olarak sunulur. Tüm serilerde ortak geçerli ay sayısı 16'dır.

## Kota ve model seçenekleri

Model varsayılanları değiştirilmedi: `gemini-3.8-flash`, yedek
`gemini-3.5-flash-lite`. İlk parça bekleme sınırı 20 sn. 500/503 için kodda
aynı modelde iki kısa tekrar vardır; uygun ilk tur hatasında yedeğe geçilir.

| Seçenek | Kazanç | Bedeli / sınırı |
|---|---|---|
| Mevcut asıl + yedek düzen | Mevcut davranışı korur | İlk model takılırsa yaklaşık 20 sn bekleme |
| Demo süresince Lite asıl model | Asıl modeldeki beklemeyi atlar | Yanıt kalitesi ve kendi kotası ayrıca sınanmalı |
| Ücretli proje / daha yüksek kota | Daha fazla prova alanı | Maliyet ve hesap değişikliği kullanıcı kararı |
| Analiz panelinden manuel demo | LLM kotası tüketmez | Canlı ASTRA üretimini göstermez |

Öneri: ücretsiz prova için mevcut düzen ve tek hazırlanmış soru; kesinti halinde
manuel analiz yolu. Model değiştirme ve ücretli katman bu teslimde uygulanmadı.
Kullanıcının belirttiği günlük 20 istek ve yanıt başına 2–4 istek varsayımıyla,
tekrarlar hariç yaklaşık 5–10 yanıt planlanabilir; bu bir hesap kotası doğrulaması
değildir. Gerçek limitleri AI Studio’dan kontrol edin. Limitler proje/model/katmana
bağlıdır; başka API anahtarı aynı proje kotasını artırmaz.
[Resmî kota açıklaması](https://aistudio.google.com/docs/rate-limits).

## Performans ölçümü ve öneriler

Üretim build'i, yerel Vite preview, headless Chrome, her denemede boş tarayıcı
önbelleği, üçer tekrar; CPU/ağ kısıtlaması yok. Fiziksel telefon veya mobil şebeke
sonucu değildir. Ayrıntılar: [performance-measurements.json](performance-measurements.json).

| Ölçüm (medyan) | 390×844 | 1440×900 |
|---|---:|---:|
| DOMContentLoaded | 102 ms | 101 ms |
| Sohbet açma düğmesi görünür | 2,89 sn | 3,04 sn |
| LCP | 2,42 sn | 2,90 sn |
| Resource Timing kaynak gövdeleri toplamı | 1,18 MB | 4,07 MB |

DOM yüklenmesi Dünya'nın çizildiği anlamına gelmez. LCP, WebGL sahnesinin
tamamını ölçmez. Arayüz açılış animasyonu da görünür olma süresine dahildir.
JS tek paket: yaklaşık **1.527 kB**, gzip **436 kB**. Büyük paket uyarısı sürüyor.

| Doku | 2048×1024 | 4096×2048 |
|---|---:|---:|
| Gündüz | 216.356 bayt | 776.869 bayt |
| Gece | 96.412 bayt | 335.002 bayt |
| Bulut | 425.853 bayt | 1.552.320 bayt |

En etkili üç öneri (ölçüm sonrası öneri; yeni optimizasyon uygulanmadı):

1. **Demoda mevcut `?intro=skip` seçeneği:** arayüzün animasyon nedeniyle
   beklemesini kaldırır. 3D sahne veya veri mimarisi değişmez.
2. **Masaüstü bulut dokusunu 2k kullanma:** yalnızca bu dosyada 1.126.467 bayt,
   yaklaşık 1,13 MB indirme tasarrufu. Görsel farkı onaylayıp sonra uygulayın.
3. **Astronot ve ilgili sahne bağımlılıklarını dinamik yükleme:** mobilde
   kullanılmayan kodun ilk paketten ayrılmasını hedefleyin. Sadece vendor chunk
   yapmak toplam indirmeyi otomatik azaltmaz. Tek kalıcı Canvas korunmalı;
   kazanç yeni build ve soğuk yüklemeyle yeniden ölçülmeli.

## Demo öncesi kontrol listesi

- [ ] Eski backend penceresi kapatıldı ve `baslat.bat` yeniden çalıştırıldı.
      `http://127.0.0.1:8000/api/future/countries` 404 değil 200 dönüyor (15 Kasım'da
      8000 portundaki eski süreç bu rotaya 404 veriyordu; Gelecek Lab onunla açılmaz).
- [ ] Backend ve frontend açık; `/api/health` başarılı; listede beş alan var.
- [ ] Ülke CO₂ sayfasında dört ülke ve azaltım tablosu, Gelecek Lab sayfasında dört
      ülke grafiği ve 2050 tablosu görünüyor.
- [ ] Güncel kalite raporunun tarihi ve eksikleri kontrol edildi.
- [ ] Kod değişmiş açık sekmede **Ctrl+Shift+R** yapıldı. Eski modüller/HMR
      karışırsa demo öncesi sekme yeniden açıldı; boş ekranla devam edilmedi.
- [ ] Üretim build'i tercih edildi; gerekirse `?intro=skip` veya `?quality=low` kullanıldı.
- [ ] API kotası ve tek demo sorusu kontrol edildi; tekrar tekrar prova gönderilmedi.
- [ ] Antalya–Trabzon Sıcaklık kartı açılıyor; NDVI yeterliymiş gibi anlatılmıyor.
      Eski yağış vakası (anlamlı artış / ayrışan aralık) anlatılmıyor.
- [ ] Telefon dikey/yatay görünümde sohbet açma-kapama ve tablo kaydırma çalışıyor.
- [ ] Manuel analiz yolu ve bağlantı/kota hatası halinde söylenecek açıklama hazır.

## Doğrulama (14 Kasım 2026 kaydı)

Güncel sayılar ve tarayıcı sonuçları: [TESLIM_HAZIRLIGI.md](TESLIM_HAZIRLIGI.md).
Aşağıdaki gerçek Gemini çağrısı eski yağış vakasına aittir.

Üretim build’i başarılı; backend **129**, frontend **56** test geçti.
Lint temiz; `git diff --check` başarılı. Backend’de bir Starlette/httpx
kullanım dışı kalma uyarısı var; test hatası değil.
Tarayıcıda 320×568, 390×844, 768×1024, 844×390 ve 1440×900 denendi:
analiz seçimi, Yağış grafiği, sohbet, sayı uyarısı, öneri kartı ve karşılaştırma.
Belge genişliği ekran genişliğini aşmadı; gözlenen JavaScript sayfa hatası yok.
Sayı uyarısı testi kasıtlı yanlış tarih içeren yerel test yanıtıyla yapıldı;
bu test yanıtı bilimsel demo bulgusu değildir. Ayrı bir gerçek Gemini çağrısında
doğru vaka, bulgu atıfları ve tek öneri kartı alındı. Ayrıca 21 saniyelik
bekleme, terminal kota hatası, yükleniyor durumunun temizlenmesi ve yeniden
gönderme düğmesinin açılması tarayıcıda doğrulandı.
Boyut/taşma sonuçları: [browser-check.json](browser-check.json).
