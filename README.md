# Fırsat Paneli & İndirim Avcısı Botu

Akakçe, Amazon TR, Trendyol, N11, Donanım Arşivi ve DonanımHaber üzerinden otomatik fırsat tarayan, yapay zeka ile ürün uygunluğu ve satıcı güvenilirliğini doğrulayan, yakalanan en iyi teklifleri WhatsApp üzerinden bildiren açık kaynaklı fiyat takip sistemi.

![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=next.js)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres-3FCF8E?logo=supabase&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-Chromium-2EAD33?logo=playwright&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-Automation-2088FF?logo=githubactions&logoColor=white)
![GreenAPI](https://img.shields.io/badge/GreenAPI-WhatsApp-25D366?logo=whatsapp&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-yellow.svg)

---

## Özellikler

- **Çoklu Kaynak Tarama**
  - **Akakçe** (JSON-LD üzerinden doğrudan mağaza ürün bağlantıları ve çoklu satıcı karşılaştırması)
  - **Amazon TR**, **Trendyol** ve **N11**
  - **Donanım Arşivi & DonanımHaber Sıcak Fırsatlar** (Google News RSS köprüsü + `batchexecute` ile doğrudan forum konu linkine çözümleme)
  - **Canlı Forum Akışı Modu:** `Sıcak Fırsatlar` / `*` şablonuyla kural başlatıldıktan sonra açılan tüm yeni Donanım Arşivi konularını anlık bildirir
- **Çoklu AI Doğrulama & Satıcı İtibar Analizi**
  - **Gemini**, **Mistral**, **Groq**, **Cerebras** ve **OpenRouter** otomatik yedekleme zinciri
  - Aksesuar/yedek parça eleme (telefon kılıfı/cam/kablo, oyuncu koltuğu ayağı/tekerleği/amortisörü/mekanizması vb. — Türkçe `ı`/`İ` uyumlu)
  - İthalatçı garantili veya belirsiz/düşük puanlı satıcıları eleme
  - En düşük fiyat bandındaki en yüksek itibar puanlı satıcıyı seçip karşılaştırma özeti çıkarma
- **WhatsApp Bildirimleri (GreenAPI)**
  - Birden fazla WhatsApp numarası ekleme ve kural bazlı numara atama
  - Aynı veya daha pahalı teklifleri tekrar göndermeyen mükerrer bildirim koruması
- **Koyu Mod Yönetim Paneli (`web/`)**
  - Linear ve Vercel tarzı karanlık tema (Next.js App Router + Tailwind CSS)
  - Şifre korumalı admin girişi (`ADMIN_PASSWORD`)
  - WhatsApp numarası ekleme/düzenleme/silme, takip kuralı oluşturma/düzenleme/açma-kapatma/silme ve yakalanan fırsat kartları
  - 5 dakikalık otomatik panel yenileme

---

## Mimari Akış

```mermaid
flowchart LR
    U[Kullanıcı] --> W[Next.js Web Paneli]
    W --> DB[(Supabase Postgres)]
    C[GitHub Actions / cron-job.org] --> B[Python Scraper Bot]
    DB --> B
    B --> S[Akakçe / Amazon / Trendyol / N11 / DA / DH]
    B --> AI[Gemini / Mistral / Groq / Cerebras / OpenRouter]
    B --> DB
    B --> WA[GreenAPI WhatsApp]
    WA --> U
```

---

## Proje Yapısı

```text
.
├── .github/workflows/bot.yml   # Otomatik çalışan scraper iş akışı (15 dk cron + pip/Playwright cache)
├── bot/
│   ├── .env.example            # Bot ortam değişkenleri şablonu
│   ├── requirements.txt        # Python bağımlılıkları
│   └── scraper.py              # Scraper, AI doğrulama, URL çözümleme ve WhatsApp bildirici
├── web/
│   ├── .env.local.example      # Web paneli ortam değişkenleri şablonu
│   ├── app/                    # Next.js App Router sayfaları ve API rotaları
│   ├── components/             # LoginForm ve Dashboard bileşenleri
│   ├── lib/                    # Auth, tipler ve Supabase istemcileri
│   └── supabase/schema.sql     # Supabase veritabanı şeması ve RLS politikaları
├── LICENSE                     # MIT Lisansı
└── README.md
```

---

## Kurulum Rehberi

### 1. Depoyu Fork'layın veya Klonlayın

```bash
git clone https://github.com/UQHalavLd/scraperwp.git
cd scraperwp
```

### 2. Supabase Veritabanını Oluşturun

1. [Supabase](https://supabase.com) üzerinde ücretsiz bir proje açın.
2. **SQL Editor** ekranında [`web/supabase/schema.sql`](web/supabase/schema.sql) dosyasının içeriğini yapıştırıp çalıştırın.
3. Proje ayarlarından (**Settings → API Keys**) şu değerleri not alın:
   - Project URL (`NEXT_PUBLIC_SUPABASE_URL` / `SUPABASE_URL`)
   - Publishable / Anon Key (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`)
   - Service Role Key (`SUPABASE_SERVICE_KEY` — **yalnızca bot için, gizli tutun**)

### 3. GreenAPI ile WhatsApp Bağlayın

1. [GreenAPI](https://green-api.com) panelinden bir WhatsApp instance oluşturun ve QR kod ile telefonunuzu bağlayın (`authorized` durumunda olmalı).
2. `idInstance` (`GREEN_ID`) ve `apiTokenInstance` (`GREEN_TOKEN`) değerlerini kopyalayın.
3. *(İsteğe bağlı)* Farklı bir API endpoint kullanıyorsanız `GREEN_API_URL` tanımlayın; tanımlanmazsa `GREEN_ID`'nin ilk 4 hanesinden otomatik oluşturulur.

### 4. Ücretsiz AI API Anahtarı Alın

Aşağıdaki sağlayıcılardan **en az birini** tanımlamanız yeterlidir (birden fazla eklerseniz kota dolduğunda otomatik olarak diğerine geçer):

- **Mistral:** [console.mistral.ai](https://console.mistral.ai) (`MISTRALAI`)
- **Groq:** [console.groq.com](https://console.groq.com) (`GROQ`)
- **Google Gemini:** [aistudio.google.com](https://aistudio.google.com) (`GEMINI_API_KEY`)
- **OpenRouter:** [openrouter.ai](https://openrouter.ai) (`OPENROUTER_API_KEY`)
- **Cerebras:** [cloud.cerebras.ai](https://cloud.cerebras.ai) (`CEREBRAS_API_KEY`)

### 5. GitHub Secrets / Environment (`.env`) Ayarları

Fork'ladığınız depoda **Settings → Environments → `.env`** (oluşturun) veya **Settings → Secrets and variables → Actions** altına aşağıdaki secret'ları ekleyin:

| Secret Adı | Zorunlu | Açıklama |
| --- | :---: | --- |
| `SUPABASE_URL` | Evet | Supabase proje URL'si |
| `SUPABASE_SERVICE_KEY` | Evet | Supabase `service_role` anahtarı |
| `GREEN_ID` | Evet | GreenAPI instance ID |
| `GREEN_TOKEN` | Evet | GreenAPI API token |
| `GREEN_API_URL` | Hayır | Özel GreenAPI endpoint (opsiyonel) |
| `MISTRALAI` | En az 1 AI | Mistral API anahtarı (`MISTRAL_API_KEY` de kabul edilir) |
| `GROQ` | En az 1 AI | Groq API anahtarı (`GROQ_API_KEY` de kabul edilir) |
| `GEMINI_API_KEY` | En az 1 AI | Google Gemini API anahtarı |
| `OPENROUTER_API_KEY` | En az 1 AI | OpenRouter API anahtarı |
| `CEREBRAS_API_KEY` | En az 1 AI | Cerebras API anahtarı |

### 6. Web Panelini Çalıştırın (Vercel veya Yerel)

**Vercel ile dağıtım:**
- Yeni proje oluşturup bu repoyu bağlayın.
- **Root Directory** olarak `web` klasörünü seçin.
- Ortam değişkenlerini (`Environment Variables`) ekleyin:
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  - `ADMIN_PASSWORD` *(zorunlu — güçlü bir şifre belirleyin)*
  - `SESSION_SECRET` *(önerilen — rastgele uzun bir metin)*

**Yerel çalıştırma:**

```bash
cd web
cp .env.local.example .env.local
# .env.local dosyasını kendi değerlerinizle doldurun
npm install
npm run dev
```

Botu yerelde test etmek için [`bot/.env.example`](bot/.env.example) değerlerini dışa aktarıp çalıştırabilirsiniz:

```bash
pip install -r bot/requirements.txt
playwright install chromium
python bot/scraper.py
```

### 7. (İsteğe Bağlı) `cron-job.org` ile Dakikasında Tetikleme

GitHub Actions'ın yerleşik `schedule` zamanlayıcısı yoğun saatlerde gecikebilir. Her 15 dakikada bir tam zamanında çalıştırmak için ücretsiz [cron-job.org](https://cron-job.org) kullanabilirsiniz:

1. GitHub'da **Settings → Developer settings → Personal access tokens → Fine-grained tokens** üzerinden yalnızca bu repoya **Actions: Read and write** yetkili bir token oluşturun.
2. `cron-job.org` üzerinde yeni görev ekleyin:
   - **URL:** `https://api.github.com/repos/KULLANICI_ADINIZ/REPO_ADINIZ/actions/workflows/bot.yml/dispatches`
   - **Method:** `POST`
   - **Schedule:** Every `15` minutes
   - **Headers:**
     - `Authorization`: `Bearer GITHUB_TOKENINIZ`
     - `Accept`: `application/vnd.github+json`
     - `User-Agent`: `cron-job-trigger`
   - **Body:** `{"ref":"main"}`

> **Not:** Public depolarda GitHub Actions dakikaları ücretsiz ve sınırsızdır. Tüm gizli anahtarlarınız GitHub Secrets içinde saklanır ve dışarıdan görüntülenemez.

---

## Uyarı & Lisans

Bu proje kişisel fiyat takibi ve eğitim amaçlı geliştirilmiştir. Veri çektiğiniz platformların kullanım koşullarına ve hız sınırlarına saygılı kullanın.

[MIT Lisansı](LICENSE) kapsamında açık kaynak olarak sunulmaktadır.
