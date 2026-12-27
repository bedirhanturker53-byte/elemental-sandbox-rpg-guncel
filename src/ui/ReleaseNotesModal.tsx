import { soundEngine } from '../audio/SoundEngine';
import { RpgModalShell } from './components/RpgModalShell';

interface ReleaseNotesModalProps {
  readonly onClose: () => void;
}

interface FeatureHighlightCard {
  readonly id: string;
  readonly icon: string;
  readonly title: string;
  readonly badge: string;
  readonly accentHex: string;
  readonly summary: string;
  readonly bullets: readonly string[];
}

const FINAL_FEATURE_CARDS: readonly FeatureHighlightCard[] = [
  {
    id: 'elements_magic',
    icon: '✨',
    title: '6 Element & 24 Büyü',
    badge: '8 Kombo',
    accentHex: '#38bdf8',
    summary: 'Ateş, Su, Toprak, Hava, Buz ve Yıldırım elementleriyle eksiksiz büyü sistemi.',
    bullets: [
      '4 değiştirilebilir Q/E/R/F büyü yuvası ve Büyü Kitabı (B)',
      'Katalizör asalar, bağımsız Büyü Kitapları ve 8 elemental reaksiyon',
    ],
  },
  {
    id: 'armor_quality',
    icon: '🛡️',
    title: '16 × 3/3 Zırh Seti & Kalite',
    badge: '48 Parça',
    accentHex: '#f2b749',
    summary: 'İç Diyarlar, Dış Diyarlar ve Kara Uçurum’a özel 16 tam zırh ailesi.',
    bullets: [
      'Uçurum Zırhı (%50 Eter/Lav direnci) dâhil 16 tam set + Saf/Kusursuz kalite zarları',
      '+5 Demircilik yükseltme, büyüleme masası ve mücevher soketleme',
    ],
  },
  {
    id: 'bosses_expert',
    icon: '👑',
    title: '15 Boss & Uzman Modu',
    badge: '4 Zorluk',
    accentHex: '#ef4444',
    summary: '6 Ana, 2 Bölge, 4 Kadim Yankı, 2 Dış Diyar ve 1 Kara Uçurum Boss’u.',
    bullets: [
      'Normal, Uzman (Expert), Usta (Master) ve Hardcore (Kalıcı Ölüm)',
      'Uzman moduna özel 6 Boss Aksesuarı ve anti-kaçış faz mekanikleri',
    ],
  },
  {
    id: 'world_sky_dungeons',
    icon: '☁️',
    title: 'Dünya v9 Organik Biyomlar & Yapılar',
    badge: 'World v9',
    accentHex: '#7dd3fc',
    summary: 'Dalgalı organik biyom sınırları, her biyoma özel yüzey yapıları ve Gökyüzü Adaları.',
    bullets: [
      'Kadim Meşe, Taş Sunak, Deniz Feneri, Volkan Krateri, Buzul Yarığı ve Dış Diyar anıtları',
      'Kilitli zindan kapıları, pusu dalgaları, yol taşları ve S/M/L minimap',
    ],
  },
  {
    id: 'storage_pouches',
    icon: '🎒',
    title: '60 Yuvalı Çantalar & Boyutsal Kese',
    badge: 'Hızlı Aktarım',
    accentHex: '#a78bfa',
    summary: 'Geniş envanter yönetimi, otomatik keseler ve uzaktan sandık bağlantısı.',
    bullets: [
      'Sırt çantasıyla 60 yuvaya kadar büyüme, Maden/Bitki Keseleri ve 4’lü Sadak',
      'Boyutsal Bağlantı Kesesiyle sandığını mühürle ve her yerden eriş',
    ],
  },
  {
    id: 'weather_fishing_cooking',
    icon: '🎣',
    title: 'Dinamik Hava, Balıkçılık & Aşçılık',
    badge: 'Boss Hazırlık',
    accentHex: '#34d399',
    summary: 'Biyoma uyarlanan yağmur/kar/kül fırtınaları ve boss öncesi yemek buffları.',
    bullets: [
      'Yağmurda 1.5× tarım, +%20 balıkçılık nadir/kasa, +%8 Su/Yıldırım büyüsü',
      '3 kademeli olta, açılabilir Tahta/Altın Kasalar ve HUD Aktif Buff Çubuğu',
    ],
  },
  {
    id: 'turrets_npcs',
    icon: '⚡',
    title: 'Savunma Taretleri & NPC Mutluluğu',
    badge: '7 Yerleşimci',
    accentHex: '#fb923c',
    summary: 'Kablolama devreleri, otomatik üs savunması ve yaşayan yerleşim ekonomisi.',
    bullets: [
      'Bakır kablo, şalter, basınç plakası, zamanlayıcı ve 4 savunma tareti',
      'NPC biyom mutluluğu, indirimler, oyuncu dükkânı ve vitrin stantları',
    ],
  },
  {
    id: 'signature_drops_v410',
    icon: '✦',
    title: '20 Canavara Özel Nadir Ganimet',
    badge: 'v4.1–v4.3',
    accentHex: '#facc15',
    summary: '20 gerçek düşmandan %2.5–%3.5 şansla düşen benzersiz alet, aksesuar, silah ve Işıklı Miğfer.',
    bullets: [
      'Uçurum Örtüsü, Obsidyen Çekirdeği, Madenci Kaskı, Harpi Pelerini ve Hiçlik Sıçrama Yüzüğü',
      'Kadim Kodeks Bestiary ve eşya ipuçlarında tam düşüş kaynakları · Uzman modda adil artış',
    ],
  },
  {
    id: 'outer_bosses_v421',
    icon: '👁️',
    title: 'Dış Diyarlar, Hiçlik Gözü & Firavun',
    badge: 'v4.2',
    accentHex: '#c084fc',
    summary: 'Toprak Muhafızı yenilince sınır kalkanları kırılır; 2× harita ve 2 Dış Diyar Bossu açılır.',
    bullets: [
      'Sol: Astral Hiçlik Yarığı (Hiçlik Gözü) · Sağ: Kızıl Güneş Harabeleri (Kızıl Firavun)',
      'Hiçlik Tekilliği Asası, Güneş Tutulması Kılıcı ve 2 Uzman Dış Diyar aksesuarı',
    ],
  },
  {
    id: 'deep_abyss_v430',
    icon: '🕳️',
    title: '2 Kademeli Kara Uçurum & 15. Boss',
    badge: 'v4.3.0',
    accentHex: '#2dd4bf',
    summary: 'Tüm haritanın tabanına yayılan Obsidyen Derinlik, Gölge/Uçurum Çekirdeği cevherleri ve Kara Uçurum Hükümdarı.',
    bullets: [
      '1. Kademe Gölge Cevheri (İç) & 2. Kademe Uçurum Çekirdeği (Dış), 4 Uçurum canavarı ve Uçurum Tırpanı',
      '15. Boss Kara Uçurum Hükümdarı, Uçurum Yırtıcısı Büyük Kılıcı ve Uçurumun Kalbi',
    ],
  },
  {
    id: 'biome_dungeons_v440',
    icon: '🏛️',
    title: '6 Prosedürel Biyom Zindanı & 12 Kalıntı',
    badge: 'v4.4.0',
    accentHex: '#c084fc',
    summary: 'DungeonGenerator v5 ile 6–9 odalı dallanan mimari, kilitli mühür kapıları, 6 Mini-Boss ve 12 üretilemez kalıntı.',
    bullets: [
      'Her tohumda benzersiz oda grafiği, mühür kırılana dek kırılmaz zindan duvarları ve 5 biyom zindan anahtarı',
      '6 Zindan Mini-Bossu, 12 özel silah/aksesuar kalıntısı ve 2 yeni zindan başarımı (32 Toplam)',
    ],
  },
  {
    id: 'ai_biome_mechanics_v450',
    icon: '⚔️',
    title: '5 Canavar AI Kalıbı, 14 Yeni Yaratık & 7 Biyom İksiri',
    badge: 'v4.5.0',
    accentHex: '#fb923c',
    summary: 'Tüm biyomlara özel çevresel mekanikler, 5 taktiksel canavar saldırı AI kalıbı (65 yaratık) ve 8 yeni nadir ganimet.',
    bullets: [
      'Ön Kalkanlı, Lazerli Nişancı, Tavan Pusucusu, Bölünen/Patlayan ve Işınlanan Suikastçı AI kalıpları + 14 yeni yaratık',
      'Her biyoma özel atmosfer mekaniği (Astral Düşük Yerçekimi, Derinlik Baskısı vb.) ve 7 yeni Biyom İksiri',
    ],
  },
  {
    id: 'endgame_balance_v460',
    icon: '⚖️',
    title: 'Dış Diyarlar & Kara Uçurum Son-Oyun Güç Ölçeği',
    badge: 'v4.6.0 YENİ',
    accentHex: '#facc15',
    summary: '4 paketlik büyük genişlemenin son-oyun zorluk, maden merdiveni ve zırh/silah/kalıntı güç sıçraması tamamlandı.',
    bullets: [
      'Dış Diyarlar (+35–50% Can/ATK), 2. Kademe Kara Uçurum, Dış Mini-Bosslar ve 13.–15. Bosslar (4600 → 5000 → 5800 Can)',
      'Sıkı maden/kazma merdiveni (%60 Gölge → %75 Hiçlik/Güneş Altını → %88 Uçurum Çekirdeği; %90/%100 Zirve Kazmalar) ve 68/78/92 SAV son-oyun setleri',
    ],
  },
  {
    id: 'playtest-plugin-v461',
    icon: '🧪',
    title: 'Modüler Playtest & Oto-Test Eklentisi',
    badge: 'v4.6.1',
    accentHex: '#4ade80',
    summary:
      'Ayarlar → Veri bölümünden tek tıkla açılıp kapatılan 3 sekmeli Playtest & Oto-Test çekmecesi; kapalıyken sıfır UI ve sıfır performans etkisi bırakır.',
    bullets: [
      '4 hazır Aşama Kiti (Erken Demir → Kalkan Öncesi → Dış Diyarlar → Kara Uçurum Zirve), Serbest Uçuş (Noclip), 1.5x/2x Zaman Hızı ve tüm biyom/zindan/uçurum noktalarına ışınlanma',
      'Canlı Oto-Oyuncu AI Botu (Boss > Mini-Boss önceliği, mermi/keskin nişancı kaçışı, kalkanlı arkasına sızma, oto-iksir + FPS/DPS telemetri) ve 1 saniyelik Denge & Çoklu Seed Dünya/Zindan Tarayıcı',
    ],
  },
  {
    id: 'ios-safari-v462',
    icon: '📱',
    title: 'iPhone / iOS Safari Tam Uyumluluk',
    badge: 'v4.6.2',
    accentHex: '#38bdf8',
    summary:
      'Dynamic Island / çentik ve alt Home çubuğu safe-area koruması, 100dvh Safari çubuğu sabitlemesi ve dar yatay iPhone ekranlarına özel HUD/kontrol yerleşimi.',
    bullets: [
      '667×375, 844×390 ve 852×393 yatay iPhone ekranlarında üst HUD, 10 yuvalı hotbar, joystick, aksiyon tuşları ve tüm modallar taşma veya çakışma olmadan sığar',
      'iPhone Safari’de güvenli tam ekran ipucu (Paylaş → Ana Ekrana Ekle), dikey yönlendirme uyarısı ve visualViewport / orientationchange sonrası 150ms–350ms gecikmeli tuval yenilemesi',
    ],
  },
  {
    id: 'hud-touch-editor-v463',
    icon: '🎛️',
    title: 'Telefon/Tablet HUD & Kontrol Düzeni Editörü',
    badge: 'v4.6.3',
    accentHex: '#f59e0b',
    summary:
      'Telefon, tablet ve masaüstü için ayrıştırılmış çakışmasız HUD kademeleri, katlanabilir eğitim çubuğu, %65–%115 küresel arayüz ölçeği ve sürükle-bırak dokunmatik düzen editörü.',
    bullets: [
      '5 kontrol grubunu (Joystick, 4’lü Büyü, Mod/Atıl, Saldır/Özel/Zıpla, Hotbar) ekranın her yerine taşıyın; boyut (0.6x–1.4x), saydamlık (%30–%100), Yatay/Dikey büyü dizilimi ve 3 hazır profille (Varsayılan / Kompakt Telefon / Solak) kaydedin',
      '100dvh kesin sınır kilidiyle tablet ve telefonda alt kontroller asla ekran dışına taşmaz; eğitim kutusu tek satıra daraltılabilir ve tablet haritası kompakt S boyutunda açılır',
    ],
  },
  {
    id: 'mobile-tablet-polish-v464',
    icon: '📐',
    title: 'Telefon Sağ Alt & Tablet Üst/Alt İnce Ayarı',
    badge: 'v4.6.4',
    accentHex: '#22d3ee',
    summary:
      'Telefonlarda tek satır kompakt Mod/Atıl çubuğu ile Büyü–Mod çakışması giderildi; tabletlerde üst bar taşması ve alt kenar boşlukları iyileştirildi.',
    bullets: [
      'Serbest / Kaz-Saldır / ATIL butonları telefonda tek satırda (flex-nowrap) sabitlenir ve 4’lü büyü çubuğuyla arasında en az 12px net boşluk bırakır; kayıtlı hazır profiller otomatik güncellenir',
      'Tabletlerde üst sağ kısayollar kompakt ☰ Menü çekmecesinde toplanır (PT / Ses / Duraklat asla kesilmez) ve alt kontroller için ferah alt kenar boşluğu eklenir',
    ],
  },
  {
    id: 'fantastic-bosses-v470',
    icon: '🐉',
    title: 'Gerçek Piksel-Sanat Boss Yenilemesi (Tüm 15 Boss)',
    badge: 'v4.7.1',
    accentHex: '#c084fc',
    summary:
      'Vektörel daireler tamamen kaldırıldı! Oyundaki mevcut 15 bossun tamamı düşük çözünürlüklü piksel-buffer + 1px koyu kontur + Bayer 2×2 gölgelendirme ve 2× tam sayı NEAREST piksel-sanat sprite motoruna yükseltildi.',
    bullets: [
      '15 Benzersiz Piksel-Sanat Anatomisi: Gelgit & Girdap Dev Slime (2), Orman Ağaç Adam & Buz Kristal Devi (2), Fırtına/Kasırga Ruh Kaplanı & Güneş Firavun Aslanı (3), Taş/Volkanik/Kül Yeraltı Solucanı (3), Alev Anka/Zümrüt Gök Kuşu/Yıldız Hiçlik Kuşu (3) ve İmparatorluk & Kaos Çin Ejderhası (2)',
      'Sıfır ekstra/kopya boss: 15 mevcut boss ID’si, görevler, başarımlar ve Terraria temas hasarı korundu; Playtest (PT) paneline tüm 15 bossu tek tıkla inceleme ızgarası eklendi',
    ],
  },
  {
    id: 'terraria-aim-stick-v472',
    icon: '🎯',
    title: 'Terraria Mobil 360° Kazma & Nişan Joystick’i',
    badge: 'v4.7.2',
    accentHex: '#facc15',
    summary:
      'Mobil ve tabletteki KAZ/SALDIR ve KOY butonları artık çift modlu çalışır: kısa dokunuş tek hamle yapar, basılı tutup 360° sürükleyince yarı saydam nişan halkası açılır ve Smart Cursor yönündeki bloğu veya hedefi otomatik takip eder.',
    bullets: [
      'Çoklu Dokunma (Multi-Touch): Sol başparmakla yürürken sağ başparmakla KAZ/SALDIR veya KOY üzerinde 360° kesintisiz tünel kaz, blok diz veya silah/büyü ateşle',
      'Akıllı Blok Hedefleme (Smart Cursor) & Piksel Hedef Kutusu: Kazarken sarı-turuncu, koyarken yeşil-mavi, geçersiz hedefte soluk kırmızı piksel çerçeve ve kesikli yön çizgisi; Ayarlar’dan her ikisi de açılıp kapatılabilir',
    ],
  },
  {
    id: 'pack1-handcrafted-pixel-bosses-v473',
    icon: '🐉',
    title: 'Özgün El Çizimi Piksel-Sanat Boss Revizyonu (1. Paket: İlk 8 Boss)',
    badge: 'v4.7.3',
    accentHex: '#38bdf8',
    summary:
      'Elipsler ve çamurlu Bayer dama gürültüsü tamamen kaldırıldı! İlk 8 boss temiz ASCII piksel-sanat matrisleriyle 8 benzersiz silüete ve 8 özgün imza saldırısına yükseltildi.',
    bullets: [
      '8 Benzersiz Boss & Saldırı: Kadim Ağaç Adam, Anka Kuşu, Dev Slime Kralı, Yeraltı Solucanı, Fırtına Grifonu, Göksel Çin Ejderhası, Obsidyen Kül Şövalyesi ve Derin Deniz Krakeni',
      'Sıkı Segment Bindirmesi & İncelme: Solucan ve Çin Ejderhası segmentleri %50 bindirme (22px) ve baştan kuyruğa 1.0× → 0.55× progresif incelme ile tek parça süzülür',
    ],
  },
  {
    id: 'pack2-articulated-rigs-vfx-v474',
    icon: '⚡',
    title: 'Hayalet Boss Temizliği, 1:1 Eklemli Rig & 9–15. Boss Yenilemesi',
    badge: 'v4.7.4',
    accentHex: '#c084fc',
    summary:
      'Ölüm/canlanma sonrası hayalet boss sorunu kesin olarak çözüldü, 9–15. bosslar eklemli 1:1 piksel rig ve saf piksel VFX motoruyla baştan tasarlandı.',
    bullets: [
      'Kesin Temizlik Yaşam Döngüsü: Oyuncu ölümü, canlanma, PT temizle veya boss yenilgisinde tüm rig konteynerleri, kanat/ek parça katmanları, alan tehlikeleri ve boss mermileri anında yok edilir',
      '7 Yeni Eklemli 1:1 Piksel Boss (9–15): Magma Kristal Golemi, Ruh Yıldırım Kaplanı, Buzul Lich, Zırhlı Yıldırım Titanı, Faz-2 Dişli Ağıza Dönüşen Kozmik Hiçlik Gözü, Antik Kızıl Firavun ve Uçurum İblis Lordu',
      'Saf Piksel VFX & 70ms Vuruş Flaşları: Kırık piksel şimşek, hilal kesme dalgası, kristal/buz sütunu, kum/hiçlik girdabı, 4 yönlü lazer ve 1:1 sıfır-mixel piksel uyumu',
    ],
  },
  {
    id: 'unified-15-articulated-rigs-v475',
    icon: '👑',
    title: '15/15 Boss Tek 1:1 Eklemli Piksel-Rig & Saf Piksel VFX Standardı',
    badge: 'v4.7.5',
    accentHex: '#f59e0b',
    summary:
      'İlk 8 boss da 9–15. bosslarla birebir aynı 1:1 eklemli piksel-rig, sıfır-boşluk eklem pivotu ve saf piksel VFX standardına yükseltildi; tüm 15 boss artık tek konteynerli birleşik motorla çalışır.',
    bullets: [
      'İlk 8 Boss Eklemli 1:1 Yenileme: Kadim Ağaç Adam (omuzdan bağlı dal kollar), Anka Kuşu & Fırtına Grifonu (boşluksuz omuz kanatları), Dev Slime Kralı (yarı saydam jel + yüzen taç/çekirdek), Yeraltı Solucanı (menteşeli çene + matkap kuyruk), Göksel Çin Ejderhası (menteşeli nefes çenesi + bıyık/pençe), Kül Şövalyesi (yürüyen zırh + pivot büyük kılıç) ve Derin Deniz Krakeni (8 çok eklemli piksel dokunaç)',
      '100% Saf Piksel VFX & 70ms Vuruş Geri Tepmesi: Kök dikenleri, spor bulutları, alev/rüzgâr dalgaları, hortum girdapları, ejderha nefesi ve lav yarıkları dahil tüm 15 boss saldırısı kırık piksel VFX ile çizilir',
    ],
  },
  {
    id: 'terraria-hard-pixel-and-freeze-fix-v476',
    icon: '⚔️',
    title: '9–15. Boss Donma Düzeltmesi & Sert Terraria Piksel-Sanat Yenilemesi',
    badge: 'v4.7.6',
    accentHex: '#22d3ee',
    summary:
      '9–15. bossların sahnede görünmeyip Phaser oyun döngüsünü kilitlemesine yol açan parça anahtarı uyuşmazlığı kökten çözüldü; tüm 15/15 boss şişkin/balon görünümünden gerçek keskin Terraria cel-shading piksel sanatına geçirildi.',
    bullets: [
      '9–15. Boss Kilitlenme Çözümü & Döngü Koruması: Dağların Kalbi, Fırtına Hükümdarı, Ayaz Lordu ve Kızıl Firavun parça anahtarları %100 eşlendi; GameScene, BossEntity ve BossRigRenderer için güvenli try/catch ve NaN koruması eklendi',
      'Sert Terraria Cel-Shading & Keskin Silüetler: Yumuşak pillow-shading ve Scale2x köşe yuvarlaması kaldırıldı; 1–8. bossların tamamı keskin köşeli silüetler, üst-soldan yönlü 5 adımlı ton-kaymalı cel-shading ve kesintisiz 1px iç hatlarla yeniden çizildi',
    ],
  },
  {
    id: 'clean-minimal-rpg-hud-v477',
    icon: '✨',
    title: 'Temiz & Minimal Piksel-RPG HUD Yenilemesi',
    badge: 'v4.7.7',
    accentHex: '#34d399',
    summary:
      'Oyun dünyasını kapatan gereksiz kutu ve uzun metin satırları kaldırıldı; sadeleştirilmiş oyuncu barları, daraltılabilir görev takibi, tek satır biyom/saat çubuğu, ikon-odaklı üst menü ve temiz minimap eklendi.',
    bullets: [
      'Ekran Temizliği: Sol üst dünya kartı ESC Duraklatma ve Ana Menüye taşındı; en alttaki uzun tuş şeridi varsayılan olarak gizlendi (Ayarlar → Alt Kısayol Çubuğunu Göster ile isteğe bağlı açılır)',
      'Minimal RPG Arayüzü: İnce Can/Mana barları + tek satır cüzdan & parlak bekleme ikonları, 1 tıkla daraltılabilen şeffaf görev/tarif takibi, çerçevesiz ve hafifçe solan seçili eşya adı, ikon+ışıklı Akıllı Kazma butonu ve üzerine gelince netleşen minimap',
    ],
  },
  {
    id: 'pro-rpg-modals-polish-v478',
    icon: '🏛️',
    title: 'Ortak Profesyonel RPG Menü Yenilemesi',
    badge: 'v4.7.8',
    accentHex: '#f2b749',
    summary:
      'Üretim, Envanter, Görev Günlüğü, Büyü Kitabı ve Yerleşim & NPC pencereleri ortak 12px+ okunabilir tipografi, yumuşak yuvarlatılmış ince altın/arduvaz RPG çerçeveleri ve temiz görsel hiyerarşiyle yenilendi.',
    bullets: [
      'Üretim & Envanter: Tek satır yatay kaydırılabilir istasyon şeridi, genişletilebilir Kalite Detayı açılır kutusu, boş yuva ve silme ipuçlarının tooltip’e taşınması ve taşmayan istatistik düzeni',
      'Görev, Büyü & NPC: Kompakt öğretici köşe butonu, tek satır ? Sinerji rozeti + doğrudan Q/E/R/F yuva atama butonları, ikonlu mutluluk rozetleri (Biyom/Oda/Komşu) ve dengeli Konut & Hizmetler ızgarası',
    ],
  },
  {
    id: 'png-boss-sprite-sheet-engine-v480',
    icon: '🎞️',
    title: 'Özel 16-Bit PNG Boss Sprite Sheet Motoru',
    badge: 'v4.8.0',
    accentHex: '#a855f7',
    summary:
      'Tüm 15/15 mevcut boss için `public/assets/bosses/` özel şeffaf PNG sprite sheet manifesti, otomatik kare hizalayıcı (anti-jitter), sessiz `BossRigRenderer` geri dönüşü ve modüler segment animasyon desteği eklendi.',
    bullets: [
      'Akıllı PNG Yükleyici & Otomatik Hizalama: Kenardan flood-fill arka plan temizleme, hücre bazlı dar çerçeve (tight bounding-box) normalizasyonu ve NEAREST piksel kaydı ile sıfır titremeli animasyon',
      'Standart & Modüler Segment Desteği: Idle/Attack/Faz 2 geçişleri, 75ms sıcak hasar tinti + ±2px sarsıntı, Yeraltı Solucanı ve Göksel Çin Ejderhası için yönlü baş/gövde/kuyruk zinciri ve %100 hayalet-boss koruması',
    ],
  },
  {
    id: 'boss-4x3-vfx-row-v481',
    icon: '✨',
    title: '4×3 Birleşik Boss PNG & Satır-2 Özel Saldırı VFX',
    badge: 'v4.8.1',
    accentHex: '#f59e0b',
    summary:
      'Tüm 15/15 boss (Yeraltı Solucanı ve Göksel Çin Ejderhası dahil) standart 4×3 PNG sprite sheet düzenine yükseltildi; Satır 2 (kare 8..11) her bossun kendine özgü mermi ve alan saldırı VFX sprite’larını doğrudan oynatır.',
    bullets: [
      'Birleşik 4×3 Düzen (15/15 Boss): Satır 0 idle/hareket veya segment parçaları (0..3), Satır 1 saldırı/Faz 2 (4..7), Satır 2 ise merkez-hizalı 4 özel saldırı VFX / mermi karesi (8..11)',
      'Akıllı Mermi & Alan Efekt Eşleşmesi: Yönlü mermiler uçuş açısına döner, sütun/patlama/kesik efektleri ölçek+solma ile oynar; PNG veya Satır 2 yoksa prosedürel VFX’e sessizce döner',
    ],
  },
  {
    id: 'boss-attack-sync-pure-png-vfx-v482',
    icon: '🔥',
    title: 'Boss Saldırı Senkronu & Saf PNG VFX',
    badge: 'v4.8.2',
    accentHex: '#fb923c',
    summary:
      'İlk 5 bossun saldırı fazları saldırı türüne kilitlendi; Yeraltı Solucanı segment örtüşmesi/kuyruk yönü ve uçan boss zemin & arena sınırları sağlamlaştırıldı.',
    bullets: [
      'Durum-Kilitli Saldırı Fazları: Ağaç Adam, Anka Kuşu, Dev Slime 4 aşamalı zıplama ve Fırtına Kartalı dalış/pençe saldırıları',
      'Yeraltı Solucanı & Uçan Arena Kilidi: Çift yönlü çıkış/dalış enkaz efektleri ve uçan bosslar için 56px zemin & ±300/±210px arena koruması',
    ],
  },
  {
    id: 'stylized-svg-articulated-rig-v500',
    icon: '✨',
    title: 'Stilize SVG + Eklemli 2D Rig Sanat Motoru',
    badge: 'v5.0.0',
    accentHex: '#38bdf8',
    summary:
      'Harici PNG sprite sheet yüklemesi tamamen kaldırıldı; %100 kod tabanlı 2× SVG doku motoru, eklemli karakter/boss rigleri, 4 aşamalı dövüş animasyonu ve sinematik ADD ışık/VFX katmanı devreye alındı.',
    bullets: [
      '2× SVG → CanvasTexture Motoru & Eklemli Kahraman: Keskin koyu konturlu, katmanlı zırhlı, 3 parçalı fiziksel pelerinli ve 4 aşamalı (Back.Out hazırlık → Expo.Out darbe + ışıklı smear arkı → hit-stop → Cubic.Out toparlanma) salınımlı yeni kahraman',
      'Vitrin Bosslar, Orman Dünyası & Modern VFX: Fırtına Kartalı ve Obsidyen Kül Şövalyesi tam eklemli SVG riglere geçti; Başlangıç Ormanı yeni dokular, sarkan çimen kenarları, 3. sisli paralaks bandı ve ateş böcekleriyle yenilendi',
    ],
  },
  {
    id: 'real-pixel-sprite-engine-v510',
    icon: '⚔️',
    title: 'Gerçek 16-Bit Piksel-Sanat Sprite Motoru & Mağara Işığı',
    badge: 'v5.1.0',
    accentHex: '#4ade80',
    summary:
      'Bozuk SVG karakter/boss/ağaç çizimleri temizlendi; 66 adet gerçek CC0 16-bit piksel-sanat PNG sprite sheet, NEAREST filtreleme, otomatik ayak-pivot ölçekleme ve okunaklı mağara aydınlatması eklendi.',
    bullets: [
      'Hero Knight, Orman Paralaksı & Tüm Yaratıklar: Kahraman (idle/run/jump/fall/attack1-2/hit/death), güneşli orman paralaks katmanları ve 9 düşman ailesi (Slime, Bat, Skeleton, Goblin, Mushroom, Rat, Boar, Bee, Flying Eye) gerçek 16-bit animasyonlarla canlandı',
      '7 Dev Piksel Boss & Mağara Feneri: Kül Şövalyesi, Kızıl Firavun, Ayaz Lordu, Kara Uçurum, Altın Taçlı Dev Su Slime’ı, Hiçlik Gözü ve Kadim Kök Muhafızı dev piksel-sanat sprite sheetlerine geçti; mağaralar artık zifiri siyah yerine sıcak fener ışığıyla atmosferik ve okunaklı',
    ],
  },
  {
    id: 'modular-png-tile-override-v511',
    icon: '🧱',
    title: 'Modüler PNG Blok & Duvar Override Motoru',
    badge: 'v5.1.1',
    accentHex: '#38bdf8',
    summary:
      '22 temel blok ve 8 arka plan duvarı için genişletilebilir yerel PNG override manifesti, canlı WORLD_TILE_ATLAS enjeksiyonu, NEAREST keskin piksel ölçekleme ve otomatik prosedürel yedekleme eklendi.',
    bullets: [
      '30 Blok & Duvar PNG Override + 1:1 Envanter Uyumu: `/sprites/hazir_tiles/<key>.png` dosyaları açılışta sessizce yüklenip 16×16 NEAREST dokulara dönüştürülür; hem dünya chunk’ları hem envanter/üretim simgeleri aynı piksel dokuyu paylaşır',
      'Genişletilebilir & Sıfır Hata Fallback: Eksik veya yüklenemeyen PNG dosyaları oyunu kesintiye uğratmadan mevcut prosedürel piksel çizimlere sessizce geri döner; yeni blok/dekor/eşya eklemek tek satırdır',
    ],
  },
  {
    id: 'parca2-biome-trees-decor-v512',
    icon: '🌲',
    title: 'Parça 2: Biyom Blokları, Ağaçlar & Çevre Objeleri PNG Motoru',
    badge: 'v5.1.2',
    accentHex: '#22c55e',
    summary:
      '55 yeni özel piksel PNG (25 biyom bloğu, su/lav sıvıları, 5 biyom duvarı, 4 şeffaf tam ağaç ve 19 fidan/çevre objesi) NEAREST keskin piksel ve taban/tavan hizalama kilidiyle dünyaya bağlandı.',
    bullets: [
      '4 Biyom Ağacı & 19 Çevre Objesi Hizalaması: Orman, Kül, Çam ve Palmiye ağaçları `originX=0.5, originY=1.0` ile kökten zemine tam oturur; tüm zemin bitkileri/fidanlar zemine, `stalactite` tavana (`originY=0.0`), `cobweb` ise köşe karosuna temiz yerleşir',
      '27 Biyom Bloğu, 5 Duvar & Yarı Saydam Sıvılar: Buzul, Fırtına, Hiçlik, Kızıl Harabe ve Kara Uçurum blok/duvarları ile yarı saydam köpüklü su ve parlak lav dokuları otomatik yedeklemeyle çalışır',
    ],
  },
  {
    id: 'parca3-dungeon-furniture-trophies-v513',
    icon: '🏰',
    title: 'Parça 3: Zindan Blokları, Mobilyalar, Kapılar & Kupalar',
    badge: 'v5.1.3',
    accentHex: '#f59e0b',
    summary:
      '40 yeni piksel PNG (13 zindan/yapı bloğu ve duvarı, 15 sandık/mobilya/tuzak/kapı/halat ve 12 Boss & Yankı Kupası) toplam 125 PNG override motoruna NEAREST keskin hizalamayla bağlandı.',
    bullets: [
      'Çok Karolu Kapı, Platform & Kesintisiz Halat: 1×2 / 1×3 dikey kapılar `wooden_door_closed_tall` ve `wooden_door_open_tall` ile esnemeden native çözünürlükte çizilir; platform üst kenara (`originY=0.0`), halatlar dikey boşluksuz (`y=0..16`) oturur',
      '13 Yapı/Zindan Bloğu, Mobilyalar & 12 Boss Kupası: Sandıklar, masa/sandalye/yatak, meşale, tapınak sütunu, diken tuzağı ve 12 kupa tabandan zemine (`originY=1.0`) kilitlenir; `ether_pool_block` mevcut ışık yayılımını korur',
    ],
  },
  {
    id: 'parca4-item-icons-v514',
    icon: '🧪',
    title: 'Parça 4: 76 Özel Piksel Eşya İkonu PNG Motoru',
    badge: 'v5.1.4',
    accentHex: '#ec4899',
    summary:
      '76 yeni piksel eşya ikonu PNG’si (odun/malzeme, 14 külçe, 11 iksir, 12 öz/maden, 15 mühür/çekirdek, 10 balık ve 6 değerli taş) hem tüm arayüzlere hem yere düşen eşyalara en-boy oranı korunarak bağlandı.',
    bullets: [
      'Tek Kaynak Arayüz + Esnemeyen Piksel Oranı: Envanter, hotbar, üretim, sandık, mağaza, ansiklopedi ve ipuçlarında `object-contain` + `pixelated` keskinlikle çizilir; yükleme hatasında sessizce prosedürel yedeğe düşer',
      'Yere Düşen Eşyalar, Elde Tutulan Eşya & Müze Kaidesi: `GameScene.preload()` içinde sessiz doğrulamayla yüklenen 76 PNG, `FilterMode.NEAREST` ve orantılı ölçekle dünyada canlı görünür',
    ],
  },
  {
    id: 'parca5-enemy-sprites-v515',
    icon: '👾',
    title: 'Parça 5: 35 Özel Piksel Düşman & Miniboss PNG Motoru',
    badge: 'v5.1.5 YENİ',
    accentHex: '#a855f7',
    summary:
      '35 yeni piksel düşman ve zindan miniboss PNG’si (10 uçan/süzülen ruh ve elemental, 8 golem/dev/bekçi, 6 zindan minibossu ve 11 kalkanlı/mızraklı/keskin nişancı/suikastçı) dünya çizimine ve Ansiklopedi Bestiary kartlarına bağlandı.',
    bullets: [
      'Doğru Yön & Hizalama: Tüm asimetrik Parça 5 PNG’leri sola bakan varsayılan yönle `flipX`, 10 uçan düşman `(0.5, 0.5)` merkez origin, 25 yer düşmanı/miniboss `(0.5, 1.0)` ayak hizası ve `FilterMode.NEAREST` ile çizilir',
      'Canlı Hareket, Miniboss Ölçeği & Bestiary: Yürüyüş/süzülme salınımı, saldırı hamlesi, hasar flaşı ve `miniboss_*` / `colossus` büyük ölçek hiyerarşisi korundu; eksik PNG durumunda sessizce mevcut piksel/prosedürel yedeğe düşer',
    ],
  },
];

