import { GameSettings, GraphicsQuality, ShadowQuality, WaterQuality } from './types';

export function getPresetSettings(
  quality: GraphicsQuality,
  isTouch: boolean,
  isSoftwareGl: boolean,
  base: GameSettings,
): GameSettings {
  if (quality === 'low') {
    return {
      ...base,
      graphicsQuality: 'low',
      renderDistance: 2,
      shadowQuality: 'off',
      ambientOcclusion: false,
      waterQuality: 'simple',
      particleQuality: 'low',
      clouds: true,
    };
  }
  if (quality === 'medium') {
    return {
      ...base,
      graphicsQuality: 'medium',
      renderDistance: isTouch ? 2 : 3,
      shadowQuality: isSoftwareGl ? 'off' : 'low',
      ambientOcclusion: true,
      waterQuality: 'animated',
      particleQuality: 'medium',
      clouds: true,
    };
  }
  if (quality === 'high') {
    return {
      ...base,
      graphicsQuality: 'high',
      renderDistance: isTouch ? 3 : 4,
      shadowQuality: isSoftwareGl ? 'off' : 'medium',
      ambientOcclusion: true,
      waterQuality: 'animated',
      particleQuality: 'high',
      clouds: true,
    };
  }
  // ultra
  return {
    ...base,
    graphicsQuality: 'ultra',
    renderDistance: isTouch ? 3 : 5,
    shadowQuality: isSoftwareGl ? 'off' : 'high',
    ambientOcclusion: true,
    waterQuality: 'animated',
    particleQuality: 'high',
    clouds: true,
  };
}

export function getShadowMapSize(shadowQuality: ShadowQuality): number {
  switch (shadowQuality) {
    case 'low': return 512;
    case 'medium': return 1024;
    case 'high': return 2048;
    default: return 0;
  }
}

export function getParticleBurstCount(base: number, particleQuality: 'low' | 'medium' | 'high'): number {
  if (particleQuality === 'low') return Math.max(3, Math.round(base * 0.4));
  if (particleQuality === 'medium') return Math.round(base * 0.75);
  return base;
}

export function getPixelRatioCap(
  quality: GraphicsQuality,
  isTouch: boolean,
  isSoftwareGl: boolean,
): number {
  if (isSoftwareGl) return 1;
  switch (quality) {
    case 'low':
      return 1;
    case 'medium':
      return isTouch ? 1.25 : 1.5;
    case 'high':
      return isTouch ? 1.5 : 1.75;
    case 'ultra':
      return isTouch ? 1.75 : 2;
  }
}

export function getAmbientDustCount(particleQuality: 'low' | 'medium' | 'high'): number {
  if (particleQuality === 'low') return 0;
  if (particleQuality === 'medium') return 36;
  return 72;
}

export function getCloudClusterDetail(quality: GraphicsQuality): 'off' | 'simple' | 'rich' {
  if (quality === 'low') return 'simple';
  return 'rich';
}

export function getWaterColorForDepth(depthBelowSurface: number): [number, number, number] {
  // Brighter turquoise near shore, deeper classic blue in ocean trenches
  if (depthBelowSurface <= 1) return [0.76, 0.96, 1.0];
  if (depthBelowSurface === 2) return [0.62, 0.86, 0.98];
  if (depthBelowSurface <= 4) return [0.46, 0.72, 0.94];
  return [0.34, 0.56, 0.85];
}

export interface TouchGestureSample {
  elapsedMs: number;
  movedPx: number;
  isHolding: boolean;
}

export type TouchGestureOutcome = 'ignore' | 'drag_look' | 'hold_break' | 'tap_place';

export const TOUCH_DRAG_THRESHOLD_PX = 12;
export const TOUCH_HOLD_BREAK_MS = 220;
export const TOUCH_TAP_MAX_MS = 260;

export function classifyTouchMove(elapsedMs: number, movedPx: number): 'undecided' | 'drag_look' | 'hold_break' {
  if (movedPx >= TOUCH_DRAG_THRESHOLD_PX) return 'drag_look';
  if (elapsedMs >= TOUCH_HOLD_BREAK_MS) return 'hold_break';
  return 'undecided';
}

export function classifyTouchEnd(sample: TouchGestureSample): TouchGestureOutcome {
  if (sample.isHolding) return 'hold_break';
  if (sample.movedPx >= TOUCH_DRAG_THRESHOLD_PX) return 'drag_look';
  if (sample.elapsedMs <= TOUCH_TAP_MAX_MS) return 'tap_place';
  return 'ignore';
}

export function getSkyColorsForTime(timeOfDay: number, isRaining: boolean): {
  topHex: number;
  horizonHex: number;
  fogHex: number;
  sunFactor: number;
  nightFactor: number;
  sunsetFactor: number;
} {
  const angle = timeOfDay * Math.PI * 2;
  const elev = Math.sin(angle); // 1 noon, -1 midnight
  const sunFactor = Math.max(0, Math.min(1, (elev + 0.16) / 0.52));
  const sunsetFactor = Math.max(0, 1 - Math.abs(elev) / 0.28);
  const nightFactor = Math.max(0, Math.min(1, 1 - sunFactor * 1.4));

  const lerpC = (a: number, b: number, t: number) => {
    const ar = (a >> 16) & 255;
    const ag = (a >> 8) & 255;
    const ab = a & 255;
    const br = (b >> 16) & 255;
    const bg = (b >> 8) & 255;
    const bb = b & 255;
    const r = Math.round(ar + (br - ar) * t);
    const g = Math.round(ag + (bg - ag) * t);
    const bl = Math.round(ab + (bb - ab) * t);
    return (r << 16) | (g << 8) | bl;
  };

  let top = lerpC(0x0b152c, 0x3b84e6, sunFactor);
  let horizon = lerpC(0x162442, 0xa8d4fa, sunFactor);

  // Warm sunrise & sunset horizon glow
  top = lerpC(top, 0x4f467a, sunsetFactor * 0.45);
  horizon = lerpC(horizon, 0xf29f58, sunsetFactor * 0.8);

  if (isRaining) {
    top = lerpC(top, 0x3e4c5e, 0.65);
    horizon = lerpC(horizon, 0x6f7f91, 0.68);
  }

  return {
    topHex: top,
    horizonHex: horizon,
    fogHex: horizon,
    sunFactor,
    nightFactor,
    sunsetFactor,
  };
}

export function getRecommendedWaterQuality(quality: GraphicsQuality): WaterQuality {
  return quality === 'low' ? 'simple' : 'animated';
}
