# Elemental Sandbox RPG — Proje Durumu (`v4.6.4`)

- **Sürüm**: `4.6.4` (`GAME_VERSION = '4.6.4'`, `CURRENT_SCHEMA_VERSION = 1`, `WORLD_GEN_VERSION = 10`, `CURRENT_DUNGEON_VERSION = 5`)
- **Durum**: Tüm çekirdek fazlar (**Faz 1.1 → Faz 8.3**), **v4.0.0 FINAL**, **v4.0.1**, **v4.0.2**, **v4.1.0**, **v4.2.0**, **v4.2.1**, **v4.3.0**, **v4.4.0**, **v4.5.0**, **v4.6.0**, **v4.6.1**, **v4.6.2**, **v4.6.3** ve **v4.6.4 (Telefon Sağ Alt Çakışma Düzeltmesi & Tablet Üst/Alt Yerleşim İnce Ayarı)** tamamlandı:
  1. **Telefon Sağ Alt Çakışma Düzeltmesi (`src/systems/TouchLayoutManager.ts`, `src/ui/TouchControls.tsx`, `src/systems/TouchLayoutManager.test.ts`)**:
     - `modes` grubu (`Serbest`, `Kaz/Saldır`, `ATIL`) yatay düzende kesin `flex-row flex-nowrap` tek satırda ve kompakt telefon boyutuyla sabitlendi; 3 satıra sarılıp üstteki 4'lü büyü çubuğunun (`spells`) üstüne binmesi tamamen engellendi.
     - Tüm hazır profillerde (`default`, `compact_phone`, `left_handed`) `spells` yukarı çekilerek `spells` / `modes` / `actions` arasında tüm telefon ekranlarında (`667×375`, `844×390`, `852×393`) en az `12px` net boşluk sağlandı.
     - `TouchLayoutManager.loadFromStorage()` kayıtlı bir kullanıcı manuel (`custom`) sürükleme yapmadıysa eski hazır profil koordinatlarını otomatik olarak güncel v4.6.4 koordinatlarına yükseltir; `custom` düzenler bozulmadan korunur.
  2. **Tablet Üst Çubuk Taşma & Alt Kenar Boşluğu (`src/ui/HUD.tsx`, `src/ui/TouchControls.tsx`, `src/ui/TouchLayoutEditor.tsx`, `src/index.css`)**:
     - Tabletlerde (`900px–1280px` veya dokunmatik tablet) uzun masaüstü kısayol şeridi kompakt `☰ Menü` açılır çekmecesine (`🏆 Başarımlar` dâhil) alındı ve `Playtest` düğmesi `PT` olarak kısaltıldı; üst sağda `Playtest` / `Ses` / `Duraklat` butonları artık asla kesilmez veya ekran dışına taşmaz.
     - Tablet alt kenar boşlukları (`TABLET_TOUCH_INSETS.bottom = 24`, `.safe-area-bottom-tablet`, yükseltilmiş `joystick`/`actions`/`hotbar` varsayılan `y` değerleri) ile alt dokunmatik kontroller ekran kenarından ferahça ayrıldı.
  3. **v4.6.3 Özelleştirilebilir Kontrol Düzeni Editörü & 3 Kademeli HUD Korunumu**:
     - 5 gruplu sürükle-bırak düzenleyici (`joystick`, `spells`, `modes`, `actions`, `hotbar`), `%65–%115` küresel `hudScale`, katlanabilir eğitim çubuğu ve kesin `100dvh` kenar kilidi eksiksiz korunur.
- **Testler**: **618 / 618** birim testi başarılı (`node:test`, `23` paket), `npx tsc --noEmit`, `npm run lint` ve `vite build` **0 hata**.

---

## 1. Temel Mimari Değişmezler (Doğrulanmış)
- **Tek Oyun Döngüsü**: Yalnızca `Phaser.Scene.update()` çalışır; ikinci `requestAnimationFrame` yoktur.
- **Fizik & Çarpışma Koruması**: `14×40` oyuncu, `34×44` boss ve tüm düşman çarpışma kutuları değişmeden korunmuştur.
- **React Görev Ayrımı & StrictMode**: React yalnızca throttled `<= 4 Hz` `UISnapshot` ve `EventBus` üzerinden çalışır; `PhaserHost.tsx` temizlikte `game.destroy(true)` çağırır (`audio: { noAudio: true }`).
- **Sabit Bellek Havuzları**:
  - `ChunkPool`: `30` RT · `DroppedItemPool`: `128` · `ProjectilePool`: `64` · `MinionPool`: `4` (aktif `1–4`) · `EnemyPool`: `24` (yeni havuz yok) · `NPCPool`: `8` · `AnimalPool`: `12`
  - `ParticlePool`: `96` · `CombatVfxPool`: `32` · `FloatingTextPool`: `24` · `BossEntity`: `1`
- **Deterministik Dünya & Eski Kayıt Uyumluluğu**: `WorldGenerator` (`v2..v10`) ve `DungeonGenerator` (`v1..v5`) checksum'ları bit-birebir doğrulanmıştır (hiç dokunulmadı); `progressionIntegrityLogic` **0 soft-lock** kanıtlar; `16 × 3/3 = 48` zırh seti + `1` bağımsız `helmet_miner_lamp`, `15` boss, `65` düşman (`6` Zindan Mini-Bossu dâhil), `28` canavar nadir ganimeti, `12` üretilemeyen zindan kalıntısı, `7` biyom iksiri ve `32` başarım bütünlüğü korunur.
- **PWA & Sıfır Harici Varlık**: Tüm PWA manifestleri, PNG/SVG ikonları ve Service Worker (`elemental-rpg-v4.6.4`) tamamen yereldir; harici URL/CDN yoktur.
