# PAKETAT — İstanbul Motokurye

Tarayıcıda oynanan 3D motokurye oyunu (Three.js r187, kurulum gerektirmez).

## Bilgisayarında oynamak
`baslat.bat` dosyasına çift tıkla. Tarayıcıda `http://localhost:8765/` açılır.
`index.html`'e doğrudan çift tıklamak çalışmaz, çünkü tarayıcılar o şekilde 3D model yüklemeye izin vermiyor.

## Canlı adres
https://paketat-66v.pages.dev/ — güncellemek için `npm run deploy` (derler ve Cloudflare Pages'e yükler).

## Yayınlama (elle)
1. `npm run build` komutunu çalıştır. Sadece gereken dosyalar `dist/` klasörüne kopyalanır (yaklaşık 3,4 MB, sıkıştırılmış hali yaklaşık 1 MB).
   Her derlemede sürüm numarası değişir, böylece oyuncuların tarayıcısı eski dosyaları kullanmaz.
2. Cloudflare panelinde **Workers & Pages → Create → Pages → Upload assets** yolunu izle ve `dist` klasörünü sürükle.
   Netlify'da da aynı klasörü "Deploy manually" alanına bırakman yeterli.
3. `dist/_headers` dosyası önbellek kurallarını içerir; iki servis de bu dosyayı otomatik okur.

Yayın öncesi kontrol için `npm run preview` komutu `dist` klasörünü `http://localhost:8766/` adresinde açar.

## Klasörler
| Yol | İçerik |
|---|---|
| `js/` | Oyun kodu: şehir, trafik, motor, siparişler, arayüz |
| `vendor/three/` | Three.js dosyaları (`npm run vendor` ile güncellenir) |
| `assets/models/` | Optimize edilmiş araba ve yaya modelleri (yayına giden) |
| `assets/raw/` | Orijinal modeller (yayına gitmez, `npm run models` ile yeniden optimize edilir) |
| `tools/` | Sunucu, derleme ve model araçları |

## Lisanslar
- Araba ve yaya modelleri: Quaternius, CC0 (kaynak göstermek zorunlu değildir).
- Three.js: MIT lisanslı (`vendor/three/LICENSE`).
- Motor, sürücü, otobüs, dolmuş ve şehir kodla üretilmiştir.
