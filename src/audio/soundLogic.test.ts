import assert from 'node:assert/strict';
import test from 'node:test';
import { TypedEventBus, type AppEventMap } from '../core/EventBus';
import { SettingsManager } from '../core/SettingsManager';
import {
  ALL_SOUND_EFFECT_IDS,
  computeChannelGain,
  resolveAmbientTrack,
  resolveMusicTrack,
  SfxThrottleTracker,
} from './soundLogic';
import { SoundEngine } from './SoundEngine';

test('computeChannelGain clamps volumes to [0, 1] and zeroes output when muted', () => {
  assert.equal(computeChannelGain(0.8, 0.5, false), 0.4);
  assert.equal(computeChannelGain(0.8, 0.5, true), 0);
  assert.equal(computeChannelGain(1.8, 1.4, false), 1);
  assert.equal(computeChannelGain(-0.5, 0.9, false), 0);
  assert.equal(computeChannelGain(Number.NaN, 0.8, false), 0);
});

test('resolveMusicTrack enforces strict priority: MENU > boss > event > underground > night > day_surface', () => {
  assert.equal(
    resolveMusicTrack({
      gameState: 'MENU',
      isBossActive: true,
      activeMajorEventId: 'blood_night',
      isNight: true,
      layer: 'lava_world',
    }),
    'menu'
  );

  assert.equal(
    resolveMusicTrack({
      gameState: 'PLAYING',
      isBossActive: true,
      activeMajorEventId: 'blood_night',
      isNight: true,
      layer: 'underground',
    }),
    'boss'
  );

  assert.equal(
    resolveMusicTrack({
      gameState: 'PLAYING',
      isBossActive: false,
      activeMajorEventId: 'elemental_storm',
      isNight: true,
      layer: 'deep_caverns',
    }),
    'event'
  );

  assert.equal(
    resolveMusicTrack({
      gameState: 'PLAYING',
      isBossActive: false,
      activeMajorEventId: null,
      isNight: false,
      layer: 'deep_caverns',
    }),
    'underground'
  );

  assert.equal(
    resolveMusicTrack({
      gameState: 'PLAYING',
      isBossActive: false,
      activeMajorEventId: null,
      isNight: true,
      layer: 'surface',
    }),
    'night'
  );

  assert.equal(
    resolveMusicTrack({
      gameState: 'PLAYING',
      isBossActive: false,
      activeMajorEventId: null,
      isNight: false,
      layer: 'surface',
    }),
    'day_surface'
  );
});

test('resolveAmbientTrack maps menu, storm, lava, ocean, sky, cave, and forest cleanly', () => {
  assert.equal(
    resolveAmbientTrack({
      gameState: 'MENU',
      biomeId: 'fire_volcanic',
      layer: 'lava_world',
      activeMajorEventId: 'elemental_storm',
    }),
    'silent'
  );

  assert.equal(
    resolveAmbientTrack({
      gameState: 'PLAYING',
      biomeId: 'starter_forest',
      layer: 'surface',
      activeMajorEventId: 'elemental_storm',
    }),
    'storm'
  );

  assert.equal(
    resolveAmbientTrack({
      gameState: 'PLAYING',
      biomeId: 'starter_forest',
      layer: 'surface',
      activeMajorEventId: 'thunderstorm_event',
    }),
    'storm'
  );

  assert.equal(
    resolveAmbientTrack({
      gameState: 'PLAYING',
      biomeId: 'fire_volcanic',
      layer: 'surface',
      activeMajorEventId: null,
    }),
    'lava'
  );

  assert.equal(
    resolveAmbientTrack({
      gameState: 'PLAYING',
      biomeId: 'water_coast',
      layer: 'surface',
      activeMajorEventId: null,
    }),
    'ocean'
  );

  assert.equal(
    resolveAmbientTrack({
      gameState: 'PLAYING',
      biomeId: 'air_sky',
      layer: 'sky',
      activeMajorEventId: null,
    }),
    'sky'
  );

  assert.equal(
    resolveAmbientTrack({
      gameState: 'PLAYING',
      biomeId: 'starter_forest',
      layer: 'underground',
      activeMajorEventId: null,
    }),
    'cave'
  );

  assert.equal(
    resolveAmbientTrack({
      gameState: 'PLAYING',
      biomeId: 'starter_forest',
      layer: 'surface',
      activeMajorEventId: null,
    }),
    'forest'
  );
});

