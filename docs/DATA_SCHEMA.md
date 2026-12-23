# Elemental Sandbox RPG — Veri Şeması & Kalıcılık (`v1.0.0`)

## 1. Kayıt Sürümü & IndexedDB Yapısı
- **Veritabanı**: `ElementalSandboxRPG_DB` (`src/storage/IndexedDBStore.ts`)
- **Nesne Depoları (Object Stores)**:
  - `saves`: Anahtar = `worldId: string` -> Değer = `SaveData`
  - `world_index`: Anahtar = `worldId: string` -> Değer = `WorldSummary` (Ana Menü çoklu dünya listesi)
- **Sürüm Sabitleri (`src/storage/SaveManager.ts`)**:
  - `CURRENT_SCHEMA_VERSION = 1`
  - `GAME_VERSION = '1.0.0'`

---

## 2. `SaveData` Ana Şeması
Her dünya kaydı deterministik dünya üretimi + yalnızca değişen verilerin (delta) saklanması ilkesiyle kompakt tutulur:

| Alan | Tip | Açıklama |
|---|---|---|
| `schemaVersion` | `number` (`1`) | Migrasyon kontrolü |
| `gameVersion` | `string` (`'1.0.0'`) | Kaydı üreten oyun sürümü |
| `savedAt` | `number` | Epoch milisaniye zaman damgası |
| `worldId` | `string` | Benzersiz dünya kimliği |
| `worldName` | `string` | Kullanıcı tanımlı dünya adı |
| `seed` | `number` | `WorldGenerator` ve `DungeonGenerator` deterministik tohumu |
| `worldSize` | `'small' \| 'medium' \| 'large'` | Dünya boyut ön ayarı |
| `difficulty` | `DifficultyId` | `'easy' \| 'normal' \| 'expert' \| 'hardcore'` |
| `hardcoreDead` | `boolean` | Hardcore kalıcı ölüm bayrağı |
| `playTimeSec` | `number` | Toplam oyun süresi (sn) |
| `dayTime` / `dayCount` | `number` | Gece/gündüz saati ve gün sayacı |
| `player` | `PlayerSaveData` | Konum, spawn, HP/Mana/Stamina, seviye/XP, aktif unvan, aktif durum etkileri |
| `inventory` | `InventorySaveData` | Hotbar, sırt çantası, zırh/aksesuar slotları, altın |
| `worldDelta` | `WorldDeltaPayload` | `WorldDeltaTracker` RLE kodlu değiştirilmiş blok ve duvar deltaları |
| `chests` | `ChestSaveEntry[]` | Sandık koordinatları, kilit durumu ve içindeki eşyalar |
| `crafting` | `CraftingSaveData` | Açılmış tarif kimlikleri (`exploration`, `npc`) |
| `bosses` | `BossSaveData` | Yenilmiş ana bosslar, Final Boss zaferi, yenilmiş 4 Kadim Yankı |
| `exploration` | `ExplorationSaveData` | RLE kodlu `fogMap`, keşfedilmiş biyomlar, aktif Kadim Yol Taşları |
| `dungeons` | `DungeonSaveData` | Çözülmüş rün bulmacaları, açılmış zindan sandıkları, tetiklenmiş tuzaklar |
| `npcs` | `NPCSaveData` | Doğrulanmış konutlar, yerleşen NPC'ler, yerleşim seviyesi |
| `quests` | `QuestSaveData` | Aktif/tamamlanmış görevler ve ilerleme sayaçları |
| `worldEvents` | `WorldEventSaveData` | Aktif/bekleyen olay zamanlayıcıları ve meteor darbe bilgisi |
| `farming` | `FarmingSaveData` | Ekili parseller, büyüme aşamaları ve sulama durumu |
| `husbandry` | `HusbandrySaveData` | Ehlileştirilmiş hayvanlar, konum, mutluluk ve ürün sayaçları |
| `mastery` | `MasterySaveData` | 4 meslek ustalığı seviye ve XP verileri |
| `collection` | `CollectionSaveData` | 9 kategoride keşfedilen kayıtlar ve açılmış unvanlar |
| `museum` | `MuseumSaveData` | Müze Sergi Standı yerleşimleri ve sergilenen hatıralar |

---

## 3. Geriye Dönük Migrasyon (`src/storage/MigrationManager.ts`)
- Eski sürümlerde (`0.3.3`–`0.8.2`) üretilmiş kayıtlar yüklenirken eksik olan yeni alt yapılar (`difficulty`, `exploration`, `dungeons`, `npcs`, `quests`, `worldEvents`, `farming`, `husbandry`, `mastery`, `collection`, `museum`) güvenli varsayılan değerlerle doldurulur.
- `BackupManager` üzerinden dışa aktarılan JSON dosyaları şema ve tip doğrulamasından geçirilerek içe aktarılır.

---

## 4. `localStorage` Kullanıcı Ayarları (`src/core/SettingsManager.ts`)
Anahtar: `elemental_sandbox_settings_v1`

```ts
interface GameSettings {
  cameraZoom: number;      // 1.0 – 3.0 (varsayılan 2.0)
  hudScale: number;        // 0.85 – 1.15 (varsayılan 1.0)
  muted: boolean;          // Global sessize alma (varsayılan false)
  audio: {
    master: number;        // 0.0 – 1.0 (varsayılan 0.8)
    sfx: number;           // 0.0 – 1.0 (varsayılan 0.8)
    music: number;         // 0.0 – 1.0 (varsayılan 0.6)
  };
  keyBindings: KeyBindings; // Hareket, zıplama, dash, envanter, zanaat, harita, NPC, görev, koleksiyon, yardım vb.
}
```

---

## 5. Bellek İçi Dünya Dizileri (`src/world/WorldData.ts`)
- Her karo için 4 bayt blok/duvar (`Uint16Array` × 2) + 3 bayt ışık/biyom/sis (`Uint8Array` × 3) = **karo başına 7 bayt** sabit bellek ayak izi.
- Küçük dünya (`800×256` = 204.800 karo): ~1.43 MB ham TypedArray belleği.
- Orta dünya (`1200×320` = 384.000 karo): ~2.69 MB ham TypedArray belleği.
- Büyük dünya (`1600×384` = 614.400 karo): ~4.30 MB ham TypedArray belleği.
