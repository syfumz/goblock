import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameOverModal } from './components/GameOverModal';
import { Hud } from './components/Hud';
import { InventoryModal } from './components/InventoryModal';
import { PauseModal } from './components/PauseModal';
import { SettingsModal } from './components/SettingsModal';
import { TitleScreen } from './components/TitleScreen';
import { GoblockEngine } from './game/engine';
import { getSaveSummary, loadSavedSettings, saveSettings } from './game/storage';
import {
  AppScreen,
  GameMode,
  GameSettings,
  HudSnapshot,
  InventorySlot,
  SaveSummary,
} from './game/types';
import { detectIsSoftwareGl, detectTouchDevice, getDefaultSettings } from './utils/device';
import {
  exitAppFullscreen,
  isFullscreenActive,
  isFullscreenSupported,
  isPortraitViewport,
  requestAppFullscreen,
} from './utils/fullscreen';

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GoblockEngine | null>(null);

  const isTouch = useMemo(() => detectTouchDevice(), []);
  const isSoftwareGl = useMemo(() => detectIsSoftwareGl(), []);

  const [settings, setSettings] = useState<GameSettings>(() => {
    const defaults = getDefaultSettings(isTouch, isSoftwareGl);
    const saved = loadSavedSettings();
    return saved ? { ...defaults, ...saved } : defaults;
  });

  const [screen, setScreen] = useState<AppScreen>('title');
  const [selectedMode, setSelectedMode] = useState<GameMode>('survival');
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [icons, setIcons] = useState<Record<number, string>>({});
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [saveSummary, setSaveSummary] = useState<SaveSummary | null>(() => getSaveSummary());
  const [initError, setInitError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => isFullscreenActive());
  const [fullscreenSupported] = useState<boolean>(() => isFullscreenSupported());
  const [fullscreenNote, setFullscreenNote] = useState<string | null>(null);
  const [isPortrait, setIsPortrait] = useState<boolean>(() =>
    typeof window !== 'undefined' ? isPortraitViewport(window.innerWidth, window.innerHeight) : false,
  );
  const noteTimerRef = useRef<number | null>(null);

  const invOpenRef = useRef(inventoryOpen);
  invOpenRef.current = inventoryOpen;

  const showFullscreenNote = useCallback((msg: string) => {
    setFullscreenNote(msg);
    if (noteTimerRef.current !== null) window.clearTimeout(noteTimerRef.current);
    noteTimerRef.current = window.setTimeout(() => {
      setFullscreenNote(null);
      noteTimerRef.current = null;
    }, 3600);
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(isFullscreenActive());
    };
    const onResize = () => {
      setIsPortrait(isPortraitViewport(window.innerWidth, window.innerHeight));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      if (noteTimerRef.current !== null) window.clearTimeout(noteTimerRef.current);
    };
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    if (isFullscreenActive()) {
      const res = await exitAppFullscreen();
      setIsFullscreen(isFullscreenActive());
      if (res === 'denied') {
        showFullscreenNote('Tidak dapat keluar dari layar penuh.');
      }
      return;
    }
    const res = await requestAppFullscreen();
    setIsFullscreen(isFullscreenActive());
    if (res === 'unsupported') {
      showFullscreenNote('Browser ini tidak mendukung mode layar penuh otomatis.');
    } else if (res === 'denied') {
      showFullscreenNote('Izin layar penuh ditolak browser. Coba ketuk ulang tombol.');
    }
  }, [showFullscreenNote]);

  // Mount Three.js engine once outside React reconciliation
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let engine: GoblockEngine | null = null;
    try {
      engine = new GoblockEngine(container, settings, isSoftwareGl, isTouch, {
        onHudUpdate: (snap) => setHud(snap),
        onScreenChange: (next) => {
          setScreen(next);
          if (next === 'title') {
            setSaveSummary(getSaveSummary());
          }
        },
        onInventoryToggle: () => {
          const next = !invOpenRef.current;
          setInventoryOpen(next);
          engineRef.current?.setInventoryOpen(next);
        },
        onStationOpen: () => {
          setInventoryOpen(true);
        },
        onIconsReady: (map) => setIcons(map),
        onSaveComplete: () => setSaveSummary(getSaveSummary()),
      });
      engineRef.current = engine;

      // Support ?autostart=1 to jump directly into gameplay
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        engine.startNewGame(params.get('mode') === 'creative' ? 'creative' : 'survival');
      }
    } catch (err) {
      setInitError(err instanceof Error ? err.message : 'Gagal memuat WebGL 3D.');
    }

    return () => {
      engine?.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleModeChange = useCallback((mode: GameMode) => {
    setSelectedMode(mode);
    engineRef.current?.setMode(mode);
  }, []);

  const handlePlay = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    setInventoryOpen(false);
    setSettingsOpen(false);
    engineRef.current?.startNewGame(selectedMode);
  }, [selectedMode]);

  const handleContinue = useCallback(async () => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    setInventoryOpen(false);
    setSettingsOpen(false);
    const ok = await engineRef.current?.continueSavedGame();
    if (!ok) {
      engineRef.current?.startNewGame(selectedMode);
    }
  }, [selectedMode]);

  const handleResume = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    setSettingsOpen(false);
    engineRef.current?.resumeGame();
  }, []);

  const handlePause = useCallback(() => {
    setInventoryOpen(false);
    engineRef.current?.pauseGame();
  }, []);

  const handleReturnTitle = useCallback(() => {
    setInventoryOpen(false);
    setSettingsOpen(false);
    engineRef.current?.returnToTitle();
    setSaveSummary(getSaveSummary());
  }, []);

  const handleSave = useCallback(async () => {
    if (!engineRef.current) return false;
    return engineRef.current.saveNow();
  }, []);

  const handleSettingsChange = useCallback((next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.applySettings(next);
  }, []);

  const handleToggleInventory = useCallback(() => {
    const next = !invOpenRef.current;
    setInventoryOpen(next);
    engineRef.current?.setInventoryOpen(next);
  }, []);

  const handleCloseInventory = useCallback(() => {
    setInventoryOpen(false);
    engineRef.current?.setInventoryOpen(false);
  }, []);

  const handleSelectSlot = useCallback((idx: number) => {
    engineRef.current?.selectSlot(idx);
  }, []);

  const handleUpdateInventory = useCallback((next: (InventorySlot | null)[]) => {
    engineRef.current?.setInventorySlots(next);
  }, []);

  const handleCraftFromGrid = useCallback((grid: (InventorySlot | null)[], gridSize: 2 | 3) => {
    engineRef.current?.craftFromGrid(grid, gridSize);
  }, []);

  const handleFurnaceAction = useCallback(
    (
      action: 'set_input' | 'set_fuel' | 'take_output',
      slot: InventorySlot | null,
      nextInventory?: (InventorySlot | null)[],
    ) => {
      engineRef.current?.furnaceAction(action, slot, nextInventory);
    },
    [],
  );

  const handleChestUpdate = useCallback(
    (nextChest: (InventorySlot | null)[], nextInventory: (InventorySlot | null)[]) => {
      engineRef.current?.updateChest(nextChest, nextInventory);
    },
    [],
  );

  const handleReturnItems = useCallback((items: InventorySlot[]) => {
    engineRef.current?.returnItemsToInventory(items);
  }, []);

  const handlePickCreative = useCallback((itemId: number) => {
    engineRef.current?.pickCreativeBlock(itemId);
  }, []);

  const handleRespawn = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    engineRef.current?.respawnPlayer();
  }, []);

  const touchActions = useMemo(
    () => ({
      onMove: (x: number, y: number) => engineRef.current?.setTouchMove(x, y),
      onJump: (held: boolean) => engineRef.current?.setTouchJump(held),
      onSprint: (held: boolean) => engineRef.current?.setTouchSprint(held),
      onFlyVert: (v: number) => engineRef.current?.setTouchFlyVertical(v),
      onWorldPointerDown: (clientX: number, clientY: number, pointerId: number) =>
        engineRef.current?.handleWorldPointerDown(clientX, clientY, pointerId),
      onWorldPointerMove: (clientX: number, clientY: number, pointerId: number) =>
        engineRef.current?.handleWorldPointerMove(clientX, clientY, pointerId),
      onWorldPointerUp: (clientX: number, clientY: number, pointerId: number) =>
        engineRef.current?.handleWorldPointerUp(clientX, clientY, pointerId),
      onWorldPointerCancel: (pointerId: number) =>
        engineRef.current?.handleWorldPointerCancel(pointerId),
    }),
    [],
  );

  return (
    <main className="relative w-full h-full overflow-hidden bg-slate-950">
      {/* Isolated WebGL canvas mount container */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full z-0" />

      {initError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-slate-950/95">
          <div className="voxel-panel max-w-sm p-6 text-center">
            <h1 className="font-display font-bold text-xl text-red-400">WebGL Tidak Tersedia</h1>
            <p className="text-sm text-slate-300 mt-2">{initError}</p>
          </div>
        </div>
      )}

      {screen === 'title' && !initError && (
        <TitleScreen
          mode={selectedMode}
          onModeChange={handleModeChange}
          onPlay={handlePlay}
          onContinue={handleContinue}
          onOpenSettings={() => setSettingsOpen(true)}
          saveSummary={saveSummary}
          isTouch={isTouch}
          isFullscreen={isFullscreen}
          fullscreenNote={fullscreenNote}
          onToggleFullscreen={handleToggleFullscreen}
        />
      )}

      {screen === 'playing' && hud && (
        <Hud
          hud={hud}
          icons={icons}
          isTouch={isTouch}
          inventoryOpen={inventoryOpen}
          isFullscreen={isFullscreen}
          fullscreenNote={fullscreenNote}
          onToggleFullscreen={handleToggleFullscreen}
          onSelectSlot={handleSelectSlot}
          onOpenInventory={handleToggleInventory}
          onPause={handlePause}
          onToggleCamera={() => engineRef.current?.toggleCameraMode()}
          onToggleFlight={() => engineRef.current?.toggleFlight()}
          onLockPointer={() => engineRef.current?.requestPointerLock()}
          touchActions={touchActions}
        />
      )}

      {screen === 'playing' && inventoryOpen && hud && (
        <InventoryModal
          inventory={hud.inventory}
          selectedSlot={hud.selectedSlot}
          mode={hud.mode}
          icons={icons}
          activeStation={hud.activeStation}
          furnaceState={hud.furnaceState}
          chestSlots={hud.chestSlots}
          onUpdateInventory={handleUpdateInventory}
          onCraftFromGrid={handleCraftFromGrid}
          onFurnaceAction={handleFurnaceAction}
          onChestUpdate={handleChestUpdate}
          onPickCreative={handlePickCreative}
          onReturnItems={handleReturnItems}
          onClose={handleCloseInventory}
        />
      )}

      {screen === 'paused' && hud && !settingsOpen && (
        <PauseModal
          stats={hud.stats}
          dayCount={hud.dayCount}
          lastSavedAt={hud.lastSavedAt}
          isFullscreen={isFullscreen}
          fullscreenNote={fullscreenNote}
          onToggleFullscreen={handleToggleFullscreen}
          onResume={handleResume}
          onSave={handleSave}
          onOpenSettings={() => setSettingsOpen(true)}
          onTitle={handleReturnTitle}
        />
      )}

      {screen === 'gameover' && hud && (
        <GameOverModal
          stats={hud.stats}
          dayCount={hud.dayCount}
          onRespawn={handleRespawn}
          onTitle={handleReturnTitle}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          isTouch={isTouch}
          isSoftwareGl={isSoftwareGl}
          isFullscreen={isFullscreen}
          fullscreenSupported={fullscreenSupported}
          fullscreenNote={fullscreenNote}
          onToggleFullscreen={handleToggleFullscreen}
          onChange={handleSettingsChange}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {/* Non-blocking portrait orientation hint for phones */}
      {isTouch && isPortrait && !inventoryOpen && !settingsOpen && (
        <div className="fixed bottom-[154px] left-1/2 -translate-x-1/2 z-30 pointer-events-none px-3 py-1 text-[11px] font-medium text-sky-100 voxel-panel whitespace-nowrap">
          Putar HP ke posisi horizontal untuk pandangan terbaik
        </div>
      )}
    </main>
  );
}
