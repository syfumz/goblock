import { onAuthStateChanged } from 'firebase/auth';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameOverModal } from './components/GameOverModal';
import { Hud } from './components/Hud';
import { InventoryModal } from './components/InventoryModal';
import { MpAuthUser, MultiplayerModal } from './components/MultiplayerModal';
import { PauseModal } from './components/PauseModal';
import { RoomChatPanel } from './components/RoomChatPanel';
import { SettingsModal } from './components/SettingsModal';
import { TitleScreen } from './components/TitleScreen';
import { TradingModal } from './components/TradingModal';
import { GoblockEngine } from './game/engine';
import {
  auth,
  formatFriendlyFirebaseError,
  signInWithGoogle,
  signOutFirebase,
  testConnection,
} from './game/firebase';
import { FirestoreMultiplayerClient, RoomChatMessage } from './game/firestoreMultiplayer';
import { ConnectionStatus, RemotePlayerState } from './game/netProtocol';
import { getSaveSummary, loadSavedSettings, saveSettings } from './game/storage';
import {
  AppScreen,
  BlockType,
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
  const [mpModalOpen, setMpModalOpen] = useState(false);
  const [mpStatus, setMpStatus] = useState<ConnectionStatus>('disconnected');
  const [mpRoomCode, setMpRoomCode] = useState<string | null>(null);
  const [mpPlayers, setMpPlayers] = useState<RemotePlayerState[]>([]);
  const [mpHostId, setMpHostId] = useState<string | null>(null);
  const [mpYouId, setMpYouId] = useState<string | null>(null);
  const [mpMaxPlayers, setMpMaxPlayers] = useState<number>(8);
  const [mpMessages, setMpMessages] = useState<RoomChatMessage[]>([]);
  const [mpError, setMpError] = useState<string | null>(null);
  const [mpToast, setMpToast] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<MpAuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const mpClientRef = useRef<FirestoreMultiplayerClient | null>(null);
  const mpYouIdRef = useRef<string | null>(null);
  const mpToastTimerRef = useRef<number | null>(null);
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

  const showMpToast = useCallback((msg: string) => {
    setMpToast(msg);
    if (mpToastTimerRef.current !== null) window.clearTimeout(mpToastTimerRef.current);
    mpToastTimerRef.current = window.setTimeout(() => {
      setMpToast(null);
      mpToastTimerRef.current = null;
    }, 3200);
  }, []);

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

    // Startup Firebase connection check + auth readiness listener
    testConnection().catch(() => {});
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      if (user) {
        setAuthUser({
          uid: user.uid,
          displayName: user.displayName,
          email: user.email,
          emailVerified: user.emailVerified,
        });
      } else {
        setAuthUser(null);
      }
      setAuthReady(true);
    });

    const mp = new FirestoreMultiplayerClient({
      onStatusChange: (status) => {
        setMpStatus(status);
        document.body.dataset.mpStatus = status;
      },
      onRoomJoined: (snap) => {
        setMpModalOpen(false);
        setMpError(null);
        setMpRoomCode(snap.roomCode);
        setMpHostId(snap.hostId);
        setMpYouId(snap.youId);
        mpYouIdRef.current = snap.youId;
        setMpMaxPlayers(snap.maxPlayers);
        setMpPlayers(snap.players);
        setMpMessages([]);
        document.body.dataset.roomCode = snap.roomCode;
        document.body.dataset.playerCount = String(snap.players.filter((p) => p.connected).length);
        engineRef.current?.startMultiplayerSession({
          seed: snap.seed,
          mode: snap.mode,
          isHost: snap.hostId === snap.youId,
          youId: snap.youId,
          spawnIndex: snap.spawnIndex,
          timeOfDay: snap.timeOfDay,
          dayCount: snap.dayCount,
          weather: snap.weather,
          players: snap.players,
          edits: snap.edits,
          doors: snap.doors,
          chests: snap.chests,
          drops: snap.drops,
        });
        showMpToast(`Terhubung ke room ${snap.roomCode} (Firestore)`);
      },
      onRoomError: (_code, message) => {
        setMpError(message);
        showMpToast(message);
      },
      onHostChanged: (hostId, hostName) => {
        setMpHostId(hostId);
        engineRef.current?.setMpHost(hostId === mpYouIdRef.current);
        setMpPlayers((prev) => prev.map((p) => ({ ...p, isHost: p.id === hostId })));
        showMpToast(`${hostName} sekarang menjadi host room`);
      },
      onSettingsUpdated: (maxPlayers) => {
        setMpMaxPlayers(maxPlayers);
      },
      onPlayerJoined: (player) => {
        engineRef.current?.upsertRemotePlayer(player);
        setMpPlayers((prev) => {
          const next = [...prev.filter((p) => p.id !== player.id), player];
          document.body.dataset.playerCount = String(next.filter((p) => p.connected).length);
          return next;
        });
        showMpToast(`${player.name} bergabung`);
      },
      onPlayerLeft: (playerId, name) => {
        engineRef.current?.removeRemotePlayer(playerId);
        setMpPlayers((prev) => {
          const next = prev.filter((p) => p.id !== playerId);
          document.body.dataset.playerCount = String(next.filter((p) => p.connected).length);
          return next;
        });
        showMpToast(`${name} keluar dari room`);
      },
      onPlayerUpdated: (player) => {
        if (player.id !== mpYouIdRef.current) {
          engineRef.current?.upsertRemotePlayer(player);
        }
        setMpPlayers((prev) => {
          const next = prev.map((p) => (p.id === player.id ? player : p));
          document.body.dataset.playerCount = String(next.filter((p) => p.connected).length);
          return next;
        });
      },
      onPlayerMoved: (state) => {
        engineRef.current?.updateRemotePlayerMove(state);
      },
      onPlayerSwung: (playerId, swingSeq) => {
        engineRef.current?.triggerRemotePlayerSwing(playerId, swingSeq);
      },
      onBlockChanged: (x, y, z, blockId, byPlayerId) => {
        if (byPlayerId === mpYouIdRef.current) return;
        engineRef.current?.applyRemoteBlockChange(x, y, z, blockId as BlockType);
      },
      onDoorChanged: (x, y, z, open, byPlayerId) => {
        if (byPlayerId === mpYouIdRef.current) return;
        engineRef.current?.applyRemoteDoorChange(x, y, z, open);
      },
      onChestChanged: (x, y, z, slots, byPlayerId) => {
        if (byPlayerId === mpYouIdRef.current) return;
        engineRef.current?.applyRemoteChestChange(x, y, z, slots);
      },
      onWorldTime: (timeOfDay, dayCount, weather) => {
        engineRef.current?.applyRemoteWorldTime(timeOfDay, dayCount, weather);
      },
      onDropSpawned: (drop) => {
        engineRef.current?.spawnRemoteDrop(drop);
      },
      onDropRemoved: (dropId) => {
        engineRef.current?.removeRemoteDrop(dropId);
      },
      onPickupOk: (drop) => {
        engineRef.current?.confirmLocalPickup(drop);
      },
      onPickupDenied: (dropId) => {
        engineRef.current?.clearDropPickupPending(dropId);
      },
      onChatMessage: (message) => {
        setMpMessages((prev) => {
          if (prev.some((m) => m.id === message.id)) return prev;
          return [...prev, message]
            .sort((a, b) => a.createdAtMs - b.createdAtMs)
            .slice(-40);
        });
      },
    });
    mpClientRef.current = mp;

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
        onNetPlayerMove: (state) => {
          mpClientRef.current?.sendMove(state);
        },
        onNetPlayerSwing: () => {
          mpClientRef.current?.sendSwing();
        },
        onNetBlockEdit: (x, y, z, blockId) => {
          mpClientRef.current?.sendBlockEdit(x, y, z, blockId).catch((e) => {
            showMpToast(formatFriendlyFirebaseError(e));
          });
        },
        onNetDoorToggle: (x, y, z, open) => {
          mpClientRef.current?.sendDoorToggle(x, y, z, open).catch((e) => {
            showMpToast(formatFriendlyFirebaseError(e));
          });
        },
        onNetChestUpdate: (x, y, z, slots) => {
          mpClientRef.current?.sendChestUpdate(x, y, z, slots).catch((e) => {
            showMpToast(formatFriendlyFirebaseError(e));
          });
        },
        onNetDropSpawn: (itemId, count, x, y, z, vy, durability) => {
          mpClientRef.current?.sendDropSpawn(itemId, count, x, y, z, vy, durability).catch((e) => {
            showMpToast(formatFriendlyFirebaseError(e));
          });
        },
        onNetDropPickup: (dropId) => {
          mpClientRef.current?.sendDropPickup(dropId).catch(() => {});
        },
        onNetWorldTime: (timeOfDay, dayCount, weather) => {
          mpClientRef.current?.sendWorldTime(timeOfDay, dayCount, weather);
        },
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
      if (mpToastTimerRef.current !== null) window.clearTimeout(mpToastTimerRef.current);
      unsubAuth();
      mp.dispose();
      mpClientRef.current = null;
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

  const handleOpenMultiplayer = useCallback(() => {
    setMpError(null);
    setMpModalOpen(true);
  }, []);

  const handleGoogleSignIn = useCallback(async () => {
    setMpError(null);
    setAuthLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setMpError(formatFriendlyFirebaseError(err));
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const handleGoogleSignOut = useCallback(async () => {
    setMpError(null);
    try {
      await mpClientRef.current?.leaveRoom();
      await signOutFirebase();
    } catch (err) {
      setMpError(formatFriendlyFirebaseError(err));
    }
  }, []);

  const handleCreateRoom = useCallback(
    (params: { playerName: string; skinColor: string; mode: GameMode; maxPlayers: number }) => {
      setMpError(null);
      mpClientRef.current?.createRoom(params).catch((err) => {
        setMpError(formatFriendlyFirebaseError(err));
      });
    },
    [],
  );

  const handleJoinRoom = useCallback(
    (params: { roomCode: string; playerName: string; skinColor: string }) => {
      setMpError(null);
      mpClientRef.current?.joinRoom(params).catch((err) => {
        setMpError(formatFriendlyFirebaseError(err));
      });
    },
    [],
  );

  const handleLeaveRoom = useCallback(() => {
    mpClientRef.current?.leaveRoom().catch(() => {});
    setMpRoomCode(null);
    setMpPlayers([]);
    setMpMessages([]);
    setMpHostId(null);
    setMpYouId(null);
    mpYouIdRef.current = null;
    delete document.body.dataset.roomCode;
    delete document.body.dataset.playerCount;
    setInventoryOpen(false);
    setSettingsOpen(false);
    engineRef.current?.leaveMultiplayerSession();
    showMpToast('Kamu keluar dari room multiplayer');
  }, [showMpToast]);

  const handleSendChatMessage = useCallback(
    async (text: string): Promise<boolean> => {
      const me = mpPlayers.find((p) => p.id === mpYouIdRef.current);
      const senderName = me?.name || authUser?.displayName || 'Pemain';
      const skinColor = me?.skinColor || '#22c55e';
      return (await mpClientRef.current?.sendChatMessage(text, senderName, skinColor)) ?? false;
    },
    [mpPlayers, authUser],
  );

  const handleCopyRoomCode = useCallback(() => {
    if (!mpRoomCode) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(mpRoomCode).catch(() => {});
    }
    showMpToast(`Kode room ${mpRoomCode} disalin`);
  }, [mpRoomCode, showMpToast]);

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

  const handleVillagerTrade = useCallback((tradeId: string) => {
    return engineRef.current?.executeVillagerTrade(tradeId) ?? { ok: false, reason: 'Mesin belum siap' };
  }, []);

  const handleCloseTrading = useCallback(() => {
    engineRef.current?.closeTrading();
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
          onOpenMultiplayer={handleOpenMultiplayer}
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
          inventoryOpen={inventoryOpen || Boolean(hud.activeVillager)}
          isFullscreen={isFullscreen}
          fullscreenNote={fullscreenNote}
          mpRoomCode={mpRoomCode}
          mpPlayerCount={mpPlayers.filter((p) => p.connected).length}
          mpMaxPlayers={mpMaxPlayers}
          mpStatus={mpStatus}
          onCopyRoomCode={handleCopyRoomCode}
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

      {screen === 'playing' && mpRoomCode && !inventoryOpen && !hud?.activeVillager && (
        <RoomChatPanel
          messages={mpMessages}
          players={mpPlayers}
          youId={mpYouId}
          onSendMessage={handleSendChatMessage}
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

      {screen === 'playing' && hud && hud.activeVillager && (
        <TradingModal
          villager={hud.activeVillager}
          inventory={hud.inventory}
          icons={icons}
          onTrade={handleVillagerTrade}
          onClose={handleCloseTrading}
        />
      )}

      {screen === 'paused' && hud && !settingsOpen && (
        <PauseModal
          stats={hud.stats}
          dayCount={hud.dayCount}
          lastSavedAt={hud.lastSavedAt}
          isFullscreen={isFullscreen}
          fullscreenNote={fullscreenNote}
          mpRoomCode={mpRoomCode}
          mpPlayers={mpPlayers}
          mpIsHost={Boolean(mpHostId && mpYouId && mpHostId === mpYouId)}
          mpMaxPlayers={mpMaxPlayers}
          onCopyRoomCode={handleCopyRoomCode}
          onLeaveRoom={handleLeaveRoom}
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

      {mpModalOpen && (
        <MultiplayerModal
          defaultMode={selectedMode}
          loading={mpStatus === 'connecting' || mpStatus === 'reconnecting'}
          error={mpError}
          authReady={authReady}
          authUser={authUser}
          authLoading={authLoading}
          onSignIn={handleGoogleSignIn}
          onSignOut={handleGoogleSignOut}
          onClearError={() => setMpError(null)}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onClose={() => {
            if (mpStatus === 'connecting') mpClientRef.current?.leaveRoom().catch(() => {});
            setMpModalOpen(false);
          }}
        />
      )}

      {mpToast && (
        <div
          className="fixed top-14 right-3 z-50 pointer-events-none px-3 py-1.5 text-xs font-semibold text-sky-100 voxel-panel border-sky-400/50"
          data-testid="mp-toast"
        >
          {mpToast}
        </div>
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
      {isTouch && isPortrait && !inventoryOpen && !settingsOpen && !hud?.activeVillager && (
        <div className="fixed bottom-[154px] left-1/2 -translate-x-1/2 z-30 pointer-events-none px-3 py-1 text-[11px] font-medium text-sky-100 voxel-panel whitespace-nowrap">
          Putar HP ke posisi horizontal untuk pandangan terbaik
        </div>
      )}
    </main>
  );
}
