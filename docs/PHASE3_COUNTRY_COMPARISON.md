# Faz 3 — Ülke CO₂ grafikleri ve ASTRA aracı

15 Kasım 2026. Güncel kapsam `PROJECT_SCOPE.md` dosyasıdır. Veri temeli (indirme,
ayrı veritabanı, API) `EMISSIONS_IMPLEMENTATION.md` içinde anlatılır; bu belge
onun üzerine eklenen arayüzü, ASTRA bağlantısını ve doğrulamayı kaydeder.
Mevcut beş NASA çalışma alanı, kalıcı 3D Dünya ve ana ekrandaki ASTRA korundu.

## Eklenenler

**Arayüz** (`frontend/src/emissions/`)

- Üst menüde yeni görünüm: **Ülke CO₂** (`activeView: 'emissions'`). Açılınca
  alan analiz paneli kapanır; bir çalışma alanı seçilince görünüm `data`'ya döner.
- `EmissionsPanel`: dört ülke düğmesi (Türkiye, Çin, Mısır, ABD; en az bir ülke
  seçili kalır), gösterge (yıllık toplam / kişi başına), başlangıç, bitiş ve
  incelenen yıl seçimleri, yıllık değer ↔ yıllık fark geçişi.
- `EmissionsChart`: SVG çizgi grafiği. Ülkeler hem renk hem çizgi deseniyle
  ayrılır; incelenen yıl dikey çizgi ve noktalarla işaretlenir. Eksik yılda çizgi
  kesilir, birleştirilmez.
- Tablo: incelenen yılın değeri, yıllık fark, yıllık yüzde ve dönem yüzdesi.
  Hesaplanamayan yüzde "Hesaplanamadı" olarak yazılır; eksik yıllar ayrıca listelenir.
- Tanım, sınırlamalar, OWID bağlantısı ve kaynak dosyanın güncelleme tarihi
  panelin altında görünür. Veri NASA ürünü olarak etiketlenmez.
- Seçim ortak store'da durur (`emissionsSelection`, `setEmissionsSelection`);
  geçersiz seçim (boş/yinelenen ülke, dönem dışı yıl) store'da reddedilir.

**ASTRA** (`backend/app/chat/`, `backend/app/emissions/findings.py`)

- Yeni araç: `compare_emissions` (ülkeler, dönem, gösterge, isteğe bağlı
  `focus_year`). Girdiler `EmissionsArgs` ile backend'de doğrulanır.
- Bulguları Python üretir: ülke başına bir bulgu ve seçili ülke çiftleri için
  aynı yıl farkı. Kimlik biçimi `emissions:TUR:co2_per_capita:2019:2025:2020`
  ve `emissions:compare:TUR:USA:…`. Bulgu türü `emissions`, kaynak türü `owid`.
- Ülke görünümü açıkken sohbet isteğine `UI_CONTEXT.emissions` (ülkeler,
  gösterge, dönem, incelenen yıl) eklenir; alan, değişken ve analiz bağlamı
  gönderilmez. "ASTRA ile bu seçimi yorumla" düğmesi bu bağlamla soru sorar.
- Model istemi: veri NASA değildir; ülkesel CO₂'den yerel sıcaklık etkisi
  çıkarılmaz; tüketim temelli emisyon ve CO₂-eşdeğeri toplamlarla karıştırılmaz;
  CO₂ sorularında `suggest_analysis` çağrılmaz (o araç yalnızca NASA alan
  panellerini açar).

## Doğrulama

Otomatik (15 Kasım 2026, 03:19): backend **173 test**, frontend **61 test**,
`tsc -b` hatasız. Faz 3'e ait testler `backend/tests/test_phase3_emissions.py`,
`frontend/src/emissions/emissions.test.ts` ve `frontend/src/api/chat.test.ts`.

Tarayıcı (15 Kasım 2026, 03:22–03:33; yerel backend 8000, Vite 5173, 1440×900):

