export type FullscreenResult = 'entered' | 'exited' | 'unsupported' | 'denied';

interface FullscreenDocumentLike {
  fullscreenElement?: Element | null;
  webkitFullscreenElement?: Element | null;
  fullscreenEnabled?: boolean;
  webkitFullscreenEnabled?: boolean;
  documentElement: {
    requestFullscreen?: () => Promise<void>;
    webkitRequestFullscreen?: () => Promise<void> | void;
  };
  exitFullscreen?: () => Promise<void>;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface ScreenLike {
  orientation?: {
    lock?: (orientation: string) => Promise<void>;
    unlock?: () => void;
  };
}

export function isFullscreenSupported(doc: FullscreenDocumentLike = document as unknown as FullscreenDocumentLike): boolean {
  const el = doc?.documentElement;
  if (!el) return false;
  const hasRequest = typeof el.requestFullscreen === 'function' || typeof el.webkitRequestFullscreen === 'function';
  const enabledFlag = doc.fullscreenEnabled ?? doc.webkitFullscreenEnabled;
  return hasRequest && enabledFlag !== false;
}

export function isFullscreenActive(doc: FullscreenDocumentLike = document as unknown as FullscreenDocumentLike): boolean {
  return !!(doc?.fullscreenElement || doc?.webkitFullscreenElement);
}

export async function tryLockLandscape(scr?: ScreenLike): Promise<boolean> {
  try {
    const s = scr ?? (typeof window !== 'undefined' ? (window.screen as unknown as ScreenLike) : undefined);
    if (s?.orientation && typeof s.orientation.lock === 'function') {
      await s.orientation.lock('landscape');
      return true;
    }
  } catch {
    // Orientation lock is unsupported or rejected outside fullscreen/mobile Chrome
  }
  return false;
}

export function tryUnlockOrientation(scr?: ScreenLike): void {
  try {
    const s = scr ?? (typeof window !== 'undefined' ? (window.screen as unknown as ScreenLike) : undefined);
    if (s?.orientation && typeof s.orientation.unlock === 'function') {
      s.orientation.unlock();
    }
  } catch {
    // Ignore unsupported unlock
  }
}

export async function requestAppFullscreen(
  doc: FullscreenDocumentLike = document as unknown as FullscreenDocumentLike,
): Promise<FullscreenResult> {
  if (!isFullscreenSupported(doc)) return 'unsupported';
  try {
    const el = doc.documentElement;
    if (typeof el.requestFullscreen === 'function') {
      await el.requestFullscreen();
    } else if (typeof el.webkitRequestFullscreen === 'function') {
      await el.webkitRequestFullscreen();
    } else {
      return 'unsupported';
    }
    await tryLockLandscape();
    return 'entered';
  } catch {
    return 'denied';
  }
}

export async function exitAppFullscreen(
  doc: FullscreenDocumentLike = document as unknown as FullscreenDocumentLike,
): Promise<FullscreenResult> {
  try {
    if (typeof doc.exitFullscreen === 'function') {
      await doc.exitFullscreen();
    } else if (typeof doc.webkitExitFullscreen === 'function') {
      await doc.webkitExitFullscreen();
    }
    tryUnlockOrientation();
    return 'exited';
  } catch {
    return 'denied';
  }
}

export function isPortraitViewport(width: number, height: number): boolean {
  return height > width * 1.05;
}
