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
    badge: 'v4.6.4 YENİ',
    accentHex: '#22d3ee',
    summary:
      'Telefonlarda tek satır kompakt Mod/Atıl çubuğu ile Büyü–Mod çakışması giderildi; tabletlerde üst bar taşması ve alt kenar boşlukları iyileştirildi.',
    bullets: [
      'Serbest / Kaz-Saldır / ATIL butonları telefonda tek satırda (flex-nowrap) sabitlenir ve 4’lü büyü çubuğuyla arasında en az 12px net boşluk bırakır; kayıtlı hazır profiller otomatik güncellenir',
      'Tabletlerde üst sağ kısayollar kompakt ☰ Menü çekmecesinde toplanır (PT / Ses / Duraklat asla kesilmez) ve alt kontroller için ferah alt kenar boşluğu eklenir',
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
      title="v4.6.4 — Telefon & Tablet Yerleşim İnce Ayarı"
      subtitle="Elemental Sandbox RPG v4.6.4 · Tek Satır Mod/Atıl, Çakışmasız Büyü Boşluğu & Kompakt Tablet Üst Çubuğu · Kapatmak için Esc"
      accentHex="#22d3ee"
      icon={<span className="font-mono text-sm font-black text-[#a5f3fc]">📐</span>}
      maxWidthClass="max-w-3xl"
      heightClass="max-h-[92dvh]"
      zIndexClass="z-50"
      bodyClassName="rpg-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-4"
      onClose={handleClose}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9fb2cf]">
          <span>
            Eski v0.3.3 – v4.6.3 kayıtların ve .json yedeklerin sıfır veri kaybıyla açılır.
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
      <div className="mb-3 border border-[#0e7490] bg-[#0c1f29] px-3 py-2 text-xs text-[#cbd8eb]">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="font-extrabold text-[#a5f3fc]">
            ✦ Elemental Sandbox RPG v4.6.4 — Telefon &amp; Tablet Yerleşim İnce Ayarı
          </span>
          <span className="border border-[#22d3ee]/60 bg-[#0d2c3a] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#cffafe]">
            Tek Satır Modlar · Tablet ☰ Menü · Alt Boşluk
          </span>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-[#d6e2f2]">
          Telefonlarda büyü çubuğu ile Serbest / Kaz-Saldır / ATIL butonları arasındaki çakışma
          giderildi; tabletlerde üst sağ Playtest / Ses / Duraklat butonlarının taşması engellendi
          ve alt dokunmatik kontroller ekran kenarından ferahça yukarı alındı.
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
