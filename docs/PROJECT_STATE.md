# Elemental Sandbox RPG — Proje Durumu (`v4.8.1`)

- **Sürüm**: `4.8.1` (`GAME_VERSION = '4.8.1'`, `CURRENT_SCHEMA_VERSION = 1`, `WORLD_GEN_VERSION = 10`, `CURRENT_DUNGEON_VERSION = 5`)
- **Durum**: Tüm çekirdek fazlar (**Faz 1.1 → Faz 8.3**), **v4.0.0 FINAL**, **v4.0.1 – v4.8.0** ve **v4.8.1 (4×3 Birleşik Boss PNG Sprite Sheet & Satır-2 Özel Saldırı VFX Motoru)** tamamlandı:
  1. **Birleşik 4×3 Boss PNG Manifesti (`src/systems/BossSpriteManifest.ts`, `public/assets/bosses/.gitkeep`)**:
     - Mevcut 15 boss ID'sinin tamamı (`earth_guardian` / Yeraltı Solucanı ve `lord_of_ancient_balance` / Göksel Çin Ejderhası dâhil) standart **4 sütun × 3 satır (`cols: 4, rows: 3`, `12` kare)** düzenine geçirildi:
       - **Satır 0 (`0..3`)**: Standart bosslarda `idle/move`; segmentli bosslarda `0: Baş`, `1: Kalın Gövde`, `2: İnce Gövde`, `3: Kuyruk`.
       - **Satır 1 (`4..7`)**: Standart bosslarda `attack` (Kozmik Hiçlik Gözcüsü için Faz 2 döngüsü); segmentli bosslarda çıkış/dalış pozları.
       - **Satır 2 (`8..11`)**: Her bossun kendine özel **4 saldırı VFX / mermi / alan efekti sprite'ı** (`8`: mermi, `9`: dalga/kesik/alternatif mermi, `10`: sütun/diken, `11`: patlama/nova/şok).
  2. **Akıllı 4×3 PNG Yükleyici & Satır-2 Merkez Hizalayıcı (`src/systems/bossSpriteSheetLogic.ts`, `src/systems/BossSpriteSheetLoader.ts`)**:
     - `normalizeSpriteSheetPixels` içinde Satır 2 (`row === 2`) kareleri `bottom`-çapalı bosslarda dahi daima **merkez-merkez (`center`)** hizalanır; böylece mermiler ve patlamalar yalpalama olmadan tam görsel merkezden döner/ölçeklenir.
     - `BossSpriteSheetLoader.resolveVfxSprite(bossId, role, targetDisplayPx, scene?, variantIndex?)` ile opak dar çerçeveye (`contentWidth/contentHeight`) göre hassas ölçekli Satır-2 VFX karesi döndürülür; PNG veya Satır 2 boşsa `null` dönerek prosedürel VFX'e sessizce düşülür.
  3. **Boss Mermi & Alan Efektlerine Satır-2 PNG Entegrasyonu (`src/game/entities/BossVfxFactory.ts`, `src/game/entities/ProjectilePool.ts`, `src/game/entities/projectileLogic.ts`, `src/game/entities/BossEntity.ts`, `src/game/GameScene.ts`)**:
     - `GameScene.ts` içindeki boss mermi çağrıcıları, aktif bossun Satır-2 PNG sprite'ı yüklüyse `ProjectilePool` üzerinden doğrudan o bossun özel PNG mermisini uçuş açısına döndürerek (`flipY` sola gidişte ters dönme engeliyle) fırlatır.
     - `BossVfxFactory` sabit `36` sprite'lık havuzla (`customVfxPool`) yıldırım arkı, hilal kesiği, kristal/kaya/kök sütunu ve patlama halkası efektlerinde aktif bossun Satır-2 PNG sprite'larını kısa ölçek+solma animasyonuyla oynatır; despawn/reset anında %100 temizlenir.
  4. **Korunan Değişmezler**:
     - Mevcut 15 boss ID'si, boss AI/saldırı mekanikleri, Terraria temas hasarı, 360° mobil kazma/nişan joystick'i, sadeleştirilmiş HUD ve 5 RPG menüsü, eski `v0.3.3 – v4.8.0` kayıt uyumluluğu, `WorldGenerator v2..v10` / `DungeonGenerator v1..v5` checksum'ları ve `PhaserHost.tsx` `audio: { noAudio: true }` ayarı eksiksiz korundu.
- **Testler**: **668 / 668** birim testi başarılı (`node:test`, `27` paket), `npx tsc --noEmit`, `npm run lint` ve `vite build` **0 hata**.

---

## 1. Temel Mimari Değişmezler (Doğrulanmış)
- **Tek Oyun Döngüsü**: Yalnızca `Phaser.Scene.update()` çalışır; ikinci `requestAnimationFrame` yoktur.
- **Fizik & Çarpışma Koruması**: `14×40` oyuncu, `34×44` boss temel gövdesi, Terraria temas hasarı (`Baş 1.35x`, `Gövde 1.0x`, `Kuyruk 0.8x`, `650ms` i-frame), Terraria mobil 360° kazma/nişan joystick'i ve tüm düşman çarpışma kutuları korunmuştur.
- **React Görev Ayrımı & StrictMode**: React yalnızca throttled `<= 4 Hz` `UISnapshot` ve `EventBus` üzerinden çalışır; `PhaserHost.tsx` temizlikte `game.destroy(true)` çağırır (`audio: { noAudio: true }`).
- **Sabit Bellek Havuzları**:
  - `ChunkPool`: `30` RT · `DroppedItemPool`: `128` · `ProjectilePool`: `64` · `MinionPool`: `4` (aktif `1–4`) · `EnemyPool`: `24` · `NPCPool`: `8` · `AnimalPool`: `12`
  - `ParticlePool`: `96` · `CombatVfxPool`: `32` · `FloatingTextPool`: `24` · `BossEntity`: `1` (`BossSpriteSheetLoader` 4×3 16-bit PNG sprite sheet & Satır-2 VFX motoru + sessiz `BossRigRenderer` / `BossVfxFactory` (`36` VFX sprite havuzu) fallback)
- **Deterministik Dünya & Eski Kayıt Uyumluluğu**: `WorldGenerator` (`v2..v10`) ve `DungeonGenerator` (`v1..v5`) checksum'ları bit-birebir doğrulanmıştır; `progressionIntegrityLogic` **0 soft-lock** kanıtlar; `16 × 3/3 = 48` zırh seti + `1` bağımsız `helmet_miner_lamp`, `15` boss, `65` düşman (`6` Zindan Mini-Bossu dâhil), `28` canavar nadir ganimeti, `12` üretilemeyen zindan kalıntısı, `7` biyom iksiri ve `32` başarım bütünlüğü korunur.
- **PWA & Sıfır Harici Varlık**: Tüm PWA manifestleri, PNG/SVG ikonları, özel boss PNG varlıkları (`./assets/bosses/`) ve Service Worker (`elemental-rpg-v4.8.1`) tamamen yereldir; harici URL/CDN yoktur.
