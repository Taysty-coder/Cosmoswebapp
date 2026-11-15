# Faz 4 — Matematiksel emisyon azaltım senaryosu

15 Kasım 2026. Güncel kapsam `PROJECT_SCOPE.md` dosyasıdır. Bu faz, ülke CO₂
panelinde incelenen yılın kayıtlı değerine %10, %20 ve %30 azaltım uygular ve
azaltılan ile kalan miktarı gösterir. Tahmin, hedef veya sıcaklık hesabı değildir.

## Eklenenler

- `backend/app/emissions/service.py` → `reductions(path, countries, year, metric)`.
  Oranlar `REDUCTION_PERCENTS = (10, 20, 30)` olarak sabittir; istekle değiştirilemez.
  Azaltılan = E×p/100, kalan = E×(100−p)/100. E seçilen yılın veritabanındaki değeridir.
- API: POST `/api/emissions/reductions`

  ```json
  {"countries":["TUR","USA"],"year":2020,"metric":"co2"}
  ```

  Yanıt: birim, tanım, yıl, oranlar, ülke başına değer ve senaryolar, yöntem,
  notlar ve kaynak izi. Veri yoksa `status: insufficient_data` ve boş senaryo
  listesi döner; değer uydurulmaz. Geçersiz ülke/gösterge 422, veritabanı yoksa 503.
- Arayüz: `frontend/src/emissions/ReductionTable.tsx`. Ülke CO₂ panelinde, seçili
  ülkeler, gösterge ve incelenen yıl için "Matematiksel azaltım senaryosu" tablosu.
  Sayıları backend hesaplar; arayüz yalnızca biçimlendirir. Yükleme ve hata
  durumu (tekrar dene) vardır.

## Sınırlar

- Matematiksel senaryodur; tahmin, hedef, taahhüt veya politika değerlendirmesi değildir.
- Sıcaklık veya iklim etkisi hesaplanmaz.
- Kişi başına göstergede aynı oran kişi başına değere uygulanır; nüfus değişimi
  modellenmez.
- ASTRA bağlantısı sonradan eklendi (15 Kasım 2026, Faz 5 oturumu):
  `reduction_scenario` aracı ve tablodaki "ASTRA ile senaryoyu yorumla" düğmesi.
  Sayılar yine `service.reductions` sonucundan gelir; bkz. `PHASE5_FUTURE_LAB.md`.

## Doğrulama

- Backend **182 test** (9 yeni: `backend/tests/test_phase4_reductions.py`),
  frontend **63 test** (2 yeni), `tsc -b` hatasız, üretim derlemesi başarılı.
- Gerçek veriyle süreç içi API çağrısı (2020, toplam CO₂): Türkiye 418,520 Mt →
  %10: −41,852 / 376,668; %30: −125,556 / 292,964. ABD 4.693,881 Mt → %10:
  −469,388 / 4.224,493.
- Tarayıcı (03:45, ikinci bir yerel çift üzerinde: backend 8001, Vite 5174):
  incelenen yıl 2020 iken dört ülkenin tablosu göründü; toplam CO₂ sayıları
  yukarıdaki süreç içi sonuçlarla aynı. Gösterge kişi başına yapılınca tablo
  güncellendi (Türkiye 4,861 → %10: −0,486 / 4,375). Konsolda hata yok.
  375 piksellik ekranda sayfa taşmıyor; tablo kendi içinde yatay kayıyor.
- 8000 portundaki eski backend süreci (yeniden yükleyicisi kapanmış, eski kod)
  durdurulamadı; o süreç yeni rotaya 404 dönüyor. Bu durumda panelde hata mesajı
  ve "Tekrar dene" görünüyor, diğer bölümler etkilenmiyor. 5173/8000 çifti,
  o süreç kapatılıp backend yeniden başlatılana kadar tabloyu göstermez.
- `vite.config.ts` içindeki `/api` hedefi artık `API_TARGET` ortam değişkeniyle
  değiştirilebiliyor (varsayılan 8000); ikinci çifti açmak için eklendi.
