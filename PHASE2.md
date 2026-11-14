# Faz 2 — ASTRA canlı sohbet

FastAPI → sağlayıcıdan bağımsız `LLM` → Google GenAI SDK → SSE → React/Zustand.
Varsayılan model `gemini-3.8-flash`; SDK test edilen `google-genai==2.34.0` sürümüne sabitlenmiştir.

## Yapılandırma

`backend/.env.example` örneğini kullanarak **dosya** olarak `backend/.env` oluşturun:

```dotenv
GEMINI_API_KEY=YOUR_KEY_HERE
GEMINI_MODEL=gemini-3.8-flash
```

Bu geliştirme sırasında `.env` bir klasör olarak göründü. İçeriği okunmadı veya
değiştirilmedi. Bu konumu kendiniz düzenleyerek `.env` dosyası haline getirin;
dosyayı anahtar içermeyen `.env.example` ile karıştırmayın. Anahtar yalnızca bu
dosyadaki `GEMINI_API_KEY` alanından alınır. SDK'nın `GOOGLE_API_KEY` ya da işletim
sistemindeki `GEMINI_API_KEY` otomatik seçimi kullanılmaz. `.env` Git dışında kalır.
`GEMINI_MODEL` için işletim sistemi ortam değişkeni önceliklidir. Değişikliklerden
sonra backend'i yeniden başlatın. Anahtarı frontend'e, URL'ye veya sohbete yazmayın.

## Bu bilgisayarda başlatma (PowerShell, iki terminal)

Mevcut `.venv` Windows Store Python'una bağlı olduğu ve bu oturumda çalışmadığı
için bağımsız Python ile `.test-venv` kuruldu. İkisi de Git dışında tutulur.

Backend:

```powershell
cd C:\Projelerimmm\nasa_Websitesi\cosmic-command\backend
.\.test-venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Frontend:

```powershell
cd C:\Projelerimmm\nasa_Websitesi\cosmic-command\frontend
npm run dev
```

Tarayıcı: <http://localhost:5173>. Vite `/api` isteklerini `127.0.0.1:8000` adresine
iletir. Port 5173 doluysa başka porta sessizce geçmez. CORS yalnızca
`http://localhost:5173` adresine izin verir. Farklı bir frontend adresi için backend'i
başlatmadan önce `$env:FRONTEND_ORIGIN = 'https://your-frontend.example'` ayarlayın.
Üretimde `/api` için ters proxy yapılandırın; geliştirme Vite proxy'si build'e dahil değildir.

Başka bilgisayarda Python 3.11+ ile `python -m venv .venv` ve
`.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt` çalıştırıp yukarıdaki
backend komutunda `.test-venv` yerine `.venv` kullanabilirsiniz.

## Üç kullanıcı testi

1. **“Bu gezegenin ortalama yarıçapı kaç kilometre?”** — Başlangıç seçimi Dünya;
   cevap 6371 km, altında kaynak ve “Sample data” etiketi beklenir.
2. **“Dünya ve Mars'ı ortalama yarıçaplarına göre karşılaştır.”** — 6371 ve 3390 km
   değerleri, iki örnek kayıt kaynağı ve doğrulanmış `compare_bodies` önerisi beklenir.
3. **“Beni Satürn'e götür.”** — `focus_planet` / `saturn` komutu store'da
   `chat.pendingCommands` içine kaydedilir. İstek kaydedildi bilgisi görünür;
   kamera veya seçili gezegen Faz 2'de değişmez.

Her yanıt akarken metin görünür. Yükleme göstergesi hareket azaltma tercihini izler.
Backend kapalıyken gerçek bağlantı hatası görünür; demo/fallback cevap üretilmez.

## Sözleşme ve sınırlar

İstek: `message`, `history: [{role, text}]`, `context: {focusedBody, activeView, chart}`.
Başarılı SSE sırası: `text` olayları → `commands` → `sources` → bağlantı kapanışı.
Her `data` JSON nesnesi `event` adıyla aynı `type` alanını içerir.
Onaylanan hata uzantısı: `event: error`, `data: {type: "error", code, message}`.
Akış öncesi hatalar JSON `{detail: {code, message}}` ve uygun HTTP durumuyla döner.
Akış hatasında final komut/kaynak olayları gönderilmez. Frontend yalnızca tamamlanmış
akıştaki komutları kaydeder; başarısız kısmi yanıtları sonraki geçmişe dahil etmez.

Mesaj: 2000 karakter. Geçmiş: en fazla 20 mesaj, toplam 40000 karakter; geçmişteki
tek cevap en fazla 12000 karakter. IP başına 10 istek/dakika, toplam LLM süresi 90 sn.
Rate limit tek süreç belleğindedir; çok worker/çok sunuculu dağıtımda ortak sayaç gerekir.
Geliştirme sunucusu varsayılan olarak yalnızca yerel makineye açıktır.

Örnek veri canlı NASA API verisi değildir. Sekiz gezegenin adı, türü ve yaklaşık
ortalama yarıçapını içerir. `sun` ve `moon` geçerli sahne komut hedefleridir fakat
örnek tabloda kayıtları yoktur; adapter onlar için veri uydurmaz. Kaynaklar modele
sağlanan kayıtları gösterir; genel bilimsel bilginin canlı web doğrulaması yapılmaz.
`show_dataset` için mevcut tek veri kümesi `planet-basics`.
Faz 3 komut yürütme ve Faz 4 NASA adaptörü/RAG bu değişikliğin kapsamı dışındadır.

## Otomatik kontroller

```powershell
cd C:\Projelerimmm\nasa_Websitesi\cosmic-command\backend
.\.test-venv\Scripts\python.exe -m pytest tests -q
cd ..\frontend
npm run test
npm run lint
npm run build
```

Backend testleri açık test ayarları ve sahte sağlayıcı kullanır; gerçek `.env`yi okumaz
ve ücretli API çağrısı yapmaz. SDK adaptör testleri gerçek SDK sınıflarıyla akış,
tool response ve thought signature davranışını doğrular. Bunlar canlı API testi değildir.

## Doğrulanan resmi belgeler

- [Google GenAI Python SDK; async streaming ve manuel function calling](https://googleapis.github.io/python-genai/)
- [Önerilen SDK](https://aistudio.google.com/docs/libraries)
- [Function calling](https://aistudio.google.com/docs/function-calling)
- [Streaming](https://aistudio.google.com/docs/streaming)
- [Gemini 3.8 Flash](https://aistudio.google.com/docs/models/gemini-3.8-flash)
- [NASA gezegen yarıçapları](https://science.nasa.gov/resource/solar-system-sizes/)
- [NASA gezegen türleri](https://science.nasa.gov/solar-system/solar-system-facts/)

Uygulama güncel Python SDK'nın belgelenmiş `client.aio.models.generate_content_stream`
ve manuel function calling yolunu kullanır; Interactions API gerektirmez.
