# Elemental Sandbox RPG (`v4.0.0`) — Yayınlama & PWA Kurulum Rehberi

Bu rehber, **Elemental Sandbox RPG v4.0.0** oyununu ücretsiz ve tek linkle canlıya alman, telefon/masaüstüne tam ekran uygulama (PWA) olarak kurman ve kayıtlı dünyalarını cihazlar arasında güvenle taşıman için adım adım hazırlanmıştır.

---

## 1. En Hızlı Yol: AI Studio Publish (Tek Tık)

1. Google AI Studio Build arayüzünde sağ üstteki **Share / Publish** düğmesine tıkla.
2. Yayın ayarlarını onaylayarak uygulamanın herkese açık paylaşım bağlantısını oluştur.
3. Oluşan bağlantıyı bilgisayar veya telefon tarayıcısından açtığında oyun doğrudan yüklenir ve kayıtların cihaz içi **IndexedDB** üzerinde saklanır.

---

## 2. Ücretsiz ve Kalıcı Tek Link: GitHub + Vercel veya Netlify

Oyun tamamen istemci tarafında (`React + Phaser 3 + Vite`) çalıştığı için sunucu maliyeti olmadan ücretsiz statik barındırmada çalışır.

### Adım 1: Projeyi GitHub'a Gönder
1. AI Studio'dan projeyi GitHub depona aktar veya yerel bilgisayarına indirip bir GitHub deposuna yükle.
2. Üretim derlemesini yerel olarak doğrulamak istersen:
   ```bash
   npm install
   npm run build
   ```
   Bu komut `dist/` klasörünü oluşturur; `manifest.webmanifest`, `sw.js`, `icon-192.svg` ve `icon-512.svg` dosyaları otomatik olarak `dist/` içine kopyalanır.

### Adım 2A: Vercel ile Yayınlama (Önerilen)
1. [vercel.com](https://vercel.com) hesabınla giriş yap ve **Add New → Project** seç.
2. GitHub deponu bağla.
3. Derleme ayarlarını doğrula (Vercel genelde otomatik algılar):
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
4. **Deploy** düğmesine bas. 1 dakika içinde `https://proje-adin.vercel.app` tek linkin hazır olur (otomatik HTTPS sayesinde PWA ve Service Worker anında devreye girer).

### Adım 2B: Netlify ile Yayınlama
1. [netlify.com](https://www.netlify.com) üzerinde **Add new site → Import an existing project** seç.
2. GitHub deponu seç ve şu ayarları gir:
   - **Build command**: `npm run build`
   - **Publish directory**: `dist`
3. **Deploy site** butonuna tıkla. Oluşan HTTPS adresiyle masaüstü ve mobilden hemen oynanabilir.

---

## 3. Telefona & Masaüstüne Tam Ekran PWA Olarak Kurma

`v4.0.0` sürümü yerel `manifest.webmanifest`, yerel piksel sanat ikonları (`icon-192.svg`, `icon-512.svg`) ve üretim önbellekli Service Worker (`sw.js`) içerir.

### Android (Chrome / Edge)
1. Yayınladığın HTTPS oyun linkini telefonda Chrome ile aç.
2. Ana Menüde görünen **`📲 Uygulamayı Kur`** butonuna dokun (veya tarayıcı menüsünden **Uygulamayı Yükle / Ana Ekrana Ekle** seç).
3. Oyun ana ekrana uygulama simgesiyle eklenir; açıldığında adres çubuğu olmadan tam ekran yatay (`landscape`) modda ve internet koptuğunda dahi çevrimdışı çalışır.

### iPhone / iPad (iOS Safari)
1. Oyun linkini **Safari** ile aç.
2. Alt araç çubuğundaki **Paylaş (Share)** simgesine dokun.
3. Aşağı kaydırıp **Ana Ekrana Ekle (Add to Home Screen)** seçeneğine dokun ve **Ekle**'yi onayla.
4. Ana ekrandaki kristal-kılıç simgesinden açtığında tam ekran uygulama görünümünde oynanır.

### Masaüstü (Chrome / Edge)
1. Adres çubuğunun sağındaki **Uygulamayı Yükle** simgesine veya Ana Menüdeki **`📲 Uygulamayı Kur`** butonuna tıkla.
2. Oyun kendi penceresinde bağımsız masaüstü uygulaması gibi çalışır.

---

## 4. Cihazlar Arası Kayıt Taşıma (`.json` Yedekleme)

Kayıtlar tarayıcı içi **IndexedDB**'de tutulduğu için bilgisayardan telefona (veya yeni bir tarayıcıya) dünyanı taşımak çok kolaydır:

1. **Dışa Aktar**: Eski cihazda **Ana Menü → 🌍 Kayıtlı Dünyalar** (veya oyun içi **Duraklat → JSON Dışa Aktar**) ekranından **`⬇ Dışa Aktar`** butonuna basarak `.json` dosyasını indir.
2. **Aktar**: Bu `.json` dosyasını telefonuna/bilgisayarına gönder.
3. **İçe Aktar**: Yeni cihazda **Ana Menü → 🌍 Kayıtlı Dünyalar → ⬆ Kayıt İçe Aktar (.json)** düğmesine basıp dosyayı seç.
   - Çakışma koruması sayesinde mevcut dünyaların asla ezilmez.
   - Eski `v0.3.3 – v3.9.0` kayıtları da otomatik şema göçüyle sıfır veri kaybıyla açılır.
