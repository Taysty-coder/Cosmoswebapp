# Görev metinleri

Her fazı ayrı bir Claude Code oturumunda çalıştır. İlgili bloğu kopyalayıp
Claude Code'a yapıştır. Faz bitince çalıştırıp kontrol et, commit ettir, sonra
`/clear` ile yeni oturuma geç.

---

## Faz 0 — Sözleşmeler ve iskelet

```
CLAUDE.md dosyasını oku. Yalnızca Faz 0'ı yap, sonraki fazlara geçme.

1. `frontend/` içinde React + TypeScript + Vite projesi kur. Tailwind CSS,
   three, @react-three/fiber, @react-three/drei, gsap, zustand ve zod ekle.
2. CLAUDE.md'deki klasör yapısını oluştur.
3. Tasarım token'larını tanımla: renk paleti Tailwind temasına ve CSS
   değişkenlerine girsin.
4. Zustand store'u yaz: focusedBody, cameraMode, chat (açık/kapalı, mesajlar,
   yükleniyor), dataContext. Tipleri ayrı dosyada tut.
5. Komut şemasını Zod ile yaz (focus_planet, compare_bodies, open_panel,
   show_dataset) ve doğrulanmış komutu store aksiyonuna çeviren bir yürütücü
   ekle. Geçersiz komut reddedilsin.
6. `/api/chat` istek ve cevap tiplerini TypeScript olarak yaz.
7. `backend/` içinde boş FastAPI iskeleti kur: yalnızca `/api/health`.
   `.env.example` ve `.gitignore` ekle.
8. Ana sayfada şimdilik koyu arka plan ve proje adı görünsün; Canvas'ı
   uygulama düzeyinde (layout) boş olarak yerleştir.
9. Git deposunu başlat.

Önce kısa bir plan göster, onayımdan sonra yaz. Bitince `npm run build`
çalıştır ve nasıl başlatacağımı anlat.
```

Kontrol: `cd frontend && npm run dev` → tarayıcıda koyu sayfa ve proje adı.

---

## Faz 1 — Görsel çekirdek

Bu fazı üç parçada iste; her parçadan sonra bak.

### 1A — Dünya ve uzay

```
CLAUDE.md dosyasını oku. Faz 1A: sol taraftaki 3D sahne.

- Gerçekçi Dünya: gündüz dokusu, gece tarafında şehir ışıkları, ayrı bulut
  katmanı, atmosfer parlaması (fresnel), tek yönlü güneş ışığı. Kendi ekseninde
  yavaş dönsün.
- Fareyle döndürme ve yumuşak zoom (sınırları olan kontroller).
- Yıldız alanı, hafif kozmik toz ve çok az mor nebula. Arayüzü bastırmasın.
- Dokular için NASA'nın açık kaynak görsellerini kullan (Blue Marble, Black
  Marble). İndiremezsen bana hangi dosyaları nereye koyacağımı söyle;
  yer tutucu dokuyu gerçekmiş gibi bırakma.
- Sahne tüm ekrana yayılsın, Dünya solda (~%58'lik alanda) dursun.
- Düşük performanslı cihaz için doku çözünürlüğü ve parçacık sayısı
  ayarlanabilir olsun.

Önce plan göster. Bitince build al ve neye bakmam gerektiğini söyle.
```

### 1B — Navigasyon ve hologram panel

```
CLAUDE.md dosyasını oku. Faz 1B: arayüz katmanı.

- Üst navigasyon: Home, Explore Universe, Space Data, Discoveries,
  AI Assistant, About Mission. Yarı saydam, cam efektli, minimal.
- Hologram sohbet paneli (gerçek HTML): kapalıyken küçük panel ve karşılama
  mesajı "Hello, Explorer. I'm ASTRA. Where shall we explore today?" ile
  mesaj kutusu. Tıklanınca yumuşak animasyonla genişlesin (konum, ölçek,
  opaklık); genişleyince arka plan efektleri hafifçe kısılsın.
- Sohbet store'a bağlı olsun. Backend henüz yok: cevaplar sabit olsun ve
  panelde görünür bir "Demo mode" etiketi bulunsun.
- "AI Assistant" menü öğesi aynı paneli tam ekran moduna alsın.
- Klavye erişilebilirliği ve prefers-reduced-motion desteği.

Önce plan göster. Bitince build al.
```

### 1C — Astronot ve açılış

```
CLAUDE.md dosyasını oku. Faz 1C: astronot ve açılış animasyonu.

- Sağ tarafa GLB astronot modeli yerleştir. Modeli `frontend/public/models/`
  altından yükle; dosya yoksa bana hangi dosyayı koymam gerektiğini söyle ve
  o zamana kadar açıkça geçici olduğu belli bir yer tutucu kullan.
- Hafif süzülme animasyonu, vizörde ortam yansıması, küçük cyan ışık vurguları.
  Abartılı hareket yok.
- Hologram paneli astronotun uzattığı ele sabitle (drei Html), panel ile el
  arasında ince bir ışık bağlantısı olsun.
- Açılış animasyonu: uzay, Dünya, astronot ve arayüz sırayla, zamanlanmış
  geçişlerle belirsin (GSAP).
- Mobil: iki sütun yerine 3D sahne üstte, ASTRA açılır panel olarak.

Önce plan göster. Bitince build al.
```

Kontrol: ana ekran açılışta sırayla beliriyor, Dünya dönüyor ve döndürülebiliyor,
panel genişliyor, "Demo mode" etiketi görünüyor.

---

Faz 2 ve sonrası için görev metinleri, Faz 1 bittikten ve LLM sağlayıcısı
belli olduktan sonra yazılacak.
