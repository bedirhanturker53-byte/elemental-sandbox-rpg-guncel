import { soundEngine } from '../audio/SoundEngine';
import type { KeyBindings } from '../core/EventBus';
import { formatKeyCodeLabel } from '../core/SettingsManager';
import { RpgModalShell } from './components/RpgModalShell';

interface ControlsHelpModalProps {
  readonly keyBindings: KeyBindings;
  readonly onClose: () => void;
}

interface ControlRow {
  readonly keys: string;
  readonly desc: string;
}

/**
 * Unified v4.0.0 Pixel-RPG Controls & Gameplay Reference Modal.
 * Accessible from Main Menu, Pause Menu, HUD `?` button, or `H` hotkey.
 * Reflects live remapped keybindings from SettingsManager.
 */
export function ControlsHelpModal({ keyBindings, onClose }: ControlsHelpModalProps) {
  const left = formatKeyCodeLabel(keyBindings.moveLeft);
  const right = formatKeyCodeLabel(keyBindings.moveRight);
  const jump = formatKeyCodeLabel(keyBindings.jump);
  const pause = formatKeyCodeLabel(keyBindings.pause);
  const dev = formatKeyCodeLabel(keyBindings.toggleDevTools);
  const spells = [
    formatKeyCodeLabel(keyBindings.spell1),
    formatKeyCodeLabel(keyBindings.spell2),
    formatKeyCodeLabel(keyBindings.spell3),
    formatKeyCodeLabel(keyBindings.spell4),
  ].join(' / ');

  const movementRows: readonly ControlRow[] = [
    {
      keys: `${left} / ${right} · ←/→`,
      desc: 'Sola/sağa yürü · Rüzgâr Çizmesiyle 0.65 sn koşunca Sprint açılır',
    },
    {
      keys: jump,
      desc: 'Zıpla · Bulut Şişesi / Gökyüzü Kanadıyla Çift Zıplama & Süzülme · Pençeyle Duvar Zıplama',
    },
    {
      keys: 'Duvar Tutunma',
      desc: 'Tırmanma Pençesiyle düşerken duvara yaslanıp yavaş kay',
    },
    { keys: 'W / S · ↑/↓', desc: 'Tırmanma Halatı tırman · Platformdan aşağı in' },
    { keys: 'G · Sağ Tık', desc: 'Demir Kanca fırlat (15 karo menzil · Zıpla: bırak)' },
    { keys: 'V', desc: 'Kuşanılı Bineği çağır / in (Bulut Süzücüsü: Zıpla ile uç)' },
    { keys: 'Shift', desc: 'Atılma (Dash · kısa dokunulmazlık I-Frame)' },
    { keys: '1 – 0 · Tekerlek', desc: '10 yuvalı hotbar seçimi' },
  ];

  const combatRows: readonly ControlRow[] = [
    {
      keys: 'Sol Tık (3’lü Kombo)',
      desc: 'Kılıç/Hançer/Büyük Kılıç/Çekiç 0.7s içinde 3. vuruşta güçlü Bitirici Darbe (×1.28) vurur',
    },
    {
      keys: '🪃 Bumerang',
      desc: 'Fırlatıldığında sekip döner · Dönüşte +%15 hasar · Epik+ kalitede 2 adet havada olabilir',
    },
    {
      keys: '🪀 Yoyo (Basılı Tut)',
      desc: 'Sol Tık basılı tutarak imleci takip ettir · Bırakınca veya süre dolunca geri çekilir',
    },
    {
      keys: '✦ Çağrı Asası',
      desc: 'Sol Tık: Minyon çağır (kaliteye göre 1–4 slot) · Sağ Tık: Tüm minyonları geri çağır',
    },
    {
      keys: '🏹 Özel Oklar',
      desc: 'Alev, Buz, Delici ve Yıldırım okları yay/arbalet ateşlerken Sadak/çantadan otomatik tüketilir',
    },
    {
      keys: '🪄 Asa / 📖 Kitap',
      desc: 'Asa Q/E/R/F büyülerini güçlendirir · Büyü Kitabı bağlı büyüyü bağımsız ateşler',
    },
    {
      keys: 'Sağ Tık (Özel/Blok)',
      desc: 'Silah özel saldırısı / Kalkan Blok & Parry · Yemek/iksir kullan · Balıkçılık Kasası aç',
    },
    { keys: spells, desc: '4 değiştirilebilir elemental büyü yuvasını kullan' },
  ];

  const worldRows: readonly ControlRow[] = [
    {
      keys: 'Yan El Işık',
      desc: 'Meşale veya Feneri Envanterdeki Yan El yuvasına tak — mağarada elinde dinamik ışık taşır',
    },
    {
      keys: 'Ctrl (Akıllı Kazma)',
      desc: 'Akıllı Kazma (Serbest Kazma) Aç/Kapat — 3 blok tünel ve ağaç kesimi',
    },
    {
      keys: 'Balta ↔ Kazma',
      desc: 'Ağaç gövdesi Balta ile · Maden/blok/diken Kazma ile kırılır',
    },
    {
      keys: '🎣 Olta Kullanımı',
      desc: 'Suya Sol veya Sağ Tıkla şamandıra at · “!” uyarısında tekrar tıkla · Yağmurda +%20 nadir/kasa',
    },
    {
      keys: '🌀 Boyutsal Kese',
      desc: 'Boyutsal Bağlantı Kesesini herhangi bir Sandığa Sağ Tıkla mühürle; her yerden eriş',
    },
    {
      keys: 'Sağ Tık (İnşa & Tarım)',
      desc: 'Blok/istasyon/taret koy · Çapala, tohum ek, sula, hayvan besle · Kasa aç',
    },
    {
      keys: '🐾 Yoldaş & 🐎 Binek',
      desc: 'Envanter (I) yuvalarına tak — Yoldaş mağarada ışık & pasif aura, Binek [V] hız/uçuş sağlar',
    },
  ];

  const shortcutRows: readonly ControlRow[] = [
    { keys: 'I · Shift + Tık', desc: 'Envanter, Ekipman & Statlar · Shift+Tık: Sadak/Sandık/Çanta/Keseler arası hızlı aktarım' },
    { keys: 'Ctrl/Alt+Tık · 🗑', desc: 'Envanterde tek tıkla Çöp Yuvasına gönder veya 🗑 Hızlı Sil modunu aç' },
    { keys: 'C · B', desc: 'Üretim / Mücevher Yontma · Büyü Kitabı (24 Büyü & 8 Kombo)' },
    { keys: 'M · Tab · S/M/L', desc: 'Dünya Haritası (Yol Taşları) · Minimap Gizle/Aç & S/M/L boyut seçici' },
    { keys: '🏆 Başarımlar', desc: 'HUD veya Duraklat menüsünden 5 kategoride 24 başarımı ve ödülleri takip et' },
    { keys: 'J (Görev Günlüğü)', desc: 'Aktif görevler · İstediğin zaman “Eğitimi Yeniden Başlat” butonuyla rehberi aç' },
    { keys: 'N · K', desc: 'Yerleşim / NPC Mutluluğu · Kadim Kodeks (Koleksiyon & Eşya İncele)' },
    { keys: '+ / -', desc: 'Kamera Yakınlaştırma (1.50x – 3.00x · 0.25x adım)' },
    { keys: `H · ${pause} · ${dev}`, desc: 'Kontroller Yardımı · Duraklat · DevTools' },
  ];

  const wiringRows: readonly ControlRow[] = [
    { keys: 'Bakır Anahtar', desc: 'Tıkla/sürükle ile ayrı kablo katmanına Bakır Kablo döşe' },
    { keys: 'Kablo Kesici', desc: 'Döşeli kabloyu sök (kablo envantere döner)' },
    { keys: 'Şalter (Sağ Tık)', desc: 'Bağlı devrelere sinyal dalgası gönder (Kapı/Lamba/Köprü)' },
    { keys: 'Basınç Plakası', desc: 'Oyuncu veya düşman bastığında otomatik sinyal gönderir' },
    { keys: 'Zamanlayıcı', desc: 'Periyodik sinyal: Kapalı → 1sn → 3sn → Kapalı' },
    { keys: 'Kablo Görünümü', desc: 'Anahtar/Kesici eldeyken veya HUD ⚡ Kablo tuşuyla hatları gör' },
  ];

  const touchRows: readonly ControlRow[] = [
    { keys: 'Sol Joystick', desc: 'Yürüme, halata tırmanma ve platformdan inme' },
    { keys: 'Zıpla / Atıl', desc: 'Sağ alt kümeden zıpla ve atılma yap' },
    { keys: '🪝 Kanca', desc: 'Demir Kanca envanterdeyse sağ alt tuştan fırlat' },
    { keys: '🐎 Binek', desc: 'Binek kuşanılıysa tek dokunuşla bin veya in' },
    { keys: 'Saldır / Özel', desc: 'Kaz, saldır, blok yap, olta at veya seçili bloğu koy' },
    { keys: 'Ekrana Dokun', desc: 'Dokunduğun karoya nişan al, kaz, olta at veya koy' },
    { keys: '🎯 Akıllı', desc: 'Akıllı Kazma modunu aç/kapat (basılı tutarak tünel aç)' },
  ];

  const handleClose = () => {
    soundEngine.playSfx('ui_click', { fromUserGesture: true });
    onClose();
  };

  return (
    <RpgModalShell
      testId="controls-help-modal"
      closeBtnTestId="controls-help-close-btn"
      title="Kontroller & Hızlı Rehber"
      subtitle="PC klavye+fare ve Mobil dokunmatik kontroller · Kapatmak için Esc"
      accentHex="#f2b749"
      icon={<span className="font-mono text-sm font-black text-[#fde68a]">?</span>}
      maxWidthClass="max-w-3xl"
      heightClass="max-h-[92dvh]"
      zIndexClass="z-50"
      bodyClassName="rpg-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-4"
      onClose={handleClose}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9fb2cf]">
          <span>
            İpucu: Kontrol modunu (Otomatik / PC / Mobil) ve ölçeği Ayarlar&apos;dan değiştirebilirsin.
          </span>
          <span className="border border-[#f2b749]/60 bg-[#271e0c] px-2 py-0.5 font-mono text-[10.5px] font-bold text-[#fde68a]">
            v4.4.0
          </span>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <SectionCard title="Hareket & Hotbar" accentClass="text-[#6ee7b7]" rows={movementRows} />
        <SectionCard
          title="Savaş & Element Büyüleri"
          accentClass="text-[#fca5a5]"
          rows={combatRows}
        />
        <SectionCard
          title="Dünya, Balıkçılık & Ekipman"
          accentClass="text-[#fde68a]"
          rows={worldRows}
        />
        <SectionCard
          title="Paneller, Çanta & Kısayollar"
          accentClass="text-[#93c5fd]"
          rows={shortcutRows}
        />
        <SectionCard
          title="Mekanik & Kablolama"
          accentClass="text-[#fb923c]"
          rows={wiringRows}
        />
        <SectionCard
          title="Mobil Dokunmatik Kontroller"
          accentClass="text-[#c084fc]"
          rows={touchRows}
        />
      </div>
    </RpgModalShell>
  );
}

function SectionCard({
  title,
  accentClass,
  rows,
}: {
  readonly title: string;
  readonly accentClass: string;
  readonly rows: readonly ControlRow[];
}) {
  return (
    <section className="rpg-subpanel p-3">
      <h3
        className={`mb-2 border-b border-[#24344f] pb-1.5 text-xs font-extrabold tracking-wider uppercase ${accentClass}`}
      >
        {title}
      </h3>
      <ul className="space-y-2 text-xs">
        {rows.map((row) => (
          <li key={row.keys} className="flex items-start justify-between gap-2">
            <kbd className="shrink-0 border border-[#3a4f73] bg-[#0b1322] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#f4f7fb] shadow-[0_2px_0_rgba(5,9,18,0.8)]">
              {row.keys}
            </kbd>
            <span className="text-right text-[11px] leading-snug text-[#cbd8eb]">{row.desc}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
