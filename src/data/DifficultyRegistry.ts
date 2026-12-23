import type { DifficultyId, DifficultyProfile } from './types';

export const DIFFICULTY_ORDER: readonly DifficultyId[] = Object.freeze([
  'normal',
  'expert',
  'master',
  'hardcore',
]);

const DIFFICULTY_DEFINITIONS: Readonly<Record<DifficultyId, DifficultyProfile>> = Object.freeze({
  normal: Object.freeze({
    id: 'normal',
    name: 'Normal',
    shortDescription: 'Dengeli keşif, üretim ve savaş deneyimi. Standart düşman ve boss gücü.',
    badgeColor: '#22c55e',
    enemyHpMultiplier: 1.0,
    enemyDamageMultiplier: 1.0,
    enemySpeedMultiplier: 1.0,
    enemyAttackCooldownMultiplier: 1.0,
    bossHpMultiplier: 1.0,
    bossDamageMultiplier: 1.0,
    bossAttackCooldownMultiplier: 1.0,
    bossExtraProjectiles: 0,
    eliteChanceBonus: 0,
    xpMultiplier: 1.0,
    copperMultiplier: 1.0,
    lootDropChanceMultiplier: 1.0,
    bonusAncientTokensOnBoss: 0,
    permadeath: false,
  }),
  expert: Object.freeze({
    id: 'expert',
    name: 'Uzman',
    shortDescription:
      '🔥 Düşman & Boss +%45 Can, Boss +%28 Hasar ve %12 daha hızlı saldırı. +%60 Bakır, +%30 XP/Ganimet ve 3 Özel Uzman Boss Aksesuarı!',
    badgeColor: '#f97316',
    enemyHpMultiplier: 1.45,
    enemyDamageMultiplier: 1.35,
    enemySpeedMultiplier: 1.1,
    enemyAttackCooldownMultiplier: 0.9,
    bossHpMultiplier: 1.45,
    bossDamageMultiplier: 1.28,
    bossAttackCooldownMultiplier: 0.88,
    bossExtraProjectiles: 1,
    eliteChanceBonus: 0.08,
    xpMultiplier: 1.3,
    copperMultiplier: 1.6,
    lootDropChanceMultiplier: 1.3,
    bonusAncientTokensOnBoss: 1,
    permadeath: false,
  }),
  master: Object.freeze({
    id: 'master',
    name: 'Usta',
    shortDescription:
      'Acımasız elitler, ölümcül boss saldırıları ve en yüksek ganimet çarpanları.',
    badgeColor: '#f59e0b',
    enemyHpMultiplier: 2.2,
    enemyDamageMultiplier: 1.85,
    enemySpeedMultiplier: 1.2,
    enemyAttackCooldownMultiplier: 0.8,
    bossHpMultiplier: 2.35,
    bossDamageMultiplier: 1.9,
    bossAttackCooldownMultiplier: 0.75,
    bossExtraProjectiles: 2,
    eliteChanceBonus: 0.16,
    xpMultiplier: 1.75,
    copperMultiplier: 1.85,
    lootDropChanceMultiplier: 1.5,
    bonusAncientTokensOnBoss: 2,
    permadeath: false,
  }),
  hardcore: Object.freeze({
    id: 'hardcore',
    name: 'Hardcore',
    shortDescription:
      'Uzman üstü zorluk ve yüksek ödüller — fakat tek can! Öldüğünde bu dünya kaydı kalıcı olarak silinir.',
    warningText:
      'UYARI: Hardcore modunda karakterin öldüğünde bu dünyanın kayıt slotu kalıcı olarak silinir!',
    badgeColor: '#ef4444',
    enemyHpMultiplier: 1.6,
    enemyDamageMultiplier: 1.5,
    enemySpeedMultiplier: 1.12,
    enemyAttackCooldownMultiplier: 0.88,
    bossHpMultiplier: 1.7,
    bossDamageMultiplier: 1.55,
    bossAttackCooldownMultiplier: 0.82,
    bossExtraProjectiles: 1,
    eliteChanceBonus: 0.1,
    xpMultiplier: 1.6,
    copperMultiplier: 1.75,
    lootDropChanceMultiplier: 1.4,
    bonusAncientTokensOnBoss: 2,
    permadeath: true,
  }),
});

export function getAllDifficultyProfiles(): readonly DifficultyProfile[] {
  return DIFFICULTY_ORDER.map((id) => DIFFICULTY_DEFINITIONS[id]);
}

export function getDifficultyProfileById(id: DifficultyId): DifficultyProfile {
  return DIFFICULTY_DEFINITIONS[id];
}
