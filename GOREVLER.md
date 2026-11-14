# Görev metinleri — ASTRA Dünya Dedektifi

Faz 0–2 tamamlandı. Her fazı ayrı oturumda çalıştır: ilgili bloğu kopyala,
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

Faz 5 (ASTRA araçları, öneri kartları, vaka bulma) ve Faz 6 metinleri, Faz 4
bittikten ve gerçek bulgular görüldükten sonra yazılacak.