test('SfxThrottleTracker blocks rapid duplicate SFX bursts while allowing distinct effects', () => {
  const tracker = new SfxThrottleTracker();

  assert.equal(tracker.tryConsume('mine_hit', 1000), true);
  assert.equal(tracker.tryConsume('mine_hit', 1020), false);
  assert.equal(tracker.tryConsume('pickup', 1020), true);
  assert.equal(tracker.tryConsume('mine_hit', 1060), true);

  tracker.reset();
  assert.equal(tracker.canPlay('mine_hit', 1065), true);
  assert.equal(ALL_SOUND_EFFECT_IDS.length, 43);
  assert.ok(ALL_SOUND_EFFECT_IDS.includes('electric_zap'));
  assert.ok(ALL_SOUND_EFFECT_IDS.includes('thunder_crack'));
  assert.ok(ALL_SOUND_EFFECT_IDS.includes('mech_click'));
  assert.ok(ALL_SOUND_EFFECT_IDS.includes('wire_pulse'));
  assert.ok(ALL_SOUND_EFFECT_IDS.includes('gem_socket'));
  assert.ok(ALL_SOUND_EFFECT_IDS.includes('forge_upgrade'));
  assert.ok(ALL_SOUND_EFFECT_IDS.includes('pickaxe_clink'));
  assert.ok(ALL_SOUND_EFFECT_IDS.includes('temple_unlock'));
  assert.ok(ALL_SOUND_EFFECT_IDS.includes('double_jump'));
  assert.ok(ALL_SOUND_EFFECT_IDS.includes('tinker_combine'));
  assert.ok(ALL_SOUND_EFFECT_IDS.includes('anvil_reforge'));
  assert.ok(ALL_SOUND_EFFECT_IDS.includes('grimoire_cast'));
  assert.ok(ALL_SOUND_EFFECT_IDS.includes('mount_summon'));
  assert.ok(ALL_SOUND_EFFECT_IDS.includes('pet_chime'));
  assert.ok(ALL_SOUND_EFFECT_IDS.includes('combo_finisher'));
  assert.ok(ALL_SOUND_EFFECT_IDS.includes('boomerang_throw'));
  assert.ok(ALL_SOUND_EFFECT_IDS.includes('yoyo_spin'));
  assert.ok(ALL_SOUND_EFFECT_IDS.includes('minion_summon'));
  assert.ok(ALL_SOUND_EFFECT_IDS.includes('event_horn'));
  assert.ok(ALL_SOUND_EFFECT_IDS.includes('meteor_impact'));
  assert.ok(ALL_SOUND_EFFECT_IDS.includes('turret_fire'));
  assert.ok(ALL_SOUND_EFFECT_IDS.includes('display_equip'));
  assert.ok(ALL_SOUND_EFFECT_IDS.includes('achievement_unlock'));
  assert.ok(ALL_SOUND_EFFECT_IDS.includes('thunder_distant'));
  assert.ok(ALL_SOUND_EFFECT_IDS.includes('water_splash'));
});

test('SoundEngine operates as a safe silent no-op in Node.js without AudioContext', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const settings = new SettingsManager(bus, null);
  const engine = new SoundEngine(bus, settings);

  assert.equal(engine.isSupported(), false);
  assert.equal(engine.getStatus(), 'unavailable');

  assert.doesNotThrow(() => {
    engine.attach();
    engine.updateContext(
      {
        gameState: 'PLAYING',
        isBossActive: false,
        activeMajorEventId: null,
        isNight: false,
        layer: 'surface',
      },
      {
        gameState: 'PLAYING',
        biomeId: 'starter_forest',
        layer: 'surface',
        activeMajorEventId: null,
      }
    );
    assert.equal(engine.getActiveMusicTrack(), 'day_surface');
    assert.equal(engine.getActiveAmbientTrack(), 'forest');
    assert.equal(engine.playSfx('level_up', { fromUserGesture: true }), false);
    bus.emit('BLOCK_MINED', { x: 1, y: 1, blockId: 1, layer: 'fg' });
    engine.destroy();
    engine.destroy();
  });
});
