# Elemental Sandbox RPG — Proje Durumu (`v4.6.2`)

- **Sürüm**: `4.6.2` (`GAME_VERSION = '4.6.2'`, `CURRENT_SCHEMA_VERSION = 1`, `WORLD_GEN_VERSION = 10`, `CURRENT_DUNGEON_VERSION = 5`)
- **Durum**: Tüm çekirdek fazlar (**Faz 1.1 → Faz 8.3**), **v4.0.0 FINAL**, **v4.0.1**, **v4.0.2**, **v4.1.0**, **v4.2.0**, **v4.2.1**, **v4.3.0**, **v4.4.0**, **v4.5.0**, **v4.6.0**, **v4.6.1** ve **v4.6.2 (iPhone / iOS Safari Uyumluluk Yaması: `100dvh` Safari Çubuğu & Dokunmatik Kilidi, Safe-Area Çentik/Dynamic Island Koruması, Dar Yatay iPhone HUD/Kontrol Yerleşimi, iPhone Tam Ekran İpucu & `visualViewport` Gecikmeli Tuval Yenilemesi)** tamamlandı:
  1. **Viewport, Safari Çubuğu & Dokunmatik Kilidi (`index.html`, `src/index.css`, `src/App.tsx`, `src/game/PhaserHost.tsx`)**:
     - `viewport-fit=cover`, `maximum-scale=1.0, user-scalable=no`, `apple-mobile-web-app-capable="yes"` ve `apple-mobile-web-app-status-bar-style="black-translucent"` doğrulandı.
     - `html, body, #root`, kök `<main>` ve `PhaserHost` katmanında `100%` yedekli `100dvh`, `overscroll-behavior: none`, `touch-action: none`, `-webkit-user-select: none` ve `-webkit-touch-callout: none` uygulandı (kaydırılabilir modallar `.rpg-scroll/.modal-scroll/.overflow-y-auto` üzerinde `pan-y` korundu).
  2. **iOS Safe-Area & Dar Yatay iPhone Yerleşimi (`src/index.css`, `src/ui/HUD.tsx`, `src/ui/TouchControls.tsx`, `src/ui/components/RpgModalShell.tsx`, `src/ui/MainMenu.tsx`, `src/ui/PlaytestPluginDrawer.tsx`, `src/App.tsx`)**:
     - Tüm HUD, Ana Menü, Duraklatma modalı, `RpgModalShell` (14 modal), `OrientationGuard`, `PlaytestPluginDrawer` ve sol/sağ `TouchControls` kümeleri ayrı `env(safe-area-inset-top/right/bottom/left)` sınıflarıyla Dynamic Island / Home çubuğu altına taşmadan yerleşir.
     - `667×375`, `844×390` ve `852×393` yatay iPhone ekranlarında üst HUD, 10 yuvalı kompakt hotbar (`32px / 29px`), küçültülmüş joystick ve sağ aksiyon kümesi çakışmasız sığar.
  3. **iPhone Tam Ekran İpucu, Dikey Yönlendirme & Gecikmeli Yeniden Boyutlandırma (`src/core/fullscreenLogic.ts`, `src/ui/FullscreenToggleButton.tsx`, `src/ui/OrientationGuard.tsx`, `src/game/phaserViewportLogic.ts`, `src/game/PhaserHost.tsx`, `src/App.tsx`)**:
     - Fullscreen API desteklemeyen iPhone Safari'de tam ekran butonu hata fırlatmadan `"iPhone'da tam ekran için: Paylaş → Ana Ekrana Ekle"` ipucunu açar/kapatır.
     - Dikey dokunmatik ekranda `"📱 En iyi deneyim için telefonu yatay çevir"` uyarısı görünür ve yataya dönünce otomatik kapanır.
     - `PhaserHost.tsx` ve `App.tsx`, `window.visualViewport` (`resize`) ve `orientationchange` olaylarını dinler; `150ms` ve `350ms` gecikmeli güvenli `scale.resize` yenilemesi yapar (`audio: { noAudio: true }` korunur).
- **Testler**: **612 / 612** birim testi başarılı (`node:test`, `23` paket), `npx tsc --noEmit`, `npm run lint` ve `vite build` **0 hata**.

---

## 1. Temel Mimari Değişmezler (Doğrulanmış)
- **Tek Oyun Döngüsü**: Yalnızca `Phaser.Scene.update()` çalışır; ikinci `requestAnimationFrame` yoktur.
- **Fizik & Çarpışma Koruması**: `14×40` oyuncu, `34×44` boss ve tüm düşman çarpışma kutuları değişmeden korunmuştur.
- **React Görev Ayrımı & StrictMode**: React yalnızca throttled `<= 4 Hz` `UISnapshot` ve `EventBus` üzerinden çalışır; `PhaserHost.tsx` temizlikte `game.destroy(true)` çağırır (`audio: { noAudio: true }`).
- **Sabit Bellek Havuzları**:
  - `ChunkPool`: `30` RT · `DroppedItemPool`: `128` · `ProjectilePool`: `64` · `MinionPool`: `4` (aktif `1–4`) · `EnemyPool`: `24` (yeni havuz yok) · `NPCPool`: `8` · `AnimalPool`: `12`
  - `ParticlePool`: `96` · `CombatVfxPool`: `32` · `FloatingTextPool`: `24` · `BossEntity`: `1`
- **Deterministik Dünya & Eski Kayıt Uyumluluğu**: `WorldGenerator` (`v2..v10`) ve `DungeonGenerator` (`v1..v5`) checksum'ları bit-birebir doğrulanmıştır (hiç dokunulmadı); `progressionIntegrityLogic` **0 soft-lock** kanıtlar; `16 × 3/3 = 48` zırh seti + `1` bağımsız `helmet_miner_lamp`, `15` boss, `65` düşman (`6` Zindan Mini-Bossu dâhil), `28` canavar nadir ganimeti, `12` üretilemeyen zindan kalıntısı, `7` biyom iksiri ve `32` başarım bütünlüğü korunur.
- **PWA & Sıfır Harici Varlık**: Tüm PWA manifestleri, PNG/SVG ikonları ve Service Worker (`elemental-rpg-v4.6.2`) tamamen yereldir; harici URL/CDN yoktur.
