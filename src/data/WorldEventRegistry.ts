import type { BaseElementId, WorldEventDefinition, WorldEventId } from './types';

export const STORM_ELEMENT_LABELS: Readonly<Record<BaseElementId, string>> = Object.freeze({
  fire: 'Ateş Fırtınası',
  water: 'Su Fırtınası',
  earth: 'Toprak Fırtınası',
  air: 'Hava Fırtınası',
});

export const STORM_ELEMENT_COLORS: Readonly<Record<BaseElementId, string>> = Object.freeze({
  fire: '#f97316',
  water: '#38bdf8',
  earth: '#84cc16',
  air: '#e0f2fe',
});

/**
 * Frozen Phase 6.4 World Event Registry (MASTER_GDD Section 13.2).
 * 3 Major events (mutually exclusive & boss-safe) + 1 Minor event (Traveling Merchant, can overlap major).
 */
export const WORLD_EVENT_DEFINITIONS: readonly WorldEventDefinition[] = Object.freeze([
  Object.freeze({
    id: 'meteor_shower',
    name: 'Meteor Yağmuru',
    category: 'major',
    description:
      'Gece göğünden yıldız taşları düşer. Güvenli yüzey noktalarına 2–3 meteor çarpar ve parlayan Meteor Cevheri damarları bırakır.',
    warningText: '☄ Gökyüzü alevleniyor! Meteor Yağmuru başlamak üzere...',
    warningDurationSec: 6,
    activeDurationSec: 45,
    cooldownSec: 180,
    nightOnly: true,
    accentHex: '#a855f7',
  }),
  Object.freeze({
    id: 'blood_night',
    name: 'Kanlı Gece',
    category: 'major',
    description:
      'Kızıl ay gökyüzünü boyar. Düşman doğma sıklığı, üst sınırı (+4) ve Elit şansı belirgin şekilde yükselir.',
    warningText: '🩸 Ay kızıla bürünüyor! Kanlı Gece yaklaşıyor...',
    warningDurationSec: 6,
    activeDurationSec: 90,
    cooldownSec: 240,
    nightOnly: true,
    requiredWorldFlag: 'root_guardian_defeated',
    accentHex: '#ef4444',
  }),
  Object.freeze({
    id: 'elemental_storm',
    name: 'Element Fırtınası',
    category: 'major',
    description:
      'Dört temel elementten biri gökyüzünü sarar; ilgili elementin yoğunluğu ve o elemente ait düşmanların görülme sıklığı artar.',
    warningText: '⚡ Hava elektrikleniyor! Bir Element Fırtınası kopmak üzere...',
    warningDurationSec: 6,
    activeDurationSec: 75,
    cooldownSec: 200,
    nightOnly: false,
    accentHex: '#38bdf8',
  }),
  Object.freeze({
    id: 'blizzard_event',
    name: 'Tipi Fırtınası',
    category: 'major',
    description:
      'Kuzeyden gelen şiddetli ayaz fırtınası yüzeyi kar ve buzla kaplar; Buz düşmanları yüzeyde sıkça belirir ve Ayaz Özü toplama fırsatı artar.',
    warningText: '❄️ Kuzeyden buz gibi bir rüzgâr yükseliyor! Tipi Fırtınası başlamak üzere...',
    warningDurationSec: 6,
    activeDurationSec: 75,
    cooldownSec: 200,
    nightOnly: false,
    accentHex: '#38bdf8',
  }),
  Object.freeze({
    id: 'thunderstorm_event',
    name: 'Gök Gürültülü Fırtına',
    category: 'major',
    description:
      'Şiddetli şimşek fırtınası gökyüzünü karanlık bulutlarla kaplar; sağanak yağmur açık tarlaları sular, ufukta şimşekler çakar ve Yıldırım düşmanları sıkça belirir.',
    warningText: '⛈️ Gökyüzü kararıyor ve şimşekler çakıyor! Gök Gürültülü Fırtına başlamak üzere...',
    warningDurationSec: 6,
    activeDurationSec: 75,
    cooldownSec: 200,
    nightOnly: false,
    accentHex: '#facc15',
  }),
  Object.freeze({
    id: 'traveling_merchant',
    name: 'Gezgin Tüccar',
    category: 'minor',
    description:
      'Nadir eşyalar taşıyan Gezgin Tüccar Vael kısa süreliğine yerleşime uğrar; her ziyarette dönüşümlü stok sunar.',
    warningText: '🧳 Ufukta bir kervan göründü! Gezgin Tüccar yerleşime geliyor...',
    warningDurationSec: 4,
    activeDurationSec: 120,
    cooldownSec: 150,
    nightOnly: false,
    accentHex: '#c084fc',
  }),
]);

const EVENT_BY_ID = new Map<WorldEventId, WorldEventDefinition>();
for (const def of WORLD_EVENT_DEFINITIONS) {
  EVENT_BY_ID.set(def.id, def);
}

export function getWorldEventById(id: WorldEventId): WorldEventDefinition | undefined {
  return EVENT_BY_ID.get(id);
}

export function getAllWorldEvents(): readonly WorldEventDefinition[] {
  return WORLD_EVENT_DEFINITIONS;
}
