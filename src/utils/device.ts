import { GameSettings } from '../game/types';

// Automatic device detection using pointer/hover capabilities + UA (handles touchscreen laptops properly)
export function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const mobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const coarsePrimary =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const noHover =
    typeof window.matchMedia === 'function' && window.matchMedia('(hover: none)').matches;
  const hasFineMouse =
    typeof window.matchMedia === 'function' && window.matchMedia('(any-pointer: fine)').matches;

  // Mobile/tablet UAs always get touch mode
  if (mobileUA) return true;
  // Pure touch devices with no mouse/trackpad
  if (coarsePrimary && noHover && !hasFineMouse) return true;
  return false;
}

export function detectIsSoftwareGl(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function getDefaultSettings(isTouch: boolean, isSoftware: boolean): GameSettings {
  if (isSoftware) {
    return {
      graphicsQuality: 'medium',
      renderDistance: 2,
      shadowQuality: 'off',
      ambientOcclusion: true,
      waterQuality: 'animated',
      particleQuality: 'medium',
      brightness: 1.05,
      fov: 72,
      clouds: true,
      soundEnabled: true,
      masterVolume: 0.7,
      lookSensitivity: isTouch ? 1.15 : 1.0,
    };
  }
  if (isTouch) {
    return {
      graphicsQuality: 'medium',
      renderDistance: 2,
      shadowQuality: 'low',
      ambientOcclusion: true,
      waterQuality: 'animated',
      particleQuality: 'medium',
      brightness: 1.05,
      fov: 74,
      clouds: true,
      soundEnabled: true,
      masterVolume: 0.7,
      lookSensitivity: 1.15,
    };
  }
  return {
    graphicsQuality: 'high',
    renderDistance: 4,
    shadowQuality: 'medium',
    ambientOcclusion: true,
    waterQuality: 'animated',
    particleQuality: 'high',
    brightness: 1.08,
    fov: 72,
    clouds: true,
    soundEnabled: true,
    masterVolume: 0.7,
    lookSensitivity: 1.0,
  };
}
