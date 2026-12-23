# proje-dolabi — çalışma kuralları

Bu depo yigitmetee'nin kişisel projelerinin (oyunlar, uygulamalar, Chrome eklentileri) herkese açık dolabıdır.
Kullanıcı GitHub ile uğraşmak istemiyor: "github'a ekle" ya da "github'da güncelle" demesi yeterli, gerisini sen yap.

## Yapı
- `projeler/<ad>/` → projenin kaynak dosyaları. Klasör adı ASCII ve küçük harf (derevuşka → `derevuska`, batırım → `batirim`).
- `indir/<ad>.zip` → `projeler/<ad>` klasörünün tamamı, tek zip. README'deki "İndir" bağlantısı buraya gider.
- `README.md` → bölümler: **Oyunlar**, **Uygulamalar**, **Eklentiler**. Projeler alt alta (tablo yok, telefonda da düzgün görünsün diye): `### ad` → `width="640"` görsel/GIF (aç linkine bağlı) → tek paragraf Türkçe açıklama → `**[aç ↗](...)** · [indir](zip)`. Projeler arasında `<br>`.
- `assets/ekran/<ad>.jpg` → README'deki ekran görüntüsü (1200 px genişlik, JPG). `assets/gif/` → kısa oynanış GIF'leri.
- README'nin sonunda **Son güncellemeler** listesi var: her güncellemede en üste `**<proje>** · <ne değişti>` satırı ekle, en fazla 5 satır tut.
- Ek kurulum isteyen projeler (ör. `yt-grab`) kendi `projeler/<ad>/README.md` rehberine sahip; ana README oradaki rehbere bağlanır.

## Yerel klasörler (kullanıcının bilgisayarında)
- `Desktop\uygulamalar\<proje>` → Netlify'da yayınlanan HTML projeler: balast, batırım, derevuşka, dokurum, MAKAS, slovo
- `Desktop\snatris`, `Desktop\yt-grab` → Chrome eklentileri

## "github'da güncelle"
1. Değişen projenin yerel klasöründeki güncel dosyaları `projeler/<ad>/` içine kopyala.
2. `indir/<ad>.zip` dosyasını yeniden oluştur.
3. Açıklama değiştiyse README kartını güncelle; görünüm belirgin değiştiyse ekran görüntüsünü yenile. Son güncellemeler listesine satır ekle.
4. Commit mesajı: `<proje>: <ne değişti>` — kısa, sade, Türkçe; teknik ayrıntı değil, kullanıcının fark edeceği değişiklik.
5. Push et ve kullanıcıya bir iki cümleyle ne yüklendiğini söyle.

## "github'a ekle"
1. `projeler/<yeni-ad>/` oluştur, dosyaları koy, `indir/<yeni-ad>.zip` oluştur.
2. README'de doğru bölüme kart ekle (ekran görüntüsü, açıklama, Netlify linki varsa "aç ↗", zip linki).
3. Kurulum gerektiriyorsa kendi README rehberini yaz.
4. Commit + push.

## Dışarıda bırak
- Yedek klasörleri (ör. `yedek/`), kişisel yollar içeren dosyalar (`C:\Users\...`), şifre/anahtar.
- Telifli olabilecek müzik/font dosyaları (mp3, ticari fontlar): kullanıcı kendisinin ya da serbest lisanslı olduğunu söylemedikçe ekleme.
