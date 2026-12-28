// Deterministic seeded hash and value/fractal noise for procedural voxel terrain

export function hash2D(x: number, z: number, seed: number): number {
  let h = (x * 374761393 + z * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function hash3D(x: number, y: number, z: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function valueNoise2D(x: number, z: number, seed: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = fade(x - xi);
  const zf = fade(z - zi);

  const v00 = hash2D(xi, zi, seed);
  const v10 = hash2D(xi + 1, zi, seed);
  const v01 = hash2D(xi, zi + 1, seed);
  const v11 = hash2D(xi + 1, zi + 1, seed);

  const nx0 = lerp(v00, v10, xf);
  const nx1 = lerp(v01, v11, xf);
  return lerp(nx0, nx1, zf) * 2 - 1; // [-1, 1]
}

export function valueNoise3D(x: number, y: number, z: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = fade(x - xi);
  const yf = fade(y - yi);
  const zf = fade(z - zi);

  const n000 = hash3D(xi, yi, zi, seed);
  const n100 = hash3D(xi + 1, yi, zi, seed);
  const n010 = hash3D(xi, yi + 1, zi, seed);
  const n110 = hash3D(xi + 1, yi + 1, zi, seed);
  const n001 = hash3D(xi, yi, zi + 1, seed);
  const n101 = hash3D(xi + 1, yi, zi + 1, seed);
  const n011 = hash3D(xi, yi + 1, zi + 1, seed);
  const n111 = hash3D(xi + 1, yi + 1, zi + 1, seed);

  const nx00 = lerp(n000, n100, xf);
  const nx10 = lerp(n010, n110, xf);
  const nx01 = lerp(n001, n101, xf);
  const nx11 = lerp(n011, n111, xf);

  const nxy0 = lerp(nx00, nx10, yf);
  const nxy1 = lerp(nx01, nx11, yf);

  return lerp(nxy0, nxy1, zf) * 2 - 1;
}

export function fbm2D(
  x: number,
  z: number,
  seed: number,
  octaves = 4,
  lacunarity = 2.0,
  gain = 0.5,
): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;

  for (let i = 0; i < octaves; i++) {
    sum += valueNoise2D(x * freq, z * freq, seed + i * 1013) * amp;
    norm += amp;
    freq *= lacunarity;
    amp *= gain;
  }

  return sum / norm; // approx [-1, 1]
}
