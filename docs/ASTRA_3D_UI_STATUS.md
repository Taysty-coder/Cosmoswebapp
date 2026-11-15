# ASTRA 3D ve sohbet — 15 Kasım 2026

Bu çalışma, masaüstündeki `ASTRA_3D_Asistan_UI_UX_Animasyon_Gelistirme_Promptu.txt`
planının ve depoda zaten bulunan, henüz commit edilmemiş uygulamanın devamıdır.
Planın **bütün kabul kriterleri tamamlandı diye işaretlenmemiştir**.

## Mevcut uygulama

- React 19, TypeScript, R3F/Three.js, GSAP ve Zustand; yeni bağımlılık eklenmedi.
- Tek kalıcı Canvas ve önbellekteki GLB kullanılıyor. Panel açılması modeli yeniden yüklemiyor.
- `scene/astraPresence.ts`: panel inset değerleri ve astronotun dock/full değerleri
  aynı 800 ms GSAP timeline'ında ilerliyor. CSS responsive hedefleri ölçülüyor;
  kesilen animasyon son ölçülen konumdan yeniden başlıyor. Pencere boyutu değişince
  hedef yeniden hesaplanıyor. Reduced motion hareketi atlıyor.
- `scene/AstronautRig.tsx`, `ui/layout.ts`: hero kompozisyonu ve panelin gerçek
  geometrisine bağlı mini kadraj; panel üst kenarında malzeme clipping düzlemi.
- Gerçek chat yükleme/stream durumuna bağlı thinking/responding ışıkları ve duruş.
- `ui/ChatMessages.tsx`: yukarıdaki mesajları okurken token akışı aşağı zorlamıyor;
  son mesaja dönüş düğmesi var. Panel boyutu değişirken alttaki okuyucu takip ediliyor.
- `ui/HoloChat.tsx`: kaynak linkleri dahil odak tuzağı, tam ekranda arka planın inert
  olması, kapanışta odağın geri verilmesi, daha geniş kontrol hedefleri ve sınırlı hata alanı.
- `ui/ChatInput.tsx`: giriş satırı küçülmüyor. API, NASA hesapları ve store iş mantığı değiştirilmedi.
- `scene/Astronaut.tsx`: önbellekte tutulan modelin dar/geniş ekran geçişlerinde
  kaynaklarının yanlışlıkla dispose edilmesi engelleniyor.

## Model sınırı — açık kabul maddesi

GLB JSON bölümü doğrudan incelendi: `astronaut1`, `<3DSRoot>`, iki primitive,
`astnt1_1` ve `astnt1_2` malzemeleri; **skin ve animasyon klibi yok**.

Önceki çalışmadaki `astronautSkeleton.ts`, yükleme sırasında geometriye göre ağırlık
hesaplayıp dokuz kemikli bir SkinnedMesh üretiyor. Bu kod korunmuştur; kaynak modelin
hazır rig'i değildir. Matematiksel ağırlık/poz testlerinin geçmesi doğal omuz, dirsek,
diz deformasyonunu veya görsel kaliteyi kanıtlamaz. Bu yaklaşım deneysel kabul edilmelidir.

Planın üretim kalitesinde rahat poz kriteri için Blender'da omuz/dirsek/kalça/diz
ağırlıkları kontrol edilip düzeltilmiş rig'li veya önceden pozlanmış bir GLB hazırlanmalı.
Ardından çalışma anında ağırlık üretimi yerine o asset kullanılmalı. Boyun kemiği
olmadığından mevcut bakış/baş eğme etkisi bağımsız baş hareketi değil, gövde dönüşüdür.

## Doğrulama ve kalan kontroller

- Frontend: `npm test` — 16 dosyada 164 test geçti (durum, yerleşim, deneysel rig,
  sohbet API akışı, analiz komutları ve mevcut arayüz regresyonları).
- `npm run build` geçti. Vite ana JS paketinin 500 kB üstünde olduğu uyarısını veriyor.
- `npm run lint` hata vermedi; `SuggestionChips.tsx` içindeki mevcut ortak hook/component
  export'u için Fast Refresh uyarısı sürüyor.
- Backend pytest başlatılamadı: `.venv/Scripts/python.exe` için işletim sistemi
  “Sistem dosyaya erişemiyor” hatası verdi. Canlı Gemini/NASA uçtan uca doğrulanmadı.
- Görsel tarayıcı denemesi engellendi: in-app browser localhost bağlantısı zaman aşımına
  uğradı; native Chrome küçültülmüş pencere nedeniyle araçtan okunamadı.
- Bu nedenle desktop/tablet/mobil ekran görüntüsü, hızlı aç/kapatın görsel akıcılığı,
  gerçek FPS, uzun mesaj taşması ve klavye senaryoları tarayıcıda henüz onaylanmış değildir.
- 768 px altında mevcut performans kararı korunuyor: astronot yüklenmiyor, sohbet
  kullanılabiliyor. Mobil mini astronot bu sürümde yok.

Manuel kabul: 1440×900, 900×700, 390×844 ve kısa yatay ekran; açık/kapalı/tam ekran,
hızlı ters geçiş, yeniden boyutlandırma, Tab/Shift+Tab/Escape, kaynak bağlantıları,
uzun URL/kod ve çok mesaj, yukarı kaydırırken streaming, reduced motion ve düşük
kalite profili (`?quality=low`). Asset poz kontrolü tamamlanmadan plan kapatılmamalı.
