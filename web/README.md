# Fırsat Paneli (Web)

Bu klasör, Fırsat Paneli & İndirim Avcısı Botu'nun koyu mod Next.js (App Router) yönetim arayüzünü içerir. Detaylı kurulum ve GitHub Actions bot ayarları için ana [README.md](../README.md) dosyasına bakın.

## Yerel Çalıştırma

```bash
cp .env.local.example .env.local
# .env.local dosyasını kendi Supabase ve ADMIN_PASSWORD değerlerinizle doldurun
npm install
npm run dev
```

## Ortam Değişkenleri

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (veya `NEXT_PUBLIC_SUPABASE_ANON_KEY`)
- `ADMIN_PASSWORD` *(zorunlu)*
- `SESSION_SECRET` *(önerilen)*