- Panel açıldı; dört ülke, 2001–2025, yıllık toplam CO₂ yüklendi. Ortak kapsam 25 yıl.
- Çin ve Mısır çıkarıldı, gösterge kişi başına, başlangıç 2019, incelenen yıl 2020
  yapıldı; yıllık fark grafiğine geçildi. Bitiş ve incelenen yıl seçenekleri
  döneme göre daraldı; tablo ve eksen birimi güncellendi.
- Görünen sayılar ham `owid_co2.csv` dosyasından bağımsız yeniden hesaplandı ve
  eşleşti:

  | Kontrol | Panel | Ham CSV |
  |---|---:|---:|
  | Türkiye, toplam, 2025 (Mt) | 485,938 | 485,938 |
  | Türkiye, toplam, 2001–2025 dönem % | 123,62 | 123,62 |
  | Türkiye, kişi başına, 2020 (t/kişi) | 4,861 | 4,861 |
  | Türkiye, kişi başına, 2020 yıllık % | 1,77 | 1,77 |
  | ABD, kişi başına, 2020 (t/kişi) | 13,828 | 13,828 |
  | ABD, kişi başına, 2020 yıllık % | −10,82 | −10,82 |
  | Türkiye − ABD, kişi başına, 2020 | −8,967 | −8,967 |

- "ASTRA ile bu seçimi yorumla" gerçek Gemini çağrısıyla denendi. Yanıt seçimi
  doğru taşıdı (Türkiye ve ABD, kişi başına, 2019–2025, incelenen yıl 2020),
  üç bulguyu atıflarıyla kullandı, kaynağı OWID / Global Carbon Budget olarak
  gösterdi ve verinin NASA gözlemi olmadığını belirtti. Yanıttaki sayılar
  paneldekilerle aynıydı. Bu tek bir denemedir; anlamsal doğruluk garantisi değildir.
- 375×812 mobil görünümde yatay taşma yok; panel ve tablo ekrana sığıyor.
  Sohbet açıkken panelin üstünü kaplıyor, küçültülünce panel kullanılabiliyor.
- **Alan verileri** görünümüne dönüldü: alan analiz paneli açıldı, CO₂ paneli
  kapandı. Tarayıcı konsolunda hata yok.

## Bilinen eksikler

- Düzeltildi (03:36): mobilde grafik eksen etiketleri yaklaşık 5–6 piksele
  düşüyordu, çünkü SVG 665 birimden 326 piksele ölçekleniyordu. Grafik artık
  kapsayıcı genişliğinde 1:1 çiziliyor (280–665 birim arası); 375 piksellik
  ekranda yazılar 11–12 piksel. 61 frontend testi ve `tsc -b` yeniden geçti.
- ASTRA yanıtı bu denemede 20 saniyeyi aştı (gecikme uyarısı göründü) ve 50
  saniye içinde geldi. Hangi modelin yanıtladığı kaydedilmedi.
- Kanıt listesinde `CO₂` rozeti ile `CO₂ · Türkiye` başlığı yan yana geliyor;
  küçük bir görsel tekrar.
- Çin ve Mısır'ın ASTRA yanıtları, eksik yıllı bir dönem ve backend kapalıyken
  hata durumu tarayıcıda denenmedi; bunlar yalnızca otomatik testlerle kapsanıyor.
- Betimleyici değişimlerdir: istatistiksel anlamlılık testi yok, ülke CO₂'sinden
  yerel sıcaklık etkisi hesaplanmıyor. Uluslararası havacılık ve denizcilik ülke
  toplamlarına dahil değil.
- Faz 1–3 değişiklikleri `faz-5` dalında henüz commit edilmedi.

## Sonraki faz

Faz 4 (isteğe bağlı): seçilen yılda %10/%20/%30 matematiksel emisyon azaltımı;
kalan ve azaltılan miktar. Sıcaklık tahmini yok.
