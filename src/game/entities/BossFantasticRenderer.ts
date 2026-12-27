/**
 * v4.7.4 Compatibility Bridge: re-exports the articulated 1:1 pixel-scale `BossRigRenderer`
 * as `BossFantasticRenderer` so existing imports remain seamless while every boss uses
 * the leak-free articulated rig & pixel VFX renderer.
 */
export {
  BossRigRenderer,
  BossRigRenderer as BossFantasticRenderer,
  type BossFantasticRenderInput,
} from './BossRigRenderer';
