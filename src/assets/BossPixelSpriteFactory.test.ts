import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import { getAllBosses } from '../data/BossRegistry';
import { getBossFantasticProfile } from '../systems/bossKinematicsLogic';
import { PACK1_RIG_BOSS_IDS, PACK1_RIG_SPECS } from './BossRigPartsPack1';
import { PACK2_BOSS_IDS, PACK2_RIG_SPECS } from './BossRigPartsPack2';
import {
  BOSS_PIXEL_ANATOMY_BY_ID,
  buildBossPixelSpriteBundle,
  getBossPixelAnatomyConfig,
} from './BossPixelSpriteFactory';

function buffersDiffer(a: Uint8ClampedArray, b: Uint8ClampedArray): boolean {
  if (a.length !== b.length) return true;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return true;
  }
  return false;
}

function assertValidPixelFrame(
  frame: {
    readonly width: number;
    readonly height: number;
    readonly rgba: Uint8ClampedArray;
    readonly opaquePixelCount: number;
    readonly outlinePixelCount: number;
  },
  label: string,
  minOpaque: number = 12,
  minOutline: number = 6
): void {
  assert.ok(frame.width > 0 && frame.height > 0, `${label}: dimensions must be positive`);
  assert.equal(
    frame.rgba.length,
    frame.width * frame.height * 4,
    `${label}: RGBA byte length must equal width*height*4`
  );
  assert.ok(
    frame.opaquePixelCount >= minOpaque,
    `${label}: expected >= ${minOpaque} opaque pixels, got ${frame.opaquePixelCount}`
  );
  assert.ok(
    frame.outlinePixelCount >= minOutline,
    `${label}: automatic 1px outline pass must produce >= ${minOutline} outline pixels, got ${frame.outlinePixelCount}`
  );
}

