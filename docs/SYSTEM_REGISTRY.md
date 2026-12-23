# Elemental Sandbox RPG — Sistem Kayıt Defteri (`v1.0.0`)

`src/` altında toplam **140 TypeScript/TSX/CSS dosyası** yer alır. Tüm modüller sorumluluk alanlarına göre aşağıda listelenmiştir.

## 1. Giriş Noktaları & Kök Modüller
| Dosya | Sorumluluk |
|---|---|
| `src/main.tsx` | React 19 kök bağlama (`StrictMode` aktif) |
| `src/App.tsx` | Ana kabuk: `PhaserHost`, `MainMenu`, `HUD`, duraklatma/ölüm kaplamaları, tüm modallar, `SoundEngine` yaşam döngüsü, kısayollar (`Esc`, `H`, `I`, `C`, `M`, `N`, `J`, `K`, `F9`) |
| `src/index.css` | Tailwind CSS v4 girişi (`@import "tailwindcss";`) ve temel piksel/sayfa kuralları |

## 2. Çekirdek (`src/core/`)
| Dosya | Sorumluluk |
|---|---|
| `EventBus.ts` | Tiplenmiş olay veriyolu (`TypedEventBus<AppEventMap>`), `UISnapshot`, `GameSettings`, `UICommandPayload` |
| `GameManager.ts` | Oyun durum makinesi (`MENU`, `LOADING`, `PLAYING`, `PAUSED`, `DEAD`, `VICTORY`), aktif dünya kimliği, zorluk modu |
| `SettingsManager.ts` | `localStorage` kalıcı ayarları (`cameraZoom`, `hudScale`, `muted`, `audio`, `keyBindings`) |
| `ErrorLogger.ts` | Yapılandırılmış hata günlüğü ve DevTools telemetri beslemesi |

## 3. Varlık & Ses Motorları (`src/assets/`, `src/audio/`)
| Dosya | Sorumluluk |
|---|---|
| `src/assets/ProceduralAtlas.ts` | Tüm blok, duvar, eşya, ekin, balık, hayvan, NPC, düşman, boss ve simge dokularının prosedürel üretimi |
| `src/assets/AssetRegistry.ts` | Merkezi doku çözünürlüğü ve prosedürel fallback yönetimi |
| `src/audio/soundLogic.ts` | Saf ses mantığı: kanal kazanç hesabı, öncelikli müzik/ortam çözümleme, SFX throttle izleyici |
| `src/audio/SoundEngine.ts` | Bağımsız Web Audio API prosedürel sentezleyici (18 SFX, 6 müzik teması, 6 ortam katmanı, StrictMode güvenli) |

## 4. Veri Kayıtları (`src/data/`) — 15 Kayıt + Ortak Tipler
| Dosya | Kapsam |
|---|---|
| `types.ts` | Dünya, blok, eşya, savaş, boss, görev, koleksiyon, kayıt ve zorluk ortak TypeScript arayüzleri |
| `BlockRegistry.ts` | Ön plan blokları, arka duvarlar, sertlik, ışık emisyonu, kademe, tarım/istasyon/müze/yol taşı blokları |
| `ItemRegistry.ts` | Araçlar, silahlar, zırhlar, aksesuarlar, iksirler, tohumlar, yemekler, balıklar, tarif kitapları, unvan/hatıra eşyaları |
| `RecipeRegistry.ts` | İstasyon bazlı üretim tarifleri (`default`, `exploration`, `npc` kilit açılım tipleri dahil) |
| `ElementRegistry.ts` | 5 ana element ve elementel etkileşim/zayıflık matrisi |
| `SpellRegistry.ts` | Element büyüleri, mana bedeli, bekleme süresi, mermi ve alan davranışları |
| `EnemyRegistry.ts` | Biyom/derinlik/olay düşman tanımları, istatistikler ve ganimet tabloları |
| `BossRegistry.ts` | 4 Element Bossu, 5 Aşamalı Final Boss ve 4 Endgame Kadim Yankı bossu |
| `NPCRegistry.ts` | 3 çekirdek yerleşim NPC'si (Demirci, Şifacı, Bilge) + Gezgin Tüccar stok ve diyalogları |
| `QuestRegistry.ts` | 12 ana ve yan görev tanımı, ilerleme koşulları ve ödülleri |
| `WorldEventRegistry.ts` | 4 dinamik dünya olayı (Kanlı Ay, Meteor Yağmuru, Fırtına/Element Dalgası, Gezgin Tüccar Ziyareti) |
| `CropRegistry.ts` | Tarım ekinleri, büyüme evreleri, hasat ürünleri |
| `AnimalRegistry.ts` | Ehlileştirilebilir çiftlik hayvanları, yem ve periyodik ürün tanımları |
| `FishRegistry.ts` | Biyom/derinlik bazlı balık türleri, nadirlik ve pişirme değeri |
| `DifficultyRegistry.ts` | 4 zorluk modu (`Kolay`, `Normal`, `Uzman`, `Hardcore`) çarpanları ve kuralları |
| `CollectionRegistry.ts` | 9 kategorili koleksiyon katalogu ve 8 açılabilir oyuncu unvanı |

