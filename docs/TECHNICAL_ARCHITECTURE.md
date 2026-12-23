# Elemental Sandbox RPG — Teknik Mimari (`v1.0.0`)

## 1. Teknoloji Yığını
- **UI & Kabuk**: React `19.0.1` + Tailwind CSS `4.3.3` + TypeScript (`strict: true`)
- **Oyun Motoru**: Phaser 3 (`phaser@^3.87.0`) — istemci taraflı, sunucusuz SPA
- **Derleme**: Vite `8.3.0` (`npm run build`, `npm run lint` -> `tsc --noEmit`)
- **Kalıcılık**: Tarayıcı `IndexedDB` (dünya delta kayıtları + çoklu dünya indeksi) ve `localStorage` (kullanıcı ayarları, tuş atamaları, ses/HUD ölçeği)
- **Ses Motoru**: Bağımsız Web Audio API prosedürel sentezleyici (`src/audio/SoundEngine.ts`), Phaser dahili ses sistemi `audio: { noAudio: true }` ile tamamen kapalıdır.

---

## 2. Tek Oyun Döngüsü & Görev Ayrımı

### 2.1 Phaser Tek Döngü Kuralı
- Tüm fizik, AABB karo çarpışması, yapay zekâ, düşman/hayvan/NPC/boss davranışları, mermi simülasyonu, parçacık fiziği, ışık yayılımı ve chunk çizimi yalnızca `GameScene.update(time, delta)` içinde yürütülür.
- İkinci bir `requestAnimationFrame` döngüsü yoktur.
- `SoundEngine` arka plan müzik/ortam motifleri için düşük CPU maliyetli tek bir `640 ms` `setInterval` zamanlayıcısı kullanır ve `destroy()` sırasında temizler.

### 2.2 React ↔ Phaser İletişim Köprüsü
- React hiçbir zaman her karede veya blok değişiminde yeniden render edilmez.
- İletişim yalnızca `src/core/EventBus.ts` (`TypedEventBus<AppEventMap>`) ve en fazla ~4 Hz hızla throttle edilen `UISnapshot` akışı üzerinden yürütülür (`UI_SNAPSHOT` olayı).
- Kullanıcı arayüzü aksiyonları `UI_COMMAND` olayları ile Phaser tarafına iletilir.
- `PhaserHost.tsx`, React `StrictMode` çift mount/unmount yaşam döngüsünde `game.destroy(true)` çağırarak her zaman tek bir `<canvas>` garantiler.

---

## 3. Dünya Belleği & Çizim Mimarisi

### 3.1 TypedArray Tabanlı Dünya (`src/world/WorldData.ts`)
- Blok başına JS objesi veya Phaser `Sprite` oluşturulmaz.
- Dünya boyutları (küçük/orta/büyük ön ayarları) tek boyutlu düz dizilerde tutulur:
  - `blocks: Uint16Array` (ön plan blok kimlikleri)
  - `walls: Uint16Array` (arka plan duvar kimlikleri)
  - `lightMap: Uint8Array` (bit-sıkıştırılmış gökyüzü + blok ışığı)
  - `biomeMap: Uint8Array` (her sütun/hücre biyom bilgisi)
  - `fogMap: Uint8Array` (Keşif Sisi / Fog of War bit bayrakları)

### 3.2 32×32 RenderTexture Chunk Havuzu (`src/world/ChunkPool.ts`)
- Sabit **30** adet `Phaser.GameObjects.RenderTexture` (her biri `32×32` karo = `512×512 px`) havuzda tutulur.
- Görüş alanı dışında kalan chunk'lar yok edilmeden LRU stratejisi ile yeniden atanır.
- Kare başına en fazla **2 kirli chunk** (`MAX_DIRTY_CHUNKS_PER_FRAME = 2`) yeniden çizilir; böylece kazı, inşa, meteor darbesi veya ışık güncellemesi sırasında kare hızı kararlı kalır.

---

## 4. Sabit Kapasiteli Nesne Havuzları

Tüm dinamik varlıklar sabit kapasiteli havuzlarla yönetilir (çalışma anında kontrolsüz obje/sprite artışı engellenir):

| Havuz / Varlık | Modül | Sabit Kapasite | Not |
|---|---|---|---|
| ChunkPool | `src/world/ChunkPool.ts` | `30` RenderTexture | 32×32 karo, max 2 kirli chunk/kare |
| DroppedItemPool | `src/game/entities/DroppedItemPool.ts` | `128` | Yerçekimi + manyetik toplama + birleştirme |
| ProjectilePool | `src/game/entities/ProjectilePool.ts` | `64` | Oyuncu ok/büyüleri + düşman/boss mermileri |
| EnemyPool | `src/game/entities/EnemyPool.ts` | `24` | Biyom/derinlik/olay bazlı yapay zekâ |
| NPCPool | `src/game/entities/NPCPool.ts` | `8` | 3 çekirdek yerleşim NPC + Gezgin Tüccar |
| AnimalPool | `src/game/entities/AnimalPool.ts` | `12` | Ehlileştirilebilir çiftlik hayvanları |
| ParticlePool | `src/game/entities/ParticlePool.ts` | `96` | Tek `Graphics` (depth 29), sıfır kare tahsisi |
| BossEntity | `src/game/entities/BossEntity.ts` | `1` (yeniden kullanılabilir) | 4 ana boss + Final Boss + 4 Kadim Yankı |

---

## 5. Ses & Görsel Varlık Hattı
- **Sıfır Harici URL**: Oyun tamamen çevrimdışı çalışabilir; CDN veya dış sunucu çağrısı yoktur.
- **Prosedürel Görsel Atlası (`src/assets/ProceduralAtlas.ts` + `src/assets/AssetRegistry.ts`)**: `BootScene` aşamasında bloklar, duvarlar, eşyalar, ekinler, balıklar, hayvanlar, NPC'ler, düşmanlar, boss'lar ve simgeler deterministik piksel sanatıyla bellek içi dokulara çizilir.
- **Bağımsız Web Audio Motoru (`src/audio/SoundEngine.ts` + `src/audio/soundLogic.ts`)**:
  - İlk kullanıcı etkileşiminde (tıklama/tuş) `AudioContext` tembel olarak açılır (`suspended` -> `ready`).
  - 18 prosedürel SFX, 6 öncelikli müzik teması (`Menü > Boss > Olay > Yeraltı > Gece > Gündüz`) ve 6 biyom/derinlik ortam katmanı üretir.
  - `Master`, `SFX` ve `Music` ses kanalları ile global `muted` anahtarı `SettingsManager` üzerinden kalıcı olarak saklanır.

---

## 6. Güvenilirlik & Test Edilebilirlik
- Saf oyun mantığı Phaser'dan ayrıştırılmış `*Logic.ts` modüllerinde tutulur ve `node:test` ile doğrudan Node.js üzerinde test edilir (**223 birim test**).
- `WorldGenerator.ts` ve `DungeonGenerator.ts` tohum (seed) bazlı deterministiktir; aynı tohum her zaman birebir aynı arazi ve zindan checksum'unu üretir.
- `ErrorLogger` kritik çalışma zamanı hatalarını izler; `SaveManager` + `MigrationManager` + `BackupManager` eski sürümlerden (`0.3.3`–`0.8.2`) `1.0.0` şemasına güvenli geçiş sağlar.
