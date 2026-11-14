# COSMIC COMMAND: Bitmiş Sitenin Tanımı ve Challenge Seçim Rehberi

Bu dosya iki soruyu cevaplar:

1. Beş faz bittiğinde elimizde tam olarak nasıl bir site olacak?
2. Bu site hangi tür NASA challenge'larına ve verilerine en iyi uyar?

---

## 1. Bitmiş site: kullanıcının yaşayacağı deneyim

### Açılış
Kullanıcı siteye girdiğinde karanlık bir uzay ortamı yavaşça belirir. Önce yıldızlar,
sonra solda dönen gerçekçi bir Dünya, ardından sağda süzülen bir astronot ve
astronotun elinde küçük bir hologram panel gelir. Panelde şu yazar:
"Hello, Explorer. I'm ASTRA. Where shall we explore today?"

### Ana ekran (tek ekran, iki bölüm)
- **Sol (~%58):** Gerçek zamanlı 3D uzay sahnesi. Dünya'nın gündüz yüzü, gece
  tarafında şehir ışıkları, bulut katmanı ve atmosfer parlaması vardır. Fareyle
  döndürülür, yakınlaştırılır. Mars, Jüpiter ve Satürn'e geçilebilir.
- **Sağ (~%42):** Astronot ve ASTRA'nın hologram sohbet paneli. Panel tıklanınca
  genişler ve tam bir sohbet arayüzüne dönüşür.
- İki bölüm arasında çizgi yoktur. Yıldızlar ve ışık tüm ekrana yayılır.

### ASTRA ile konuşmak
Kullanıcı Türkçe ya da İngilizce yazabilir. ASTRA üç tür şey yapar:

1. **Soru cevaplar.** "Mars'ın atmosferi neden ince?" sorusuna kısa, doğru ve
   kaynaklı bir cevap verir. Bilmediği veya verisi olmayan bir konuda bunu
   açıkça söyler, uydurmaz.
2. **Sahneyi yönetir.** "Beni Satürn'e götür" yazılınca kamera sinematik bir
   geçişle Satürn'e gider, bilgi paneli açılır, ASTRA gezegeni anlatır.
3. **Veriyi açıklar.** Space Data sayfasında bir grafiğe bakarken "bu grafikteki
   değişimi açıkla" denirse ASTRA o grafiğin verisini görür ve yorumlar.

ASTRA her zaman bağlamı bilir: kullanıcı hangi gezegene ya da hangi grafiğe
bakıyorsa cevabını ona göre verir.

### Sayfalar
| Sayfa | İçerik |
|---|---|
| Home | 3D sahne, astronot, ASTRA |
| Explore Universe | Gezegen seçimi, sinematik geçişler, bilgi ve karşılaştırma panelleri |
| Space Data | Challenge verisinin etkileşimli görselleştirmeleri: grafikler, harita, zaman çizelgesi, filtreler |
| Discoveries | Challenge konusuyla ilgili öne çıkan bulgular, ASTRA'nın önerdiği keşif rotaları |
| AI Assistant | ASTRA'nın tam ekran modu (ayrı sayfa değil, aynı panel) |
| About Mission | Proje, ekip, veri kaynakları, yöntem |

3D sahne bütün sayfalarda arka planda kalır. Sayfa değişince yeniden yüklenmez,
yalnızca kamera ve içerik değişir. ASTRA her sayfada erişilebilir.

### Güven ve doğruluk
- Her cevabın altında kaynaklar görünür.
- Gerçek NASA verisi ile örnek veri her zaman ayrı etiketlenir.
- 3D sahne gerçek ölçekte değilse "Not to scale" notu görünür.
- Gemini API anahtarı yalnızca sunucuda durur, tarayıcıya hiç gelmez.

### Teknik altyapı (jüriye anlatılacak kısım)
- **Frontend:** React, TypeScript, Three.js / React Three Fiber, GSAP
- **Backend:** Python, FastAPI
- **AI:** Google Gemini, function calling ile güvenli komut seçimi
- **Veri katmanı:** Değiştirilebilir adaptörler. Metin belgeleri için RAG
  (ilgili parçayı bul, modele ver), sayısal veriler için pandas ile doğrudan
  hesaplama (modele yalnızca sonuç verilir)
- **Mimari ilke:** LLM kod üretmez, sahneye doğrudan dokunmaz. Yalnızca önceden
  tanımlı ve doğrulanan komutlardan birini seçer.

### Demo senaryosu (yaklaşık 3 dakika)
1. Açılış animasyonu, dönen Dünya, astronot.
2. "ASTRA, beni Mars'a götür ve NASA'nın Mars araştırmalarını anlat." Kamera
   Mars'a gider, ASTRA kaynaklı bir anlatım yapar.
3. "Dünya ile Mars'ın atmosferlerini karşılaştır." Karşılaştırma paneli açılır.
4. Space Data sayfası: challenge verisinden bir grafik. "Bu grafikteki değişimi
   açıkla." ASTRA veriye dayanarak yorumlar.
