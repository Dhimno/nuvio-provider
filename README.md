# Nuvio SubIndo (`nuvio-provider`)

Koleksi provider webstream **Bahasa Indonesia (Sub Indo)** untuk aplikasi **Nuvio** (Mobile, TV, Desktop) maupun **Stremio**. Mendukung **dua mode instalasi** dari satu repository:

1. **Mode Plugin Repository (Direkomendasikan)** — langsung pakai via GitHub Raw URL di **Nuvio → Settings → Plugins** (tanpa perlu server).
2. **Mode HTTP Addon (Stremio / Nuvio Addon)** — jalankan secara lokal atau deploy ke Vercel untuk **Nuvio → Settings → Addons** (PlayStore / TV / Stremio).

---

## Daftar Provider

| Provider | Konten | Sumber Stream | Dukungan Subtitle Indonesia |
| :--- | :--- | :--- | :--- |
| **LK21 & NontonDrama** (`lk21`) | Film & Serial TV | PlayCDN HLS (`.m3u8`), HydraX / Abyss MP4 | Hardsub Indo + Soft Sub ID (Abyss & OpenSubtitles v3) |
| **PusatFilm21** (`pusatfilm`) | Film & Serial TV | KotakAjaib → HydraX / Abyss MP4 | Soft Sub ID (Abyss & OpenSubtitles v3) |
| **DutaMovie21** (`dutamovie`) | Film & Serial TV | Abyss MP4 + Earnvids HLS (Mirror Dinamis) | Hardsub / Soft Sub ID (Abyss & OpenSubtitles v3) |
| **Savefilm21** (`savefilm`) | Film & Serial TV | Abyss MP4 + Earnvids HLS (Mirror Dinamis) | Hardsub / Soft Sub ID (Abyss & OpenSubtitles v3) |
| **Ngefilm21** (`ngefilm`) | Film & Serial TV | Abyss MP4 + Earnvids HLS (Mirror Dinamis) | Hardsub / Soft Sub ID (Abyss & OpenSubtitles v3) |
| **Indomax21** (`indomax`) | Film & Serial TV | Abyss MP4 + Smoothpre HLS (Mirror Dinamis) | Hardsub / Soft Sub ID (Abyss & OpenSubtitles v3) |
| **BlurayUFR** (`blurayufr`) | Film & Serial TV (BluRay/WEB-DL) | Abyss MP4 | Soft Sub ID (Abyss & OpenSubtitles v3) |
| **LayarAsia** (`layarasia`) | Drakor, Drachin, Drama & Film Asia | Abyss / HydraX MP4, Byse AES-GCM HLS | Hardsub / Soft Sub ID (Abyss & OpenSubtitles v3) |
| **IDLIX** (`idlix`) | Film & Serial TV | Mirror dinamis (`idlixian.com`) → Majorplay HLS | Soft Sub ID (IDLIX Redeem & OpenSubtitles v3) |
| **Kuramanime** (`kuramanime`) | Anime TV & Movie | KuramaDrive MP4 (`360p`–`720p`+) | Hardsub Bahasa Indonesia |
| **Otakudesu** (`otakudesu`) | Anime TV & Movie | DesuStream → PixelDrain & KrakenFiles MP4 | Hardsub Bahasa Indonesia |
| **Samehadaku** (`samehadaku`) | Anime TV & Movie | Blogger Direct MP4 (`googlevideo`) + PixelDrain MP4 (`samehadaku.li`) | Hardsub Bahasa Indonesia |
| **Oploverz** (`oploverz`) | Anime TV & Movie | Blogger Direct MP4 + PixelDrain MP4 | Hardsub Bahasa Indonesia |
| **AnimeIndo** (`animeindo`) | Anime TV & Movie (termasuk Naruto Shippuden & Detective Conan) | B-Tube / Blogger, YourUpload, MP4Upload Direct MP4 | Hardsub Bahasa Indonesia |
| **AnimeSail** (`animesail`) | Arsip Anime TV & Movie Lengkap (Naruto 1–220, Shippuden 1–500, Detective Conan 1–1224+) | MP4Upload Direct MP4, Abyss MP4, KrakenFiles MP4 | Hardsub Bahasa Indonesia |
| **Sokuja** (`sokuja`) | Anime TV & Movie | Direct MP4 (`480p`–`1080p`) | Hardsub Bahasa Indonesia |
| **Anichin** (`anichin`) | Donghua & Anime | DTube HLS, Dailymotion HLS, OK.ru, Abyss MP4 | Hardsub Bahasa Indonesia |
| **Donghub** (`donghub`) | Donghua & Anime | Dailymotion HLS, DTube HLS, Morencius HLS | Hardsub Bahasa Indonesia |
| **CA3D** (`ca3d`) | Donghua 3D & Anime | Dailymotion HLS, DTube HLS, OK.ru, Google Drive | Hardsub Bahasa Indonesia |
| **YunshanID** (`yunshanid`) | Donghua | Direct CDN Stream + Google Drive (`1080p`) | Hardsub Bahasa Indonesia |
| **TokusatsuIndo** (`tokusatsuindo`) | Tokusatsu (Kamen Rider, Sentai, Ultraman) | Direct MP4 Proxy + Google Drive | Hardsub Bahasa Indonesia |

