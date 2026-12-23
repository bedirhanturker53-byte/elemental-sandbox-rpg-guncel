# Elemental Sandbox RPG — Geliştirme Yol Haritası (`Faz 1.1` → `v1.0.0`)

## 1. Tamamlanan Fazlar (v1.0.0 Kapsamı)

| Faz | Kapsam | Öne Çıkan Teslimatlar | Durum |
|---|---|---|---|
| **Faz 1.1** | Çekirdek Kabuk & Phaser Entegrasyonu | React + Phaser 3 tek döngü, `PhaserHost` StrictMode tek `<canvas>`, `EventBus`, `GameManager`, `SettingsManager`, `DevToolsPanel` | Tamamlandı |
| **Faz 1.2** | Prosedürel Atlas & Blok/Eşya Kayıtları | `ProceduralAtlas`, `AssetRegistry`, `BlockRegistry`, `ItemRegistry`, sıfır harici URL | Tamamlandı |
| **Faz 1.3** | Deterministik Dünya & 30 RT Chunk Havuzu | `PRNG`, `WorldData` (TypedArray), `WorldGenerator` (biyomlar, mağaralar, cevherler), 32×32 `ChunkPool` (30 RT, max 2 kirli/kare) | Tamamlandı |
| **Faz 2.1** | Oyuncu Fiziği & AABB Karo Çarpışması | `PlayerController`, `playerPhysics`, `tileCollision`, zıplama/coyote/buffer, sprint/dash | Tamamlandı |
| **Faz 2.2** | Kazma, İnşa & Düşen Eşyalar | `WorldInteractionSystem`, blok sertliği/kademesi, arka duvar yerleştirme, 128 kapasiteli `DroppedItemPool` | Tamamlandı |
| **Faz 2.3** | Işık Motoru & Gece/Gündüz Döngüsü | `LightingEngine` (gökyüzü + meşale/blok ışığı), bit-sıkıştırılmış `lightMap`, dinamik gökyüzü | Tamamlandı |
| **Faz 3.1** | Envanter, Ekipman & Karakter İstatistikleri | `InventorySystem` (hotbar + sırt çantası + zırh/aksesuar), `CharacterStatsSystem`, `InventoryModal` | Tamamlandı |
| **Faz 3.2** | Zanaat, İstasyonlar & Sandıklar | `RecipeRegistry`, `CraftingSystem`, `CraftingModal`, `ChestSystem` (dünya sandıkları) | Tamamlandı |
| **Faz 3.3** | IndexedDB Delta Kayıt & Yedekleme | `IndexedDBStore`, `WorldDeltaTracker` (RLE chunk delta), `SaveManager`, `MigrationManager`, `BackupManager` | Tamamlandı |
| **Faz 4.1** | Yakın/Menzilli Savaş & 64 Mermi Havuzu | `PlayerCombat`, `combatActionLogic`, `damageCalculator`, bloklama/parry, 64 kapasiteli `ProjectilePool`, `TrainingDummy` | Tamamlandı |
| **Faz 4.2** | 5 Element, Büyüler & Durum Etkileri | `ElementRegistry`, `SpellRegistry`, `SpellSystem`, `StatusEffectManager` (Yanma, Donma, Şok, Zehir vb.) | Tamamlandı |
| **Faz 4.3** | 24 Düşman Havuzu, Yapay Zekâ & Ganimet | `EnemyRegistry`, `enemyAILogic`, `spawnLogic`, 24 kapasiteli `EnemyPool`, `LootSystem` | Tamamlandı |
| **Faz 5.1** | Boss Altyapısı & İlk 2 Element Bossu | `BossRegistry`, `bossLogic`, `BossSystem`, tek yeniden kullanılabilir `BossEntity`, `BossBar` | Tamamlandı |
| **Faz 5.2** | 3. ve 4. Element Bossları & İlerleme | İleri kademe silah/zırh/büyü tarifleri, çok aşamalı boss saldırı desenleri | Tamamlandı |
| **Faz 5.3** | 5 Aşamalı Final Boss & Hikâye Zaferi | 5 aşamalı Final Boss, Mitik ödüller, `StoryVictoryModal`, sonsuz Endgame devamı | Tamamlandı |
| **Faz 6.1** | Dünya Haritası, Minimap & Kadim Yol Taşları | `ExplorationSystem`, Fog of War (RLE kayıt), `Minimap`, `WorldMapModal` (`M`), Keşif Günlüğü, Pusula, Yol Taşı hızlı seyahat | Tamamlandı |
| **Faz 6.2** | Deterministik Zindanlar & Element Tapınakları | `DungeonGenerator`, `DungeonSystem`, 5 zindan/tapınak, 3 tuzak, rün bulmacaları, kilitli zindan sandıkları, 3 keşif tarif kitabı | Tamamlandı |
| **Faz 6.3** | Konut Doğrulaması, NPC'ler & Ekonomi | `housingLogic` (Flood-Fill), `NPCRegistry`, `NPCSystem`, 8 kapasiteli `NPCPool`, yerleşim seviyeleri, dükkân/ekonomi, `NPCModal` (`N`) | Tamamlandı |
| **Faz 6.4** | Görevler, Dünya Olayları & Gezgin Tüccar | `QuestRegistry`, `QuestSystem`, 12 görev + `QuestJournalModal` (`J`), `WorldEventRegistry`, `WorldEventSystem`, 4 dünya olayı, Meteor içeriği, Gezgin Tüccar | Tamamlandı |
| **Faz 7.1** | Tarım, Yemek Pişirme, Uyuma & Ustalık Altyapısı | `CropRegistry`, `FarmingSystem`, Kamp Ateşi yemek pişirme, Yatak/Uyuma, `ProfessionMasterySystem` (4 meslek) | Tamamlandı |
| **Faz 7.2** | Hayvancılık & Balıkçılık | `AnimalRegistry`, `HusbandrySystem`, 12 kapasiteli `AnimalPool`, `FishRegistry`, `FishingSystem` + su havuzu tespiti | Tamamlandı |
| **Faz 8.1** | 4 Zorluk Modu, Çoklu Dünya & Otomatik Kayıt | `DifficultyRegistry`, `difficultyLogic`, `autoSaveLogic` (30 sn otomatik kayıt), `MainMenu`, `SettingsModal`, Hardcore kalıcı ölüm | Tamamlandı |
| **Faz 8.2** | 4 Kadim Yankı Bossu, Koleksiyon & Müze | 4 Endgame Kadim Yankı bossu, `CollectionRegistry`, `CollectionSystem`, 9 kategorili `CollectionModal` (`K`), 8 Unvan, `MuseumSystem` Sergi Standı | Tamamlandı |
| **Faz 8.3** | **v1.0.0 Final Cila & Süreklilik Belgeleri** | Bağımsız Web Audio `SoundEngine` (18 SFX + 6 müzik + 6 ortam), 96 kapasiteli `ParticlePool`, oyuncu animasyon cilası, HUD ölçeklendirme (`85%–115%`), `ControlsHelpModal` (`H`), `GAME_VERSION = '1.0.0'`, 9 belge (`/docs/`) | Tamamlandı |
| **v1.1–v1.9** | Genişleme Paketleri & Sandbox Otomasyon | Mevsimler, kanca, efsun, sıvı fiziği, oyuncu dükkânı, element hayvanları, 5. Element (Buz) & 6. Element (Yıldırım) genişlemeleri, 15 kareli oyuncu & 12 boss animasyonu, paralaks gökyüzü, dinamik hava durumu, Mekanik Tezgâh & kablo devreleri | Tamamlandı |
| **v2.0.0** | **Mücevher Tezgâhı, Kadim Ocak (+1..+5) & v2.0 Görsel Cila** | Mücevher Tezgâhı (6 element mücevheri soketleme/çıkarma), Kadim Ocak (güvenli +1..+5 yükseltme), birleşik `ForgeModal`, 24 yuvalı parabolik `FloatingTextPool`, 3 düğümlü akan pelerin, silah parıltısı & kıvılcım, zırh aurası, koşu tozu/su sıçraması, 24 SFX | Tamamlandı |

---

## 2. Gelecek Sürümler İçin Planlanan Özellikler

Aşağıdaki özellikler `v2.0.0` kapsamı dışındadır ve gelecek sürümler için planlanmıştır:
1. **Çevrimiçi Çok Oyunculu (Co-op)**: Sunucu otoriter dünya eşitleme ve WebSocket tabanlı eşli oyun.
2. **Özel Kaynak Paketi / Mod Desteği**: Harici görsel/ses paketi içe aktarımı (`v2.0.0` bilinçli olarak sıfır harici bağımlılıkla paketlenmiştir).

