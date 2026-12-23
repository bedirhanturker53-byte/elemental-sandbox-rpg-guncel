export function normalizeSeed(seed: number): number {
  if (!Number.isFinite(seed)) {
    return 0;
  }
  return Math.trunc(seed) >>> 0;
}

function hashSalt(baseSeed: number, salt: number | string): number {
  let hash = (baseSeed ^ 0x811c9dc5) >>> 0;
  if (typeof salt === 'number') {
    const normalized = normalizeSeed(salt);
    hash ^= normalized & 0xff;
    hash = Math.imul(hash, 0x01000193) >>> 0;
    hash ^= (normalized >>> 8) & 0xff;
    hash = Math.imul(hash, 0x01000193) >>> 0;
    hash ^= (normalized >>> 16) & 0xff;
    hash = Math.imul(hash, 0x01000193) >>> 0;
    hash ^= (normalized >>> 24) & 0xff;
    hash = Math.imul(hash, 0x01000193) >>> 0;
    return hash;
  }

  for (let i = 0; i < salt.length; i += 1) {
    hash ^= salt.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

/**
 * Deterministic Mulberry32 PRNG (32-bit unsigned integer state).
 */
export class PRNG {
  public readonly seed: number;
  private state: number;

  public constructor(seed: number) {
    this.seed = normalizeSeed(seed);
    this.state = this.seed;
  }

  public nextUint32(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  }

  /**
   * Returns a deterministic floating-point number in [0, 1).
   */
  public nextFloat(): number {
    return this.nextUint32() / 4294967296;
  }

  /**
   * Returns a deterministic integer in [min, max] inclusive.
   */
  public nextInt(min: number, max: number): number {
    const lo = Math.ceil(Math.min(min, max));
    const hi = Math.floor(Math.max(min, max));
    const span = hi - lo + 1;
    if (span <= 1) {
      return lo;
    }
    return lo + (this.nextUint32() % span);
  }

  /**
   * Creates an independent deterministic child PRNG derived from this seed and a salt.
   */
  public fork(salt: number | string): PRNG {
    return new PRNG(hashSalt(this.seed, salt));
  }
}

function hashGrid2D(ix: number, iy: number, seed: number): number {
  let h = (Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  // Map unsigned 32-bit integer to [-1, 1]
  return ((h >>> 0) / 2147483647.5) - 1;
}

/**
 * Stateless deterministic 2D value noise in [-1, 1].
 */
export function noise2D(x: number, y: number, seed: number): number {
  const s = normalizeSeed(seed);
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;

  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);

  const n00 = hashGrid2D(x0, y0, s);
  const n10 = hashGrid2D(x0 + 1, y0, s);
  const n01 = hashGrid2D(x0, y0 + 1, s);
  const n11 = hashGrid2D(x0 + 1, y0 + 1, s);

  const nx0 = n00 + (n10 - n00) * u;
  const nx1 = n01 + (n11 - n01) * u;
  return nx0 + (nx1 - nx0) * v;
}

/**
 * Stateless deterministic 2D fractal Brownian motion (FBM) noise in [-1, 1].
 */
export function fbm2D(
  x: number,
  y: number,
  seed: number,
  octaves: number = 3,
  lacunarity: number = 2.0,
  gain: number = 0.5
): number {
  const count = Math.max(1, Math.floor(octaves));
  let amplitude = 1.0;
  let frequency = 1.0;
  let sum = 0.0;
  let maxAmplitude = 0.0;
  const baseSeed = normalizeSeed(seed);

  for (let i = 0; i < count; i += 1) {
    sum += noise2D(x * frequency, y * frequency, (baseSeed + Math.imul(i, 1013904223)) >>> 0) * amplitude;
    maxAmplitude += amplitude;
    amplitude *= gain;
    frequency *= lacunarity;
  }

  return maxAmplitude > 0 ? sum / maxAmplitude : 0;
}

/**
 * High-throughput permutation-table 2D deterministic value noise for bulk terrain generation.
 */
export class Noise2D {
  public readonly seed: number;
  private readonly perm: Uint8Array;
  private readonly values: Float32Array;

  public constructor(seed: number) {
    this.seed = normalizeSeed(seed);
    const rng = new PRNG(this.seed);
    const p = new Uint8Array(256);
    this.values = new Float32Array(256);

    for (let i = 0; i < 256; i += 1) {
      p[i] = i;
      this.values[i] = rng.nextFloat() * 2 - 1;
    }

    for (let i = 255; i > 0; i -= 1) {
      const j = rng.nextUint32() % (i + 1);
      const tmp = p[i];
      p[i] = p[j];
      p[j] = tmp;
    }

    this.perm = new Uint8Array(512);
    for (let i = 0; i < 512; i += 1) {
      this.perm[i] = p[i & 255];
    }
  }

  public sample(x: number, y: number): number {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;

    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);

    const xi = x0 & 255;
    const yi = y0 & 255;
    const x1 = (xi + 1) & 255;
    const y1 = (yi + 1) & 255;

    const perm = this.perm;
    const values = this.values;

    const n00 = values[perm[perm[xi] + yi]];
    const n10 = values[perm[perm[x1] + yi]];
    const n01 = values[perm[perm[xi] + y1]];
    const n11 = values[perm[perm[x1] + y1]];

    const nx0 = n00 + (n10 - n00) * u;
    const nx1 = n01 + (n11 - n01) * u;
    return nx0 + (nx1 - nx0) * v;
  }

  public fbm(
    x: number,
    y: number,
    octaves: number = 3,
    lacunarity: number = 2.0,
    gain: number = 0.5
  ): number {
    const count = Math.max(1, Math.floor(octaves));
    let amplitude = 1.0;
    let frequency = 1.0;
    let sum = 0.0;
    let maxAmplitude = 0.0;

    for (let i = 0; i < count; i += 1) {
      sum += this.sample(x * frequency, y * frequency) * amplitude;
      maxAmplitude += amplitude;
      amplitude *= gain;
      frequency *= lacunarity;
    }

    return maxAmplitude > 0 ? sum / maxAmplitude : 0;
  }
}

export function createNoise2D(seed: number): Noise2D {
  return new Noise2D(seed);
}
