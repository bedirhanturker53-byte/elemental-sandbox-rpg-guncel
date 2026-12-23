# Elemental Sandbox RPG — Varlık Manifestosu (`v1.0.0`)

**Harici URL Sayısı**: `0` (Tüm görsel ve ses varlıkları çalışma anında deterministik olarak tarayıcı belleğinde üretilir.)

---

## 1. Prosedürel Görsel Varlıklar (`src/assets/ProceduralAtlas.ts` & `AssetRegistry.ts`)
`BootScene` yüklemesi sırasında `CanvasTexture` / piksel ızgaralarıyla üretilen doku grupları:

| Kategori | Çözünürlük | Açıklama |
|---|---|---|
| Bloklar & Cevherler | `16×16 px` | Toprak, çimen, taş, ahşap, kum, kar, obsidyen, cevherler, zindan taşları, meteor taşı, rün/tuzak blokları, tarım toprağı, su |
| Arka Plan Duvarları | `16×16 px` | Ahşap, taş, tuğla, zindan ve doğal mağara arka duvarları |
| Etkileşimli İstasyon & Dekor | `16×16 px` | Çalışma Masası, Fırın, Örs, Büyü Masası, Kamp Ateşi, Yatak, Sandık, Kilitli Zindan Sandığı, Kadim Yol Taşı, Müze Sergi Standı |
| Eşya & Ekipman Simgeleri | `16×16 px` | Kazmalar, baltalar, kılıçlar, yaylar, asalar, zırhlar, aksesuarlar, iksirler, yemekler, tohumlar, balıklar, tarif kitapları, hatıralar |
| Ekin Büyüme Evreleri | `16×16 px` | Tüm ekin türleri için çok aşamalı büyüme dokuları |
| Oyuncu, NPC, Hayvan & Düşmanlar | `16×24` / `16×16 px` | Oyuncu karakteri, 3 çekirdek NPC + Gezgin Tüccar, çiftlik hayvanları, biyom/yeraltı/olay düşmanları, Eğitim Kuklası |
| Boss & Kadim Yankılar | `48×48 px` | 4 Element Bossu, 5 Aşamalı Final Boss ve 4 Endgame Kadim Yankı bossu |
| Mermi & Parçacık Çizimi | Dinamik | Mermi dokuları (`ProjectilePool`) ve 96 yuvalı tek-`Graphics` parçacık sistemi (`ParticlePool`) |

---

## 2. Prosedürel Web Audio Varlıkları (`src/audio/SoundEngine.ts` & `soundLogic.ts`)

### 2.1 Ses Efektleri (18 SFX)
`mine_hit`, `block_break`, `block_place`, `jump`, `land`, `dash`, `attack_melee`, `attack_ranged`, `spell_cast`, `hit_enemy`, `player_hurt`, `parry`, `pickup`, `craft`, `level_up`, `boss_phase`, `fishing_bite`, `ui_click`.

### 2.2 Dinamik Müzik Temaları (6 Aktif Tema + `silent`)
Öncelik sırası: `menu` > `boss` > `event` > `underground` > `night` > `day_surface` (sessiz durum: `silent`).

### 2.3 Ortam Ses Katmanları (6 Aktif Ortam + `silent`)
Biyom/derinlik/olay bağlamına göre: `storm`, `lava`, `cave`, `sky`, `ocean`, `forest` (menü/sessiz durumda: `silent`).
