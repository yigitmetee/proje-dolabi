# YT Grab

Açık olan YouTube videosunu tek tıkla **MP4** (video) ya da **MP3** (ses) olarak bilgisayarına indiren Chrome eklentisi.

## Nasıl çalışıyor?

İki parçadan oluşur:

```
Chrome eklentisi (extension/)  ──►  Yerel köprü (bridge/server.py)  ──►  yt-dlp + ffmpeg  ──►  İndirilenler klasörü
   video linkini gönderir            127.0.0.1:17420'de dinler          indirir, birleştirir
```

- **Eklenti** sadece açık sekmedeki YouTube linkini alır ve köprüye gönderir; indirmeyi kendisi yapmaz.
- **Köprü** senin bilgisayarında çalışan küçük bir Python programıdır. İşi **yt-dlp** (indirme) ve **ffmpeg** (video ile sesi birleştirme, MP3'e çevirme) yapar.
- Köprü yalnızca bu bilgisayardan (`127.0.0.1`) ve Chrome eklentilerinden gelen istekleri kabul eder; internetten erişilemez.
- Dosyalar **İndirilenler** (`Downloads`) klasörüne kaydedilir.

## Kurulum (Windows, bir kerelik)

### 1. Python

[python.org/downloads](https://www.python.org/downloads/) adresinden Python 3'ü kur. Kurulumun ilk ekranında **"Add python.exe to PATH"** kutusunu işaretle. (Microsoft Store'daki Python da çalışır.)

Kontrol: Komut İstemi'ni (`cmd`) aç ve yaz:

```
python --version
```

### 2. yt-dlp ve ffmpeg

Komut İstemi'nde:

```
winget install yt-dlp.yt-dlp
winget install Gyan.FFmpeg
```

Kurulum bitince **Komut İstemi'ni kapatıp yeniden aç** (PATH ancak böyle yenilenir) ve kontrol et:

```
yt-dlp --version
ffmpeg -version
```

> `winget` yoksa: `pip install -U yt-dlp` ile yt-dlp'yi kurabilirsin; ffmpeg için [ffmpeg.org](https://ffmpeg.org/download.html) adresindeki Windows sürümünü indirip `bin` klasörünü PATH'e eklemen gerekir.

### 3. Eklentiyi Chrome'a ekle

1. `chrome://extensions` sayfasını aç.
2. Sağ üstten **Geliştirici modu**'nu aç.
3. **Paketlenmemiş öğe yükle** → `yt-grab/extension` klasörünü seç.

### 4. Köprüyü başlat

`yt-grab/bridge` klasöründe:

- **`start_silent.vbs`** → çift tıkla. Köprü pencere açmadan arka planda çalışır. Günlük kullanım için bu.
- **`start_visible.bat`** → köprüyü görünür bir pencerede başlatır. Bir şey ters gidiyorsa hata mesajlarını burada görürsün.

### 5. (İsteğe bağlı) Bilgisayar açılınca otomatik başlasın

1. `Win + R` → `shell:startup` yaz → Enter. Başlangıç klasörü açılır.
2. `start_silent.vbs` dosyasına sağ tıkla → **Kısayol oluştur**, oluşan kısayolu bu klasöre taşı.

## Kullanım

1. YouTube'da bir video aç.
2. Araç çubuğundaki **YT Grab** simgesine tıkla.
3. **MP4** ya da **MP3** seç; MP4 için kaliteyi (en iyi, 1080p, 720p, 480p) belirle.
4. İndir'e bas. İlerleme pencerede görünür; bitince dosya İndirilenler klasöründe.

## Sorun giderme

| Mesaj | Ne yapmalı? |
|---|---|
| **Köprü kapalı / köprü çalışmıyor** | `bridge/start_silent.vbs` dosyasını çalıştır. Hâlâ olmuyorsa `start_visible.bat` ile başlatıp penceredeki hatayı oku. |
| **yt-dlp bulunamadı** / **ffmpeg bulunamadı** | 2. adımı yap; kurduktan sonra köprüyü kapatıp yeniden başlat (gerekirse bilgisayarı yeniden başlat). |
| İndirme bir anda çalışmayı bıraktı | YouTube sık sık değişiyor; yt-dlp'yi güncelle: `winget upgrade yt-dlp.yt-dlp` (ya da `pip install -U yt-dlp`). |
| Köprü penceresinde "address already in use" | Köprü zaten çalışıyor; ikinci kez başlatmaya gerek yok. |

## Not

Kişisel kullanım içindir. Sadece indirme hakkın olan içerikleri indir (kendi videoların, izin verilmiş ya da serbest lisanslı içerikler) ve YouTube'un kullanım koşullarını göz önünde bulundur.