---

## Cara Instalasi di Nuvio

### Opsi 1: Mode Plugin Repository (Paling Praktis, Tanpa Server)

1. Buka aplikasi **Nuvio** di HP / Tablet / TV / Desktop.
2. Masuk ke menu **Settings → Plugins** (atau *Scraper Repositories*).
3. Pilih **Add Repository** dan tempel URL berikut:
   ```text
   https://raw.githubusercontent.com/Dhimno/nuvio-provider/main/manifest.json
   ```
4. Tekan **Refresh / Save**, lalu aktifkan provider yang ingin digunakan (Film & Series, Drama Asia, Anime, Donghua, atau Tokusatsu).
5. Buka film, serial, drama Asia, atau anime apa saja — stream ber-subtitle Indonesia akan langsung muncul.

> **Tips Subtitle Indonesia:** Jika player Nuvio belum otomatis memilih subtitle Indonesia, buka ikon **Subtitle (CC)** di player dan pilih track **Indonesian** (atau atur *Preferred Subtitle Language* ke **Indonesian** di **Settings → Playback**).

---

### Opsi 2: Mode HTTP Addon (Untuk Nuvio PlayStore / TV / Stremio)

Jika perangkat kamu memakai **Nuvio versi PlayStore** (yang hanya mendukung Stremio Addon URL) atau ingin memakainya di **Stremio**:

#### A. Jalankan di Jaringan Lokal
```bash
git clone https://github.com/Dhimno/nuvio-provider.git
cd nuvio-provider
npm install
npm run serve
```
Terminal akan menampilkan URL lokal, misalnya:
```text
http://192.168.1.10:3000/stremio/manifest.json
```
Buka **Nuvio → Settings → Addons → Add Addon** (atau Stremio Addons) lalu masukkan URL tersebut.

#### B. Deploy Gratis ke Vercel
1. Fork / import repository `https://github.com/Dhimno/nuvio-provider` di [Vercel](https://vercel.com) (sudah dilengkapi [`vercel.json`](vercel.json)).
2. Setelah deploy selesai, pasang URL berikut di **Settings → Addons**:
   ```text
   https://<domain-vercel-kamu>.vercel.app/stremio/manifest.json
   ```

Untuk memilih provider tertentu saja lewat URL addon, tambahkan filter `providers=`:
```text
https://<domain>/stremio/providers=lk21,pusatfilm,layarasia/manifest.json
```

---

## Pengaturan Opsional per Provider

Di menu **Settings** masing-masing plugin pada Nuvio, tersedia opsi tambahan:
- **Custom Mirror URL**: Isi jika domain utama provider terblokir ISP atau berpindah alamat.
- **Lampirkan Soft Subtitle Indonesia (OpenSubtitles)**: Aktif secara default untuk `lk21`, `pusatfilm`, `layarasia`, dan `idlix`.
- **IDLIX Cloudflare (`cf_clearance` + `User-Agent`)**: Situs IDLIX saat ini menerapkan proteksi Cloudflare Turnstile. Jika permintaan langsung terkena blokir `403`, kamu dapat menempelkan cookie `cf_clearance` dan `User-Agent` browser di pengaturan provider `IDLIX`.

---

## Development & Testing

```bash
# Install dependencies
npm install

# Build ulang src/ -> providers/ (ES2016 untuk Hermes/QuickJS)
npm run build

# Jalankan unit test, live scraping test, dan HTTP server test
npm test

# Jalankan server lokal (Plugin Repo + Stremio Addon + Dashboard)
npm run serve
```
