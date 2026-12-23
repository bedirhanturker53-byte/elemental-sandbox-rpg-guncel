# Elemental Sandbox RPG — Bilinen Sınırlar & Kapsam Dışı Öğeler (`v1.0.0`)

## 1. Tarayıcı & Çalışma Zamanı Sınırları
1. **Tarayıcı Otomatik Ses Oynatma Politikası**:
   - Modern tarayıcılar ilk kullanıcı etkileşimine (tıklama veya tuşa basma) kadar `AudioContext`'i `suspended` durumunda tutar.
   - `SoundEngine`, ilk kullanıcı jestinde sesi otomatik olarak `ready` durumuna geçirir; sayfa açılışında konsol uyarısı üretmez.
2. **Prosedürel Ses Karakteri**:
   - Tüm ses efektleri (18 SFX), müzik temaları (6 tema) ve ortam katmanları (6 ortam) harici ses dosyası olmaksızın gerçek zamanlı Web Audio osilatörleri ve gürültü filtreleriyle sentezlenir; stüdyo kaydı PCM/OGG parçaları içermez.
3. **Tarayıcı Depolama Kotası (IndexedDB)**:
   - Çoklu dünya kayıtları kullanıcının yerel tarayıcı profilinde (`IndexedDB`) saklanır; gizli sekme (Incognito) oturumu kapatıldığında veya tarayıcı site verisi temizlendiğinde yerel kayıtlar silinir. Önemli dünyalar için Ayarlar/Menü üzerinden JSON yedek dışa aktarımı önerilir.
4. **HMR Devre Dışı Ortam Notu**:
   - Geliştirme kapsayıcısında HMR kapalıdır; kod değişiklikleri sonrası canlı tarayıcı incelemesi için geliştirme sunucusunun yeniden başlatılması gerekir.

---

## 2. Bilinçli Olarak v1.0.0 Kapsamı Dışında Tutulan Özellikler
- **Mevsim Döngüsü**: Gelecek `v1.1+` güncellemesi için planlanmıştır.
- **Hayvan Çiftleştirme & Yavru Sistemi**: Hayvancılık v1.0.0'da ehlileştirme, besleme ve ürün toplama kapsamındadır.
- **Oyuncu Dükkân Tezgâhı**: Ekonomi v1.0.0'da 3 yerleşim NPC'si ve Gezgin Tüccar üzerinden işler.
- **Çevrimiçi Çok Oyunculu / Bulut Senkronizasyonu**: Proje tamamen istemci taraflı ve çevrimdışı çalışacak biçimde tasarlanmıştır.
