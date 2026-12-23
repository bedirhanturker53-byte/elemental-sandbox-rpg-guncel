# Elemental Sandbox RPG — Proje Durumu (`v4.6.3`)

- **Sürüm**: `4.6.3` (`GAME_VERSION = '4.6.3'`, `CURRENT_SCHEMA_VERSION = 1`, `WORLD_GEN_VERSION = 10`, `CURRENT_DUNGEON_VERSION = 5`)
- **Durum**: Tüm çekirdek fazlar (**Faz 1.1 → Faz 8.3**), **v4.0.0 FINAL**, **v4.0.1**, **v4.0.2**, **v4.1.0**, **v4.2.0**, **v4.2.1**, **v4.3.0**, **v4.4.0**, **v4.5.0**, **v4.6.0**, **v4.6.1**, **v4.6.2** ve **v4.6.3 (Telefon/Tablet Çakışmasız HUD & Özelleştirilebilir Dokunmatik Kontrol Düzeni Editörü)** tamamlandı:
  1. **Telefon & Tablet 3 Kademeli Çakışmasız HUD (`src/systems/touchInputLogic.ts`, `src/ui/HUD.tsx`, `src/ui/Minimap.tsx`, `src/index.css`, `src/App.tsx`)**:
     - Kök oyun konteyneri ve HUD katmanları kesin `height: 100dvh; max-height: 100dvh; overflow: hidden;` sınırında kilitlenir; tablet ve yatay telefonda alt dokunmatik kontroller veya hotbar asla ekran altından kesilmez.
     - `resolveHudDeviceTier(w, h, isTouchCapable)` ile `phone` (`w < 900 || h < 500`), `tablet` (`900–1280px` veya dokunmatik) ve `desktop` (`> 1280px`) kademeleri ayrıştırıldı.
     - Telefonlarda sol üst vitals (`w-40`) ve hotbar sıkılaştırıldı; tablette `Minimap` (`HARİTA`) varsayılan olarak küçük (`S`) boyutunda açılır ve katlanabilir.
     - Eğitim kutusu (`Adım 1/6`) telefon ve tablette sol bilgi paneli / sağ harita ile çakışmaz ve tek tıkla 1 satırlık özet çubuğuna (`▴ / ▾`) daraltılabilir.
  2. **Küresel Arayüz (HUD) Ölçeği & Kontrol Modu (`src/core/SettingsManager.ts`, `src/ui/SettingsModal.tsx`)**:
     - `hudScale` aralığı **`%65 – %115`** (`0.65 – 1.15`) olarak genişletildi; mobil/tablet cihazlarda varsayılan ölçek otomatik `%85` (`0.85`) olarak başlatılır ve tüm kademelerde üst HUD, harita, hotbar ve dokunmatik kontrollere birlikte uygulanır.
     - Kontrol modu seçenekleri **"Otomatik / Her Zaman Göster / Gizle (PC)"** olarak netleştirildi.
  3. **Özelleştirilebilir Dokunmatik Kontrol Düzeni Editörü (`src/systems/TouchLayoutManager.ts`, `src/ui/TouchLayoutEditor.tsx`, `src/ui/TouchControls.tsx`, `src/ui/SettingsModal.tsx`, `src/App.tsx`)**:
     - Ayarlar ve Duraklat menüsüne **"🎛️ Kontrol Düzenini Özelleştir"** düğmesi eklendi; açıldığında oyun otomatik duraklar ve tam ekran ızgaralı sürükle-bırak düzenleme modu başlar (masaüstünde de fareyle test edilebilir).
     - Tüm **5 grup** (`joystick`, `spells`, `modes`, `actions`, `hotbar`) Pointer Events ile ekranın herhangi bir köşesine (üst-sol/üst-sağ/üst-orta dâhil) özgürce sürüklenebilir; her grup için **Boyut (`0.6x–1.4x`)**, **Saydamlık (`%30–%100`)**, **Yatay/Dikey dizilim** (`spells`/`modes`) ve hotbar için **"Alt Ortaya Sabitle"** seçeneği sunulur.
     - 3 hazır profil (**Varsayılan**, **Kompakt Telefon**, **Solak (Ters)**), **Sıfırla / İptal / Kaydet** ve `localStorage` (`elemental_rpg_touch_layout_v1`) kalıcı kaydı ile ekran döndürmede güvenli kenar sıkıştırması (`computeClampedScreenPosition`) uygulanır.
- **Testler**: **617 / 617** birim testi başarılı (`node:test`, `23` paket), `npx tsc --noEmit`, `npm run lint` ve `vite build` **0 hata**.

---

## 1. Temel Mimari Değişmezler (Doğrulanmış)
- **Tek Oyun Döngüsü**: Yalnızca `Phaser.Scene.update()` çalışır; ikinci `requestAnimationFrame` yoktur.
- **Fizik & Çarpışma Koruması**: `14×40` oyuncu, `34×44` boss ve tüm düşman çarpışma kutuları değişmeden korunmuştur.
- **React Görev Ayrımı & StrictMode**: React yalnızca throttled `<= 4 Hz` `UISnapshot` ve `EventBus` üzerinden çalışır; `PhaserHost.tsx` temizlikte `game.destroy(true)` çağırır (`audio: { noAudio: true }`).
- **Sabit Bellek Havuzları**:
  - `ChunkPool`: `30` RT · `DroppedItemPool`: `128` · `ProjectilePool`: `64` · `MinionPool`: `4` (aktif `1–4`) · `EnemyPool`: `24` (yeni havuz yok) · `NPCPool`: `8` · `AnimalPool`: `12`
  - `ParticlePool`: `96` · `CombatVfxPool`: `32` · `FloatingTextPool`: `24` · `BossEntity`: `1`
- **Deterministik Dünya & Eski Kayıt Uyumluluğu**: `WorldGenerator` (`v2..v10`) ve `DungeonGenerator` (`v1..v5`) checksum'ları bit-birebir doğrulanmıştır (hiç dokunulmadı); `progressionIntegrityLogic` **0 soft-lock** kanıtlar; `16 × 3/3 = 48` zırh seti + `1` bağımsız `helmet_miner_lamp`, `15` boss, `65` düşman (`6` Zindan Mini-Bossu dâhil), `28` canavar nadir ganimeti, `12` üretilemeyen zindan kalıntısı, `7` biyom iksiri ve `32` başarım bütünlüğü korunur.
- **PWA & Sıfır Harici Varlık**: Tüm PWA manifestleri, PNG/SVG ikonları ve Service Worker (`elemental-rpg-v4.6.3`) tamamen yereldir; harici URL/CDN yoktur.