describe('v4.7.6 Terraria Hard Pixel-Art & Crash-Free 1:1 Articulated Rig Factory (All 15/15 Existing Bosses)', () => {
  it('covers all 15 existing bosses with 15 unique archetypes, 15 unique rig_* templates, 15 unique signature attacks, strict 1:1 pixelScale, and non-black 1px outlines', () => {
    const allBosses = getAllBosses();
    assert.equal(allBosses.length, 15, 'Must keep exact 15 existing bosses in BossRegistry');
    assert.equal(
      Object.keys(BOSS_PIXEL_ANATOMY_BY_ID).length,
      15,
      'BOSS_PIXEL_ANATOMY_BY_ID must map exactly the 15 existing bosses'
    );
    assert.equal(PACK1_RIG_BOSS_IDS.length, 8, 'Pack 1 must cover exact 8 bosses');
    assert.equal(PACK2_BOSS_IDS.length, 7, 'Pack 2 must cover exact 7 bosses');
    assert.equal(PACK1_RIG_BOSS_IDS.length + PACK2_BOSS_IDS.length, 15);

    const seenVariants = new Set<string>();
    const seenAnatomies = new Set<string>();
    const seenArchetypes = new Set<string>();
    const seenTemplates = new Set<string>();
    const seenSignatures = new Set<string>();

    for (const boss of allBosses) {
      const cfg = getBossPixelAnatomyConfig(boss.id);
      const profile = getBossFantasticProfile(boss.id);

      assert.equal(cfg.bossId, boss.id);
      assert.equal(cfg.archetype, profile.archetype);
      assert.equal(cfg.variant, profile.pixelVariant);
      assert.equal(cfg.visualTemplateId, profile.visualTemplateId);
      assert.ok(
        cfg.visualTemplateId.startsWith('rig_'),
        `${boss.id}: ALL 15/15 bosses must use unified rig_* visualTemplateId, got ${cfg.visualTemplateId}`
      );
      assert.equal(
        cfg.pixelScale,
        1,
        `${boss.id}: must use strict 1:1 world pixelScale (zero mixels vs 28x44 hero)`
      );
      assert.notEqual(
        cfg.palette.outline,
        0x000000,
        `${boss.id}: 1px outline must use darkest palette hue, never flat #000000`
      );

      seenVariants.add(cfg.variant);
      seenAnatomies.add(cfg.anatomyTag);
      seenArchetypes.add(cfg.archetype);
      seenTemplates.add(cfg.visualTemplateId);
      seenSignatures.add(profile.signatureAttackId);
    }

    assert.equal(seenVariants.size, 15, 'Each of the 15 bosses must have a unique pixel variant');
    assert.equal(seenAnatomies.size, 15, 'Each of the 15 bosses must have a unique anatomy tag');
    assert.equal(seenArchetypes.size, 15, 'All 15 bosses must have 15 unique monster archetypes');
    assert.equal(seenTemplates.size, 15, 'All 15 bosses must have 15 unique articulated rig_* templates');
    assert.equal(seenSignatures.size, 15, 'All 15 bosses must have 15 unique signature attacks');
  });

  it('enforces strictly uniform ASCII matrix widths across EVERY part of ALL 15/15 bosses (Pack 1 + Pack 2)', () => {
    const allSpecs = [
      ...Object.values(PACK1_RIG_SPECS),
      ...Object.values(PACK2_RIG_SPECS),
    ];
    assert.equal(allSpecs.length, 15, 'Combined Pack 1 + Pack 2 rig specs must equal 15 bosses');

    for (const spec of allSpecs) {
      assert.ok(spec.parts.length >= 3, `${spec.bossId}: must have >= 3 articulated parts`);
      for (const part of spec.parts) {
        assert.ok(part.matrix.length >= 3, `${spec.bossId}:${part.partId}: matrix height must be >= 3`);
        const expectedW = part.matrix[0].length;
        assert.ok(expectedW >= 3, `${spec.bossId}:${part.partId}: matrix width must be >= 3`);
        for (let r = 0; r < part.matrix.length; r += 1) {
          assert.equal(
            part.matrix[r].length,
            expectedW,
            `${spec.bossId}:${part.partId} row ${r} has ragged width ${part.matrix[r].length} (expected ${expectedW})`
          );
        }
      }
    }
  });

  it('builds valid 1:1 articulated multi-part rig bundles with zero-gap joint pivots for ALL 15/15 bosses (Pack 1 + Pack 2)', () => {
    const allBosses = getAllBosses();
    const seenRigIds = new Set<string>();

    for (const boss of allBosses) {
      const bundle = buildBossPixelSpriteBundle(boss.id);
      assert.equal(bundle.bossId, boss.id);
      assert.equal(bundle.kind, 'rig', `${boss.id}: ALL 15/15 bosses must build as articulated 'rig'`);
      assert.equal(bundle.pixelScale, 1, `${boss.id}: bundle.pixelScale must be 1`);
      assert.ok(bundle.rigId.startsWith('rig_'), `${boss.id}: rigId must start with rig_`);
      seenRigIds.add(bundle.rigId);

      const partKeys = Object.keys(bundle.normalParts);
      assert.ok(partKeys.length >= 3, `${boss.id}: articulated rig must have >= 3 body parts`);
      assert.equal(Object.keys(bundle.enragedParts).length, partKeys.length);

      for (const partId of partKeys) {
        const normPart = bundle.normalParts[partId];
        const enrPart = bundle.enragedParts[partId];
        // Glint/whisker highlights may be slender accent parts
        const isSlenderAccent = partId === 'glint' || partId === 'whisker';
        assertValidPixelFrame(
          normPart,
          `${boss.id}:rig:${partId}:normal`,
          isSlenderAccent ? 8 : 20,
          isSlenderAccent ? 0 : 8
        );
        assertValidPixelFrame(
          enrPart,
          `${boss.id}:rig:${partId}:enraged`,
          isSlenderAccent ? 8 : 20,
          isSlenderAccent ? 0 : 8
        );
        assert.ok(normPart.originX >= 0 && normPart.originX <= 1);
        assert.ok(normPart.originY >= 0 && normPart.originY <= 1);
      }

      // Pack 1 (Bosses 1-8) zero-gap joint pivot & signature part verification
      if (boss.id === 'ancient_root_guardian') {
        assert.ok(bundle.normalParts.trunk && bundle.normalParts.canopy && bundle.normalParts.arm_l && bundle.normalParts.arm_r);
        assert.ok(bundle.normalParts.arm_l.originX >= 0.85, 'Treant left arm must hinge at trunk shoulder (zero gap)');
        assert.ok(bundle.normalParts.arm_r.originX <= 0.15, 'Treant right arm must hinge at trunk shoulder (zero gap)');
      } else if (boss.id === 'fire_guardian') {
        assert.ok(bundle.normalParts.body && bundle.normalParts.wing_l && bundle.normalParts.wing_r && bundle.normalParts.tail);
        assert.ok(bundle.normalParts.wing_l.originX >= 0.9, 'Phoenix left wing must socket directly into shoulder');
        assert.ok(bundle.normalParts.wing_r.originX <= 0.1, 'Phoenix right wing must socket directly into shoulder');
      } else if (boss.id === 'water_guardian') {
        assert.ok(bundle.normalParts.gel_body && bundle.normalParts.core && bundle.normalParts.crown && bundle.normalParts.glint);
      } else if (boss.id === 'earth_guardian') {
        assert.ok(
          bundle.normalParts.head &&
            bundle.normalParts.mandible_l &&
            bundle.normalParts.mandible_r &&
            bundle.normalParts.body_a &&
            bundle.normalParts.body_b &&
            bundle.normalParts.tail
        );
        assert.ok(bundle.normalParts.mandible_l.originX <= 0.2, 'Worm left mandible must hinge at head socket');
        assert.ok(bundle.normalParts.mandible_r.originX <= 0.2, 'Worm right mandible must hinge at head socket');
      } else if (boss.id === 'air_guardian') {
        assert.ok(
          bundle.normalParts.body &&
            bundle.normalParts.head &&
            bundle.normalParts.wing_l &&
            bundle.normalParts.wing_r &&
            bundle.normalParts.leg &&
            bundle.normalParts.tail
        );
        assert.ok(bundle.normalParts.wing_l.originX >= 0.9, 'Griffin left wing must socket directly into shoulder');
        assert.ok(bundle.normalParts.wing_r.originX <= 0.1, 'Griffin right wing must socket directly into shoulder');
      } else if (boss.id === 'lord_of_ancient_balance') {
        assert.ok(
          bundle.normalParts.head &&
            bundle.normalParts.jaw &&
            bundle.normalParts.whisker &&
            bundle.normalParts.body_a &&
            bundle.normalParts.body_b &&
            bundle.normalParts.claw &&
            bundle.normalParts.tail
        );
        assert.ok(
          bundle.normalParts.jaw.originX <= 0.3 && bundle.normalParts.jaw.originY <= 0.25,
          'Dragon hinged jaw must pivot from skull base'
        );
      } else if (boss.id === 'echo_fire_guardian') {
        assert.ok(
          bundle.normalParts.cape &&
            bundle.normalParts.leg &&
            bundle.normalParts.torso &&
            bundle.normalParts.head &&
            bundle.normalParts.greatsword
        );
        assert.ok(bundle.normalParts.greatsword.originX <= 0.2, 'Ash Knight greatsword must pivot from gauntlet hilt');
      } else if (boss.id === 'echo_water_guardian') {
        assert.ok(
          bundle.normalParts.dome &&
            bundle.normalParts.tentacle_base &&
            bundle.normalParts.tentacle_mid &&
            bundle.normalParts.tentacle_tip
        );
      }

      // Pack 2 (Bosses 9-15) exact part-key contract checks (prevents Bosses 9-15 freeze regression)
      if (boss.id === 'echo_earth_guardian') {
        assert.ok(
          bundle.normalParts.torso &&
            bundle.normalParts.head &&
            bundle.normalParts.fist_l &&
            bundle.normalParts.fist_r &&
            bundle.normalParts.crystal
        );
      } else if (boss.id === 'echo_air_guardian') {
        assert.ok(
          bundle.normalParts.torso &&
            bundle.normalParts.head &&
            bundle.normalParts.tail &&
            bundle.normalParts.leg_fl &&
            bundle.normalParts.leg_fr &&
            bundle.normalParts.leg_bl &&
            bundle.normalParts.leg_br
        );
      } else if (boss.id === 'frost_lord') {
        assert.ok(
          bundle.normalParts.cloak &&
            bundle.normalParts.head &&
            bundle.normalParts.pauldron_l &&
            bundle.normalParts.pauldron_r &&
            bundle.normalParts.staff
        );
      } else if (boss.id === 'storm_titan') {
        assert.ok(
          bundle.normalParts.cape &&
            bundle.normalParts.torso &&
            bundle.normalParts.head &&
            bundle.normalParts.hammer
        );
      } else if (boss.id === 'void_eye_devourer') {
        assert.ok(bundle.normalParts.orb_p1 && bundle.normalParts.orb_p2 && bundle.normalParts.pupil && bundle.normalParts.tendril);
        assert.equal(
          buffersDiffer(bundle.normalParts.orb_p1.rgba, bundle.normalParts.orb_p2.rgba),
          true,
          'Cosmic Void Eye Phase 1 orb and Phase 2 fanged maw must visually transform'
        );
      } else if (boss.id === 'crimson_pharaoh') {
        assert.ok(
          bundle.normalParts.torso &&
            bundle.normalParts.head &&
            bundle.normalParts.wraps &&
            bundle.normalParts.staff
        );
      } else if (boss.id === 'abyss_sovereign') {
        assert.ok(
          bundle.normalParts.torso &&
            bundle.normalParts.head &&
            bundle.normalParts.wing_l &&
            bundle.normalParts.wing_r &&
            bundle.normalParts.void_core &&
            bundle.normalParts.claw
        );
        assert.ok(bundle.normalParts.wing_l.originX >= 0.85, 'Abyss Sovereign left wing must hinge at shoulder (zero gap)');
        assert.ok(bundle.normalParts.wing_r.originX <= 0.15, 'Abyss Sovereign right wing must hinge at shoulder (zero gap)');
      }
    }

    assert.equal(seenRigIds.size, 15, 'All 15/15 bosses must have distinct articulated rigIds');
  });

  it('verifies EVERY np.<part> and setTex(...) binding in BossRigRenderer.ts exists in bundle.normalParts & bundle.enragedParts for ALL 15/15 bosses', () => {
    const rendererSource = readFileSync(
      resolve(process.cwd(), 'src/game/entities/BossRigRenderer.ts'),
      'utf8'
    );

    const containerStart = rendererSource.indexOf('private ensureArticulatedRigContainer(');
    const renderStart = rendererSource.indexOf('private renderArticulatedRigBoss(');
    const renderEnd = rendererSource.indexOf('private drawPixelTelegraph(');
    assert.ok(containerStart > 0 && renderStart > containerStart && renderEnd > renderStart);

    const containerSection = rendererSource.slice(containerStart, renderStart);
    const renderSection = rendererSource.slice(renderStart, renderEnd);

    const extractCaseBlock = (section: string, bossId: string): string => {
      const marker = `case '${bossId}':`;
      const idx = section.indexOf(marker);
      assert.ok(idx >= 0, `BossRigRenderer must handle case '${bossId}'`);
      const after = section.slice(idx + marker.length);
      const nextCaseIdx = after.search(/\n\s+(case '|default:)/);
      return nextCaseIdx >= 0 ? after.slice(0, nextCaseIdx) : after;
    };

    for (const boss of getAllBosses()) {
      const bundle = buildBossPixelSpriteBundle(boss.id);

      // 1. Verify every np.<partKey> referenced in ensureArticulatedRigContainer exists!
      const cBlock = extractCaseBlock(containerSection, boss.id);
      const npMatches = [...cBlock.matchAll(/\bnp\.([a-z0-9_]+)/g)];
      assert.ok(
        npMatches.length >= 3,
        `${boss.id}: ensureArticulatedRigContainer must bind >= 3 parts via np.<part>`
      );
      for (const m of npMatches) {
        const partKey = m[1];
        assert.ok(
          bundle.normalParts[partKey],
          `${boss.id}: BossRigRenderer ensureArticulatedRigContainer references missing normalParts.${partKey}!`
        );
        assert.ok(
          bundle.enragedParts[partKey],
          `${boss.id}: BossRigRenderer ensureArticulatedRigContainer references missing enragedParts.${partKey}!`
        );
      }

      // 2. Verify every setTex('slot', 'partKey') referenced in renderArticulatedRigBoss exists!
      const rBlock = extractCaseBlock(renderSection, boss.id);
      const setTexLiteralMatches = [
        ...rBlock.matchAll(/setTex\(\s*['"`][^'"`]+['"`]\s*,\s*'([a-z0-9_]+)'/g),
      ];
      for (const m of setTexLiteralMatches) {
        const partKey = m[1];
        assert.ok(
          bundle.normalParts[partKey],
          `${boss.id}: BossRigRenderer renderArticulatedRigBoss setTex references missing normalParts.${partKey}!`
        );
        assert.ok(
          bundle.enragedParts[partKey],
          `${boss.id}: BossRigRenderer renderArticulatedRigBoss setTex references missing enragedParts.${partKey}!`
        );
      }
    }
  });

  it('enforces zero gradients, zero shadowBlur, zero vector circles/ellipses/arcs, zero legacy generators, crisp NEAREST filtering, and unified BossRigRenderer pipeline', () => {
    const filesToAudit = [
      'src/game/entities/BossRigRenderer.ts',
      'src/game/entities/BossVfxFactory.ts',
      'src/assets/BossRigPartsPack1.ts',
      'src/assets/BossRigPartsPack2.ts',
      'src/assets/BossPixelSpriteFactory.ts',
    ];

    const forbiddenVectorCalls = [
      'fillCircle',
      'fillEllipse',
      'fillRoundedRect',
      'strokeCircle',
      'strokeEllipse',
      '.arc(',
      '.ellipse(',
      'drawRadialGradient',
      'createRadialGradient',
      'createLinearGradient',
      'shadowBlur',
      'BAYER2X2',
    ];

    for (const relPath of filesToAudit) {
      const source = readFileSync(resolve(process.cwd(), relPath), 'utf8');
      for (const token of forbiddenVectorCalls) {
        assert.equal(
          source.includes(token),
          false,
          `${relPath} must NEVER contain forbidden vector/pillow/gradient primitive "${token}"`
        );
      }
    }

    const rendererSource = readFileSync(
      resolve(process.cwd(), 'src/game/entities/BossRigRenderer.ts'),
      'utf8'
    );
    assert.equal(rendererSource.includes('imageSmoothingEnabled = false'), true);
    assert.equal(rendererSource.includes('FilterMode.NEAREST'), true);
    assert.equal(rendererSource.includes('renderSingleSpriteBoss'), false, 'Legacy single-sprite path must be removed');
    assert.equal(rendererSource.includes('renderSegmentedSpriteBoss'), false, 'Legacy segmented-sprite path must be removed');
    assert.equal(rendererSource.includes('drawKrakenTentacles'), false, 'Legacy blocky graphics tentacles must be removed');
    assert.equal(rendererSource.includes('Safe render guard caught error'), true, 'BossRigRenderer must guard against uncaught render exceptions');

    const factorySource = readFileSync(
      resolve(process.cwd(), 'src/assets/BossPixelSpriteFactory.ts'),
      'utf8'
    );
    const removedLegacyGenerators = [
      'fillShadedVolume',
      'drawSpiritTigerFrame',
      'drawPhoenixRaptorFrame',
      'drawGiantSlimeFrame',
      'drawTreantGiantFrame',
      'drawDragonHeadFrame',
      'drawWormHeadFrame',
      'bakePack1SingleBoss',
      'bakePack1SegmentedBoss',
    ];
    for (const fnName of removedLegacyGenerators) {
      assert.equal(
        factorySource.includes(fnName),
        false,
        `Legacy procedural/single generator "${fnName}" must be completely removed`
      );
    }
  });
});