## 5. Dünya Motoru (`src/world/`)
| Dosya | Sorumluluk |
|---|---|
| `PRNG.ts` | Deterministik sözde rastgele sayı üreteci (tohum tabanlı) |
| `WorldData.ts` | `Uint16Array`/`Uint8Array` tabanlı dünya ızgarası (`blocks`, `walls`, `lightMap`, `biomeMap`, `fogMap`) |
| `WorldGenerator.ts` | Deterministik arazi, biyom, mağara, cevher ve yüzey/yeraltı katman üretimi |
| `DungeonGenerator.ts` | 5 deterministik zindan/element tapınağı, tuzak, rün bulmacası ve kilitli sandık yerleşimi |
| `LightingEngine.ts` | Gökyüzü ve yerel ışık yayılımı (BFS) + bit-sıkıştırılmış `lightMap` güncellemesi |
| `ChunkPoolLogic.ts` & `ChunkPool.ts` | 30 RT sabit havuzlu 32×32 chunk yöneticisi (LRU tahsis, max 2 kirli chunk/kare) |

## 6. Phaser Sahnesi & Varlıklar (`src/game/`)
| Dosya | Sorumluluk |
|---|---|
| `PhaserHost.tsx` | Phaser.Game kurulumu (`audio: { noAudio: true }`), yeniden boyutlandırma ve StrictMode temizliği |
| `BootScene.ts` | Prosedürel doku atlası kurulumu ve `GameScene` geçişi |
| `GameScene.ts` | Tek oyun döngüsü orkestratörü: tüm sistemlerin ve havuzların `update()` yürütümü + `UISnapshot` yayını |
| `entities/PlayerController.ts` | Oyuncu hareketi, zıplama, dash, nefes/yürüyüş/saldırı görsel cilası |
| `entities/PlayerCombat.ts` | Yakın/menzilli saldırı, büyü kullanımı, bloklama/parry, ses/parçacık tetikleme |
| `entities/playerPhysics.ts` & `tileCollision.ts` | Saf oyuncu fiziği ve AABB karo çarpışma çözücüsü |
| `entities/DroppedItemPool.ts` & `droppedItemLogic.ts` | 128 kapasiteli düşen eşya havuzu |
| `entities/ProjectilePool.ts` & `projectileLogic.ts` | 64 kapasiteli mermi havuzu |
| `entities/EnemyPool.ts` | 24 kapasiteli düşman havuzu |
| `entities/NPCPool.ts` | 8 kapasiteli NPC havuzu |
| `entities/AnimalPool.ts` | 12 kapasiteli çiftlik hayvanı havuzu |
| `entities/ParticlePool.ts` & `particleLogic.ts` | 96 kapasiteli tek-`Graphics` parçacık havuzu |
| `entities/BossEntity.ts` | Tek yeniden kullanılabilir boss varlığı (tüm ana, final ve Kadim Yankı bossları) |
| `entities/TrainingDummy.ts` | Hasar/kombo test hedefi |