5. Kapanış: "Explore the Universe. Ask the Unknown."

---

## 2. Hangi challenge'ı seçmeli?

### Sitenin güçlü yanları
Seçilecek challenge şu güçlerden en az ikisini kullanmalı:

1. **3D küre ve gezegen sahnesi:** Dünya üzerinde ya da uzayda konumlu verileri
   göstermek.
2. **Sohbet eden AI:** Karmaşık veriyi sıradan bir kullanıcıya sade dille
   açıklamak.
3. **Kaynaklı cevap:** Belgelerden ve veri setlerinden doğrulanabilir bilgi
   sunmak.
4. **Etkileşimli görselleştirme:** Zaman serilerini, karşılaştırmaları ve
   filtrelemeyi göstermek.

### Çok iyi uyanlar (önerilen)
| Challenge türü | Neden uyuyor | Örnek veri |
|---|---|---|
| **Dünya gözlemi** (iklim, sıcaklık, orman yangını, sel, hava kirliliği, buzullar) | Dünya modeli zaten var. Veri küre üzerinde noktalar ve katmanlar olarak gösterilir, ASTRA "bu bölgede ne oluyor?" sorusunu cevaplar. | NASA Earthdata, FIRMS (yangın), GISS sıcaklık, MODIS |
| **Uydu ve uzay aracı takibi** (ISS, uydular, uzay çöpü) | Dünya etrafında gerçek zamanlı yörüngeler 3D'de çok etkileyici görünür. | TLE yörünge verisi, ISS konum API'si |
| **Bilimsel bilgiyi herkese açmak** (NASA yayınlarını, makaleleri sadeleştirme, eğitim) | RAG ve kaynaklı cevap tam bu iş için var. Sohbet merkezde durur. | NASA makale ve yayın arşivleri, Biyoloji/uzay araştırma veri tabanları |

### İyi uyanlar (biraz uyarlama gerekir)
| Challenge türü | Gereken uyarlama |
|---|---|
| **Gezegen bilimi** (Mars, Ay, ötegezegenler) | Ek gezegen ve yüzey verisi, ötegezegen için yeni bir sahne |
| **Uzay havası** (güneş fırtınaları, auroralar) | Güneş modeli, Dünya'nın manyetik alanının görselleştirilmesi |
| **Asteroit ve meteor** (yakın geçişler, çarpma riski) | Yörünge görselleştirmesi, zaman çizelgesi |

### Zayıf uyanlar (önerilmez)
- Saf donanım ya da fiziksel prototip isteyen challenge'lar.
- Görsel bileşeni olmayan, yalnızca algoritma veya model doğruluğu ölçen
  challenge'lar.
- Mobil uygulama ya da oyun gibi belirli bir platform şartı koyanlar.

### Seçerken sorulacak beş soru
1. Veri Dünya üzerinde ya da uzayda bir konuma bağlanabiliyor mu? (3D sahneyi
   kullanır)
2. Sıradan bir kullanıcının anlamakta zorlanacağı bir konu mu? (ASTRA'yı
   anlamlı kılar)
3. Veri kolayca indirilebiliyor mu, yoksa API anahtarı veya uzun bir işleme mi
   gerekiyor?
4. Verinin boyutu makul mü? (Gigabaytlarca ham uydu görüntüsü hackathon için
   risklidir)
5. 3 dakikalık demoda tek, etkileyici bir "vay" anı çıkarabiliyor muyuz?

### Önerim
Eğer listede varsa **Dünya gözlemi** türünde bir challenge seçin. Hazır Dünya
modeli, ASTRA ve veri katmanı doğrudan kullanılır. Demo da güçlü olur:

> "ASTRA, son bir yılda Türkiye'deki orman yangınlarını göster."
> Kamera Türkiye'ye yaklaşır, yangın noktaları küre üzerinde belirir, ASTRA
> veriye dayanarak bölgeleri, zamanlamayı ve olası nedenleri anlatır.

İkinci tercih **uydu takibi**, üçüncü tercih **bilimsel bilgiyi sadeleştirme**.

---

## 3. Challenge seçilince ne değişecek?

Mimari değişmez. Yalnızca şu parçalar challenge'a göre yazılır:

1. **Veri adaptörü** (`backend/app/data/`): Seçilen veri setini okuyan
   `NasaAdapter`.
2. **ASTRA'nın sistem promptu:** Challenge konusuna odaklanır.
3. **Yeni komutlar** (gerekirse): Örneğin `show_fire_points`, `set_time_range`.
4. **Space Data sayfası:** Challenge verisinin grafikleri ve filtreleri.
5. **3D katman** (gerekirse): Küre üzerinde noktalar, yörüngeler veya ısı
   haritası.

Challenge belli olunca challenge'ın adını, açıklamasını ve verilen veri
setlerinin bağlantılarını getirin. Faz 4 görev metni buna göre yazılacak.
