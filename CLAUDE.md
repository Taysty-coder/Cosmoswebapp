# COSMIC COMMAND

NASA temalı hackathon için AI destekli, etkileşimli 3D uzay keşif web platformu.
AI asistanının adı **ASTRA AI**. Slogan: *Explore the Universe. Ask the Unknown.*

Hedef: sıradan bir eğitim sitesi ya da chatbot değil; sinematik, premium bir
"uzay komuta merkezi" deneyimi. Tasarım dili: NASA Mission Control + sinematik
uzay + fütüristik AI arayüzü.

## Değişmez mimari kararlar

1. **ASTRA ana ekranda yaşar.** Ayrı bir sohbet sayfası yok. Astronotun elindeki
   küçük hologram panel tıklanınca genişler. Menüdeki "AI Assistant" aynı paneli
   tam ekran moduna alır. Panel her sayfada erişilebilir.
2. **Tek ve kalıcı 3D Canvas.** Canvas uygulama düzeyinde (layout) durur, sayfa
   değişince yeniden yüklenmez; yalnızca kamera ve içerik değişir.
3. **Ortak store (Zustand).** Seçili gezegen, kamera modu, sohbet durumu ve aktif
   veri bağlamı tek yerde. 3D sahne ve ASTRA aynı store'u okur.
4. **LLM kod üretmez, komut seçer.** LLM yalnızca önceden tanımlı komut listesinden
   seçer (tool calling). Frontend her komutu Zod şemasıyla doğrular; listede
   olmayan komut çalıştırılmaz.
5. **Hologram panel gerçek HTML'dir.** 3D içine metin çizilmez; panel, astronotun
   el pozisyonuna sabitlenmiş bir HTML katmanıdır (drei `Html`). Yazma, metin
   seçme ve mobil kullanım sorunsuz olmalı.
6. **Veri katmanı arayüz arkasında.** Backend'de `DataSource` arayüzü; şimdilik
   `SampleAdapter`, NASA verisi gelince `NasaAdapter`. Metin için RAG, sayısal
   tablolar için doğrudan sorgu.
7. **API anahtarı yalnızca backend'de.** Frontend koduna ya da repoya asla girmez
   (`.env`, `.gitignore`).

## Teknoloji

- Frontend: React, TypeScript, Vite, Tailwind CSS
- 3D: Three.js, React Three Fiber, Drei, GLB/GLTF modeller
- Animasyon: GSAP, CSS animasyonları
- Durum: Zustand. Doğrulama: Zod
- Backend: Python, FastAPI (akışlı cevap için SSE)
- AI: API üzerinden hazır LLM, tool calling, gerektiğinde RAG

## Klasör yapısı

```
cosmic-command/
├─ CLAUDE.md
├─ GOREVLER.md
├─ frontend/
│  └─ src/
│     ├─ scene/      3D: Earth, Planets, Starfield, Astronaut, CameraRig
│     ├─ ui/         Navbar, HoloChat, InfoPanel, ortak bileşenler
│     ├─ store/      Zustand store ve tipleri
│     ├─ commands/   komut şeması (Zod) ve komut yürütücü
│     ├─ api/        backend istemcisi
│     ├─ data/       gezegen bilgileri (kaynaklı)
│     └─ styles/     tasarım token'ları
└─ backend/
   └─ app/
      ├─ main.py
      ├─ chat/       /api/chat, sistem promptu, tool tanımları
      ├─ llm/        LLM istemcisi
      └─ data/       DataSource arayüzü ve adaptörler
```

## Sözleşmeler

Komutlar (ilk set):

```json
{ "action": "focus_planet", "target": "mars" }
{ "action": "compare_bodies", "targets": ["earth", "mars"] }
{ "action": "open_panel", "panel": "info" }
{ "action": "show_dataset", "id": "..." }
```

`POST /api/chat` isteği:

```json
{
  "message": "Take me to Saturn",
  "history": [],
  "context": { "focusedBody": "earth", "activeView": "home", "chart": null }
}
```

Cevap (SSE ile akar): `text` parçaları, sonunda `commands[]` ve `sources[]`.

Komut şeması ve API sözleşmesi dosyaları ortak zemindir: değiştirmeden önce
kullanıcıya sor.

## Tasarım sistemi

Renkler:

- Deep Space Black `#030712`, Dark Navy `#0B1026`
- Metallic Gray `#94A3B8`, Ice White `#F8FAFC`
- Vurgu: Electric Blue `#38BDF8`, Cyan `#22D3EE` (hologram, etkileşimli öğeler)
- Cosmic Purple `#8B5CF6` (yalnızca nebula ve atmosfer ışığı, az)

Kurallar:

- Aşırı neon yok, görsel kalabalık yok. Her öğenin bir amacı olmalı.
- Glassmorphism paneller, ince hologram kenarlıklar, yumuşak geçişler.
- Sol (~%58) 3D sahne, sağ (~%42) astronot + hologram. Arada sert sınır yok;
  yıldızlar ve ışık tüm ekrana kesintisiz yayılır.
- "Genel oyun paneli" ya da kart yığını görünümünden kaçın.
- Mobil ayrı tasarlanır: 3D sahne ana öğe kalır, ASTRA açılır panel olur.

## Çalışma kuralları

- Yer tutucu özellikleri tamamlanmış gibi gösterme. Sahte/demo davranış
  arayüzde açıkça etiketlenir.
- Gerçek NASA verisi ile örnek veri her zaman ayrıştırılır; örnek veri
  "Sample data" etiketi taşır.
- Bilimsel değerler doğru ve kaynaklı olmalı. Sahne gerçek ölçekte değilse
  bunu arayüzde belirt.
- Performans: modelleri ve dokuları optimize et, parçacıkları sınırlı tut,
  3D varlıkları gerektiğinde yükle, `prefers-reduced-motion`'a uy.
- Gereksiz karmaşıklık ekleme. Küçük, yeniden kullanılabilir bileşenler yaz.
- Bir oturumda yalnızca istenen fazı yap; sonraki fazlara geçme.
- Büyük işlerden önce kısa bir plan sun, onaydan sonra yaz.
- Faz sonunda: `npm run build` hatasız geçmeli, sonra ne yaptığını ve nasıl
  test edileceğini özetle.

## Fazlar

| Faz | Hedef | Bitti ölçütü |
|---|---|---|
| 0. Sözleşmeler | Proje iskeleti, token'lar, store, komut şeması, API tipleri | Proje çalışıyor, sözleşme dosyaları yerinde |
| 1. Görsel çekirdek | Dünya, yıldızlar, astronot, hologram panel, açılış animasyonu | Ana ekran tek başına etkileyici; sohbet "Demo mode" etiketli |
| 2. ASTRA canlı | FastAPI, LLM akışlı cevap, bağlam, örnek veri | Gerçek soruya gerçek cevap |
| 3. AI ↔ 3D | Komutlar, gezegen geçişleri, bilgi paneli, karşılaştırma | "Show me Mars" kamerayı Mars'a götürüyor |
| 4. NASA verisi | Adaptör, RAG/sorgu, Space Data sayfası, kaynaklar | Cevaplar kaynaklı, örnek/gerçek veri ayrışmış |
| 5. Cila | Performans, mobil, reduced-motion, demo senaryosu | Orta seviye laptopta akıcı |

Görev metinleri `GOREVLER.md` dosyasında.
