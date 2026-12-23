# Elemental Sandbox RPG — Mimari Karar Günlüğü (ADR)

## ADR-01: Blok Başına Sprite Yerine TypedArray Dünya + 30 RT Chunk Havuzu
- **Bağlam**: `1600×384` boyutundaki bir dünyada 614.400 karo bulunur; blok başına Phaser Sprite veya JS nesnesi oluşturmak bellek ve GC yükünü katlar.
- **Karar**: Dünya `Uint16Array` (`blocks`, `walls`) ve `Uint8Array` (`lightMap`, `biomeMap`, `fogMap`) dizilerinde saklanır; çizim sabit **30** adet `32×32` `RenderTexture` havuzu (`ChunkPool`) ve kare başına en fazla **2 kirli chunk** bütçesiyle yapılır.
- **Sonuç**: Karo başına sabit 7 bayt bellek ve kazı/inşa/ışık güncellemelerinde sarsıntısız kare süresi.

## ADR-02: Phaser `noAudio: true` + Bağımsız Web Audio `SoundEngine`
- **Bağlam**: Phaser 3 dahili `SoundManager`, harici ses dosyaları olmadığında veya headless/strict tarayıcı politikalarında otomatik oynatma uyarıları ve StrictMode yıkım hataları üretebilir.
- **Karar**: `PhaserHost.tsx` içinde `audio: { noAudio: true }` kalıcı olarak korunur. Faz 8.3'te tamamen bağımsız, harici dosya gerektirmeyen bir Web Audio API sentezleyicisi (`src/audio/SoundEngine.ts`) oluşturuldu.
- **Sonuç**: İlk kullanıcı etkileşiminde sıfır uyarıyla açılan, Node.js testlerinde sessiz no-op davranan ve StrictMode temizliğinde tüm zamanlayıcı/dinleyicileri sıfırlayan tam prosedürel ses hattı.

## ADR-03: Tek Yeniden Kullanılabilir `BossEntity`
- **Bağlam**: Oyunda 4 Element Bossu, 5 Aşamalı Final Boss ve 4 Kadim Yankı Bossu vardır; ancak aynı anda yalnızca tek bir boss karşılaşması aktiftir.
- **Karar**: Her boss türü için ayrı sahne objeleri üretmek yerine, tek bir `BossEntity` örneği aktif boss tanımına göre yapılandırılır ve yenilgi/despawn sonrası yeniden kullanılır.
- **Sonuç**: Sıfır boss bellek sızıntısı ve tek tip sağlık çubuğu (`BossBar`) / yapay zekâ entegrasyonu.

## ADR-04: Tek `Phaser.GameObjects.Graphics` ile 96 Kapasiteli `ParticlePool`
- **Bağlam**: Parçacık başına sprite/emitter oluşturmak hızlı madencilik ve boss savaşlarında GC duraksamalarına yol açabilir.
- **Karar**: Sabit 96 yuvalı düz tip dizi (`particleLogic.ts`) ve tek bir Phaser `Graphics` nesnesi (depth 29) kullanılır; havuz dolduğunda en eski parçacık yuvası devralınır (`eviction`).
- **Sonuç**: Maksimum 96 aktif parçacıkta sıfır çalışma zamanı obje tahsisi.

## ADR-05: Deterministik Dünya + Delta-Tabanlı IndexedDB Kayıt
- **Bağlam**: Yüz binlerce karoyu her 30 saniyelik otomatik kayıtta ham olarak diske yazmak yavaş ve yer israfıdır.
- **Karar**: `WorldGenerator` ve `DungeonGenerator` deterministiktir; kayıt yalnızca `seed` ile oyuncunun yaptığı değişiklikleri (`WorldDeltaTracker` RLE delta) ve RLE `fogMap` verisini saklar.
- **Sonuç**: Milisaniyeler içinde tamamlanan 30 sn otomatik kayıt ve hafif JSON yedekleri.

## ADR-06: React Yalnızca Arayüz, İletişim Throttled `UISnapshot` + `EventBus`
- **Bağlam**: 60 FPS oyun döngüsünden her karede React `setState` çağırmak CPU bütçesini tüketir.
- **Karar**: Oyun mantığı %100 Phaser içinde çalışır; React yalnızca ≤4 Hz `UISnapshot` güncellemeleri ve açık `EventBus` komutlarıyla HUD/modalları çizer.
- **Sonuç**: Zengin arayüz (harita, envanter, zanaat, koleksiyon, görev, NPC, ayarlar, yardım) oyun döngüsünü yavaşlatmadan çalışır.

## ADR-07: Köşe Çapalı HUD Ölçeklendirme (`85%–115%`) ve Tek Satır Üst HUD
- **Bağlam**: Farklı ekran çözünürlüklerinde HUD okunabilirliğini korumak, aynı zamanda üst-sağ araç çubuğunda butonların alt satıra taşmasını önlemek gerekir.
- **Karar**: HUD köşe panelleri kendi köşelerine (`origin-top-left`, `origin-top-right`, `origin-bottom`) sabitlenmiş CSS `scale` ile ölçeklenir ve üst-sağ yardımcı düğmeler (`Ses`, `Yardım`, `Duraklat`) kompakt tek satırda tutulur.
- **Sonuç**: Tüm ölçek değerlerinde çakışmasız, keskin arayüz yerleşimi.