## 7. Oyun Sistemleri (`src/systems/`)
| Sistem | Saf Mantık Modülü | Sorumluluk |
|---|---|---|
| `WorldInteractionSystem.ts` | `worldInteractionLogic.ts` | Kazma, yerleştirme, etkileşimli bloklar (yatak, kamp ateşi, yol taşı, müze standı, sandık) |
| `InventorySystem.ts` | — | Hotbar, çanta, ekipman slotları, altın ve istifleme |
| `CharacterStatsSystem.ts` | `characterStatsLogic.ts` | HP, Mana, Dayanıklılık, zırh, yemek/iksir güçlendirmeleri, seviye/XP |
| `CraftingSystem.ts` | `craftingLogic.ts` | İstasyon taraması, tarif kilidi açma ve üretim |
| `ChestSystem.ts` | — | Dünya ve zindan sandıkları deposu |
| `SpellSystem.ts` | `damageCalculator.ts`, `combatActionLogic.ts` | Büyü atışı, element bonusu, kritik ve parry hesabı |
| `StatusEffectManager.ts` | `statusEffectLogic.ts` | Süreli durum etkileri ve tick hasarları |
| `LootSystem.ts` | `difficultyLogic.ts` | Düşman/boss ganimet üretimi ve zorluk çarpanları |
| `BossSystem.ts` | `bossLogic.ts` | Boss çağırma, aşama geçişleri, Final Boss ve Kadim Yankı yenilgi ödülleri |
| `ExplorationSystem.ts` | `explorationLogic.ts` | Fog of War açılımı, biyom keşfi, Kadim Yol Taşı ağı |
| `DungeonSystem.ts` | `dungeonLogic.ts` | Tuzak tetikleme, rün bulmacası doğrulama, zindan sandık kilitleri |
| `NPCSystem.ts` | `housingLogic.ts`, `economyLogic.ts` | Flood-Fill konut doğrulaması, NPC yerleşimi, alım/satım |
| `QuestSystem.ts` | `questLogic.ts` | 12 görevin kabulü, takibi ve ödül teslimi |
| `WorldEventSystem.ts` | `worldEventLogic.ts` | 4 dünya olayı zamanlaması, meteor düşüşü ve Gezgin Tüccar |
| `FarmingSystem.ts` | `farmingLogic.ts`, `lifeSystemsLogic.ts` | Ekin ekme/sulama/büyüme/hasat, kamp ateşi ve uyuma |
| `HusbandrySystem.ts` | `husbandryLogic.ts` | Hayvan ehlileştirme, besleme ve ürün toplama |
| `FishingSystem.ts` | `fishingLogic.ts` | Su havuzu tespiti, olta atma ve balık yakalama |
| `ProfessionMasterySystem.ts` | `lifeSystemsLogic.ts` | 4 meslek ustalığı (Tarım, Aşçılık, Hayvancılık, Balıkçılık) XP ve bonusları |
| `CollectionSystem.ts` | `collectionLogic.ts` | 9 kategorili keşif kaydı ve 8 unvan kilidi |
| `MuseumSystem.ts` | — | Müze Sergi Standı hatıra yerleştirme/görüntüleme |
| — | `enemyAILogic.ts`, `spawnLogic.ts` | Düşman yapay zekâsı ve biyom/olay doğma kuralları |

## 8. Kalıcılık (`src/storage/`)
| Dosya | Sorumluluk |
|---|---|
| `IndexedDBStore.ts` | Tarayıcı IndexedDB soyutlaması (`saves`, `world_index` depoları) |
| `WorldDeltaTracker.ts` | Yalnızca değişen blok/duvarları izleyen RLE delta kodlayıcı |
| `SaveManager.ts` | Çoklu dünya kaydı/yüklemesi, 30 sn otomatik kayıt, `GAME_VERSION = '1.0.0'` |
| `MigrationManager.ts` | Eski kayıt sürümlerini (`0.3.3`–`0.8.2`) güvenli biçimde `1.0.0` formatına yükseltir |
| `BackupManager.ts` | JSON kayıt dışa/içe aktarım ve bütünlük doğrulaması |
| `autoSaveLogic.ts` | 30 sn otomatik kayıt zamanlayıcı ve durum makinesi |

## 9. React Arayüz Bileşenleri (`src/ui/`)
`HUD.tsx`, `MainMenu.tsx`, `SettingsModal.tsx`, `ControlsHelpModal.tsx`, `InventoryModal.tsx`, `CraftingModal.tsx`, `WorldMapModal.tsx`, `Minimap.tsx`, `mapRenderer.ts`, `BossBar.tsx`, `NPCModal.tsx`, `QuestJournalModal.tsx`, `CollectionModal.tsx`, `StoryVictoryModal.tsx`, `DevToolsPanel.tsx`.