export function ReleaseNotesModal({ onClose }: ReleaseNotesModalProps) {
  const handleClose = () => {
    soundEngine.playSfx('ui_click', { fromUserGesture: true });
    onClose();
  };

  return (
    <RpgModalShell
      testId="release-notes-modal"
      closeBtnTestId="release-notes-close-btn"
      title="v5.1.5 — Parça 5: 35 Özel Piksel Düşman & Miniboss PNG Motoru"
      subtitle="Elemental Sandbox RPG v5.1.5 · 125 Dünya + 76 Eşya + 35 Düşman PNG · NEAREST & Bestiary · Esc"
      accentHex="#a855f7"
      icon={<span className="font-mono text-sm font-black text-[#e9d5ff]">👾</span>}
      maxWidthClass="max-w-3xl"
      heightClass="max-h-[92dvh]"
      zIndexClass="z-50"
      bodyClassName="rpg-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-4"
      onClose={handleClose}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9fb2cf]">
          <span>
            Eski v0.3.3 – v5.1.4 kayıtların ve .json yedeklerin sıfır veri kaybıyla açılır.
          </span>
          <button
            type="button"
            data-testid="release-notes-ok-btn"
            onClick={handleClose}
            className="rpg-btn-emerald cursor-pointer px-4 py-1 text-xs font-bold"
          >
            Tamam
          </button>
        </div>
      }
    >
      <div className="mb-3 rounded-lg border border-[#a855f7]/45 bg-[#1b0f2a]/90 px-3.5 py-2.5 text-xs text-[#cbd8eb]">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="font-extrabold text-[#e9d5ff]">
            ✦ Elemental Sandbox RPG v5.1.5 — 236 Özel Piksel PNG Varlığı (125 Dünya + 76 Eşya + 35 Düşman)
          </span>
          <span className="rounded border border-[#a855f7]/55 bg-[#2e1647] px-2 py-0.5 font-mono text-xs font-bold text-[#e9d5ff]">
            35 Düşman/Miniboss · NEAREST · Bestiary
          </span>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-[#d6e2f2]">
          10 uçan/süzülen ruh-elemental, 8 golem/colossus/bekçi, 6 zindan minibossu ve 11 özel
          muhafız/mızraklı/keskin nişancı/suikastçı PNG’si; yön çevirme, zemin hizası, hareket
          salınımı, hasar flaşı ve Bestiary kartlarıyla birlikte oyuna entegre edildi.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {FINAL_FEATURE_CARDS.map((card) => (
          <article
            key={card.id}
            data-testid={`release-card-${card.id}`}
            className="rpg-subpanel flex min-w-0 flex-col p-3"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#24344f] pb-1.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <span aria-hidden="true" className="shrink-0 text-sm">
                  {card.icon}
                </span>
                <h3
                  style={{ color: card.accentHex }}
                  className="truncate text-xs font-extrabold tracking-wide"
                >
                  {card.title}
                </h3>
              </div>
              <span
                style={{ borderColor: card.accentHex, color: card.accentHex }}
                className="shrink-0 border bg-[#0b1324] px-1.5 py-0.5 font-mono text-[9.5px] font-bold"
              >
                {card.badge}
              </span>
            </div>
            <p className="mt-1.5 text-[11px] leading-snug text-[#d6e4f7]">{card.summary}</p>
            <ul className="mt-1.5 space-y-1 text-[10.5px] leading-snug text-[#9fb2cf]">
              {card.bullets.map((line) => (
                <li key={line} className="flex items-start gap-1.5">
                  <span style={{ color: card.accentHex }} className="shrink-0 font-bold">
                    •
                  </span>
                  <span className="min-w-0">{line}</span>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </RpgModalShell>
  );
}
