# Elemental Sandbox RPG — Test & Doğrulama Raporu (`v4.8.1`)

## 1. Otomatik Birim Testleri (`node:test`)
- **Komut**: `npx --yes tsx --test $(find src -name '*.test.ts' | sort)`
- **Sonuç**: **668 / 668 BAŞARILI** (`27` test paketi, `0` hata, `0` atlanan).
- **v4.8.1 Yeni & Güncellenen Testler**:
  - **`src/systems/bossSpriteSheetLogic.test.ts` (`6 / 6`)**:
    - `BossSpriteManifest` üzerinde 15/15 mevcut bossun tamamının (Yeraltı Solucanı ve Göksel Çin Ejderhası dâhil) standart `cols: 4, rows: 3` (`12` kare, Satır 2 VFX `8..11`) kuralıyla 1:1 eşlendiği doğrulandı.
    - `normalizeSpriteSheetPixels` üzerinde `bottom`-çapalı `4×3` sheet'lerde Satır 0–1'in alt-orta hizalı kalırken Satır 2 (`8..11`) VFX karelerinin **merkez-merkez** hizalandığı doğrulandı.
    - `hasCustomVfxRow`, `resolveBossVfxFrameIndex` (`projectile` `8/9`, `slash` `9`, `pillar` `10`, `burst` `11`), `resolveBossProjectileVfxRole` ve `computeBossVfxSpriteScale` ile Satır 2 boşken `null` (prosedürel VFX geri dönüşü) davranışı doğrulandı.
  - **`src/core/pwaLogic.test.ts`, `src/systems/releaseIntegrity.test.ts`, `src/storage/SaveManager.test.ts`**:
    - `GAME_VERSION === '4.8.1'`, `PWA_CACHE_NAME === 'elemental-rpg-v4.8.1'`, `public/sw.js` `CACHE_NAME = 'elemental-rpg-v4.8.1'`, eski `v0.3.3 – v4.8.0` kayıt uyumluluğu, 15/15 boss sistemi, `WorldGenerator v2..v10` ve `DungeonGenerator v1..v5` bit-birebir checksum bütünlüğü doğrulandı.

---

## 2. Tip Denetimi, Lint & Üretim Derlemesi
- **`npx tsc --noEmit`**: **0 hata** (`strict: true`, sıfır `any`, sıfır `@ts-ignore`, sıfır boş `catch`).
- **`npm run lint` (`lint_applet`)**: **0 hata**.
- **`vite build` (`compile_applet`)**: Başarılı (**0 hata**).

---

## 3. Canlı Tarayıcı Kontrolü Notu
- **Canlı Tarayıcı / Playwright QA**: Kullanıcı talebi doğrultusunda canlı tarayıcı / Playwright testi çalıştırılmadı.
