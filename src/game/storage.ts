import { GameSettings, SaveData, SaveSummary } from './types';

const DB_NAME = 'goblock_storage_v1';
const STORE_NAME = 'saves';
const SAVE_KEY = 'primary_world';
const SUMMARY_KEY = 'goblock_save_summary_v1';
const SETTINGS_KEY = 'goblock_settings_v1';
const FALLBACK_SAVE_KEY = 'goblock_save_fallback_v1';

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function getSaveSummary(): SaveSummary | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SUMMARY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SaveSummary;
    if (typeof parsed.savedAt === 'number' && (parsed.mode === 'survival' || parsed.mode === 'creative')) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function loadSavedSettings(): Partial<GameSettings> | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<GameSettings>;
  } catch {
    return null;
  }
}

export function saveSettings(settings: GameSettings): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export async function saveGame(data: SaveData): Promise<boolean> {
  saveSettings(data.settings);

  const summary: SaveSummary = {
    savedAt: data.savedAt,
    mode: data.mode,
    dayCount: data.dayCount,
    blocksMined: data.stats.blocksMined,
    blocksPlaced: data.stats.blocksPlaced,
  };

  try {
    localStorage.setItem(SUMMARY_KEY, JSON.stringify(summary));
  } catch {
    // Ignore
  }

  const db = await openDb();
  if (db) {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(data, SAVE_KEY);
        tx.oncomplete = () => {
          db.close();
          resolve(true);
        };
        tx.onerror = () => {
          db.close();
          resolve(saveFallbackLocal(data));
        };
      } catch {
        db.close();
        resolve(saveFallbackLocal(data));
      }
    });
  }

  return saveFallbackLocal(data);
}

function saveFallbackLocal(data: SaveData): boolean {
  try {
    localStorage.setItem(FALLBACK_SAVE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export async function loadGame(): Promise<SaveData | null> {
  const db = await openDb();
  if (db) {
    const idbResult = await new Promise<SaveData | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(SAVE_KEY);
        req.onsuccess = () => {
          db.close();
          resolve((req.result as SaveData) ?? null);
        };
        req.onerror = () => {
          db.close();
          resolve(null);
        };
      } catch {
        db.close();
        resolve(null);
      }
    });
    if (idbResult) return idbResult;
  }

  try {
    const raw = localStorage.getItem(FALLBACK_SAVE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SaveData;
  } catch {
    return null;
  }
}

export async function clearSavedGame(): Promise<void> {
  try {
    localStorage.removeItem(SUMMARY_KEY);
    localStorage.removeItem(FALLBACK_SAVE_KEY);
  } catch {
    // Ignore
  }
  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(SAVE_KEY);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          resolve();
        };
      } catch {
        db.close();
        resolve();
      }
    });
  }
}
