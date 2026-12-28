import { useMemo, useState } from 'react';
import { BookOpen, Flame, Scissors, Search, X } from 'lucide-react';
import { HOTBAR_SIZE, INVENTORY_SIZE } from '../game/blocks';
import {
  autoFillRecipeToGrid,
  canFitRecipeInGrid,
  canPlayerCraftRecipe,
  consumeCraftingGrid,
  CRAFTING_RECIPES,
  CraftingRecipe,
  filterCraftingRecipes,
  getCraftingOutputSlot,
  getRecipeIngredients,
  matchCraftingRecipe,
  RecipeCategory,
  splitStackCounts,
} from '../game/crafting';
import { ALL_CREATIVE_ITEMS, getItemDef, getMaxStackSize } from '../game/items';
import { ActiveStation, FurnaceState, GameMode, InventorySlot } from '../game/types';
import { decodeSlotAddr, ItemSlot, SlotAddress } from './ItemSlot';

const RECIPE_CATEGORIES: { id: RecipeCategory; label: string }[] = [
  { id: 'all', label: 'Semua' },
  { id: 'tools', label: 'Alat' },
  { id: 'building', label: 'Bangunan' },
  { id: 'station', label: 'Stasiun' },
  { id: 'food', label: 'Pangan' },
  { id: 'misc', label: 'Lainnya' },
];

interface InventoryModalProps {
  inventory: (InventorySlot | null)[];
  selectedSlot: number;
  mode: GameMode;
  icons: Record<number, string>;
  activeStation: ActiveStation | null;
  furnaceState: FurnaceState | null;
  chestSlots: (InventorySlot | null)[] | null;
  onUpdateInventory: (next: (InventorySlot | null)[]) => void;
  onCraftFromGrid: (
    grid: (InventorySlot | null)[],
    gridSize: 2 | 3,
    nextInventory?: (InventorySlot | null)[],
  ) => void;
  onFurnaceAction: (
    action: 'set_input' | 'set_fuel' | 'take_output',
    slot: InventorySlot | null,
    nextInventory?: (InventorySlot | null)[],
  ) => void;
  onChestUpdate: (nextChest: (InventorySlot | null)[], nextInventory: (InventorySlot | null)[]) => void;
  onPickCreative: (itemId: number) => void;
  onReturnItems: (items: InventorySlot[]) => void;
  onClose: () => void;
}

function cloneSlots(arr: (InventorySlot | null)[]): (InventorySlot | null)[] {
  return arr.map((s) => (s ? { ...s } : null));
}

function mergeTwoSlots(
  src: InventorySlot,
  dst: InventorySlot | null,
): { src: InventorySlot | null; dst: InventorySlot } {
  const maxStack = getMaxStackSize(src.blockId);
  if (
    dst &&
    dst.blockId === src.blockId &&
    maxStack > 1 &&
    !src.durability &&
    !dst.durability &&
    dst.count < maxStack
  ) {
    const move = Math.min(maxStack - dst.count, src.count);
    const rem = src.count - move;
    return {
      src: rem > 0 ? { ...src, count: rem } : null,
      dst: { ...dst, count: dst.count + move },
    };
  }
  return { src: dst ? { ...dst } : null, dst: { ...src } };
}

export function InventoryModal({
  inventory,
  selectedSlot,
  mode,
  icons,
  activeStation,
  furnaceState,
  chestSlots,
  onUpdateInventory,
  onCraftFromGrid,
  onFurnaceAction,
  onChestUpdate,
  onPickCreative,
  onReturnItems,
  onClose,
}: InventoryModalProps) {
  const isCraftingTable = activeStation?.kind === 'crafting';
  const isFurnace = activeStation?.kind === 'furnace';
  const isChest = activeStation?.kind === 'chest';
  const gridSize: 2 | 3 = isCraftingTable ? 3 : 2;

  const [craftGrid, setCraftGrid] = useState<(InventorySlot | null)[]>(() =>
    Array.from({ length: gridSize * gridSize }, () => null),
  );
  const [picked, setPicked] = useState<SlotAddress | null>(null);
  const [dragFrom, setDragFrom] = useState<SlotAddress | null>(null);
  const [hoveredName, setHoveredName] = useState<string>('');
  const [showRecipes, setShowRecipes] = useState<boolean>(isCraftingTable);
  const [recipeCategory, setRecipeCategory] = useState<RecipeCategory>('all');
  const [recipeSearch, setRecipeSearch] = useState<string>('');
  const [previewRecipeId, setPreviewRecipeId] = useState<string | null>(null);
  const [craftFlash, setCraftFlash] = useState<boolean>(false);

  const craftOutput = useMemo(
    () => getCraftingOutputSlot(craftGrid, gridSize),
    [craftGrid, gridSize],
  );
  const matchedRecipe = useMemo(
    () => matchCraftingRecipe(craftGrid, gridSize),
    [craftGrid, gridSize],
  );

  const availableRecipes = useMemo(
    () => CRAFTING_RECIPES.filter((r) => canFitRecipeInGrid(r, gridSize)),
    [gridSize],
  );

  const filteredRecipes = useMemo(
    () => filterCraftingRecipes(availableRecipes, recipeCategory, recipeSearch),
    [availableRecipes, recipeCategory, recipeSearch],
  );

  const previewRecipe = useMemo(() => {
    if (previewRecipeId) {
      return availableRecipes.find((r) => r.id === previewRecipeId) ?? null;
    }
    return matchedRecipe ?? filteredRecipes[0] ?? null;
  }, [previewRecipeId, availableRecipes, matchedRecipe, filteredRecipes]);

  const inventoryCounts = useMemo(() => {
    const counts = new Map<number, number>();
    for (const s of inventory) {
      if (s && s.count > 0) counts.set(s.blockId, (counts.get(s.blockId) ?? 0) + s.count);
    }
    for (const s of craftGrid) {
      if (s && s.count > 0) counts.set(s.blockId, (counts.get(s.blockId) ?? 0) + s.count);
    }
    return counts;
  }, [inventory, craftGrid]);

  const getSlotByAddr = (addr: SlotAddress): InventorySlot | null => {
    if (addr.area === 'inv') return inventory[addr.index] ?? null;
    if (addr.area === 'craft') return craftGrid[addr.index] ?? null;
    if (addr.area === 'furnace_input') return furnaceState?.input ?? null;
    if (addr.area === 'furnace_fuel') return furnaceState?.fuel ?? null;
    if (addr.area === 'furnace_output') return furnaceState?.output ?? null;
    if (addr.area === 'chest') return chestSlots?.[addr.index] ?? null;
    return null;
  };

  const handleCloseClean = () => {
    const leftovers = craftGrid.filter((s): s is InventorySlot => !!s && s.count > 0);
    if (leftovers.length > 0) {
      onReturnItems(leftovers);
    }
    onClose();
  };

  const performTransfer = (from: SlotAddress, to: SlotAddress) => {
    if (from.area === to.area && from.index === to.index) return;
    if (to.area === 'furnace_output') return;

    const src = getSlotByAddr(from);
    if (!src) return;

    // Furnace output -> inventory
    if (from.area === 'furnace_output') {
      if (to.area === 'inv') {
        const nextInv = cloneSlots(inventory);
        const dst = nextInv[to.index];
        const merged = mergeTwoSlots(src, dst);
        if (!merged.src) {
          nextInv[to.index] = merged.dst;
          onFurnaceAction('take_output', null, nextInv);
        } else if (!dst || dst.blockId !== src.blockId) {
          return;
        } else {
          nextInv[to.index] = merged.dst;
          onFurnaceAction('take_output', merged.src, nextInv);
        }
      }
      return;
    }

    // Inv <-> Inv
    if (from.area === 'inv' && to.area === 'inv') {
      const next = cloneSlots(inventory);
      const res = mergeTwoSlots(src, next[to.index]);
      next[from.index] = res.src;
      next[to.index] = res.dst;
      onUpdateInventory(next);
      return;
    }

    // Craft <-> Craft
    if (from.area === 'craft' && to.area === 'craft') {
      const next = cloneSlots(craftGrid);
      const res = mergeTwoSlots(src, next[to.index]);
      next[from.index] = res.src;
      next[to.index] = res.dst;
      setCraftGrid(next);
      return;
    }

    // Inv -> Craft
    if (from.area === 'inv' && to.area === 'craft') {
      const nextInv = cloneSlots(inventory);
      const nextCraft = cloneSlots(craftGrid);
      const res = mergeTwoSlots(src, nextCraft[to.index]);
      nextInv[from.index] = res.src;
      nextCraft[to.index] = res.dst;
      onUpdateInventory(nextInv);
      setCraftGrid(nextCraft);
      return;
    }

    // Craft -> Inv
    if (from.area === 'craft' && to.area === 'inv') {
      const nextInv = cloneSlots(inventory);
      const nextCraft = cloneSlots(craftGrid);
      const res = mergeTwoSlots(src, nextInv[to.index]);
      nextCraft[from.index] = res.src;
      nextInv[to.index] = res.dst;
      setCraftGrid(nextCraft);
      onUpdateInventory(nextInv);
      return;
    }

    // Inv -> Furnace input / fuel
    if (from.area === 'inv' && (to.area === 'furnace_input' || to.area === 'furnace_fuel')) {
      const nextInv = cloneSlots(inventory);
      const curDst = to.area === 'furnace_input' ? furnaceState?.input ?? null : furnaceState?.fuel ?? null;
      const res = mergeTwoSlots(src, curDst);
      nextInv[from.index] = res.src;
      onFurnaceAction(to.area === 'furnace_input' ? 'set_input' : 'set_fuel', res.dst, nextInv);
      return;
    }

    // Furnace input / fuel -> Inv
    if ((from.area === 'furnace_input' || from.area === 'furnace_fuel') && to.area === 'inv') {
      const nextInv = cloneSlots(inventory);
      const res = mergeTwoSlots(src, nextInv[to.index]);
      nextInv[to.index] = res.dst;
      onFurnaceAction(from.area === 'furnace_input' ? 'set_input' : 'set_fuel', res.src, nextInv);
      return;
    }

    // Chest <-> Inv
    if (chestSlots) {
      if (from.area === 'inv' && to.area === 'chest') {
        const nextInv = cloneSlots(inventory);
        const nextChest = cloneSlots(chestSlots);
        const res = mergeTwoSlots(src, nextChest[to.index]);
        nextInv[from.index] = res.src;
        nextChest[to.index] = res.dst;
        onChestUpdate(nextChest, nextInv);
      } else if (from.area === 'chest' && to.area === 'inv') {
        const nextInv = cloneSlots(inventory);
        const nextChest = cloneSlots(chestSlots);
        const res = mergeTwoSlots(src, nextInv[to.index]);
        nextChest[from.index] = res.src;
        nextInv[to.index] = res.dst;
        onChestUpdate(nextChest, nextInv);
      } else if (from.area === 'chest' && to.area === 'chest') {
        const nextChest = cloneSlots(chestSlots);
        const res = mergeTwoSlots(src, nextChest[to.index]);
        nextChest[from.index] = res.src;
        nextChest[to.index] = res.dst;
        onChestUpdate(nextChest, inventory);
      }
    }
  };

  const handleSlotClick = (addr: SlotAddress) => {
    // Clicking crafting output crafts 1 batch immediately into player's inventory!
    if (addr.area === 'furnace_output') {
      if (!furnaceState?.output) return;
      onFurnaceAction('take_output', null);
      return;
    }

    if (picked === null) {
      const s = getSlotByAddr(addr);
      if (s) setPicked(addr);
      return;
    }

    if (picked.area === addr.area && picked.index === addr.index) {
      setPicked(null);
      return;
    }

    performTransfer(picked, addr);
    setPicked(null);
  };

  const handleCraftOutputClick = () => {
    if (!craftOutput || !matchedRecipe) return;
    // Place crafted output directly into player's unified inventory, consuming 1 per cell
    const nextCraft = consumeCraftingGrid(craftGrid);
    onCraftFromGrid(craftGrid, gridSize);
    setCraftGrid(nextCraft);
    setPicked(null);
    setCraftFlash(false);
    window.requestAnimationFrame(() => setCraftFlash(true));
    window.setTimeout(() => setCraftFlash(false), 350);
  };

  const handleRecipeClick = (recipe: CraftingRecipe) => {
    setPreviewRecipeId(recipe.id);
    const filled = autoFillRecipeToGrid(recipe, inventory, craftGrid, gridSize);
    if (!filled) return;
    onUpdateInventory(filled.inventory);
    setCraftGrid(filled.grid);
    setPicked(null);
  };

  // Splits half of a stack into the first empty slot in the same area (or inventory fallback)
  const handleSplitSlot = (addr: SlotAddress) => {
    const src = getSlotByAddr(addr);
    if (!src || src.count <= 1 || src.durability) return;
    const { keep, split } = splitStackCounts(src.count);
    if (split <= 0) return;

    if (addr.area === 'inv') {
      const emptyIdx = inventory.findIndex((s) => !s);
      if (emptyIdx < 0) {
        setHoveredName('Tas penuh — tidak ada slot kosong untuk membagi tumpukan');
        return;
      }
      const next = cloneSlots(inventory);
      next[addr.index] = { ...src, count: keep };
      next[emptyIdx] = { ...src, count: split };
      onUpdateInventory(next);
      setPicked({ area: 'inv', index: emptyIdx });
      return;
    }

    if (addr.area === 'craft') {
      const emptyIdx = craftGrid.findIndex((s) => !s);
      if (emptyIdx >= 0) {
        const nextCraft = cloneSlots(craftGrid);
        nextCraft[addr.index] = { ...src, count: keep };
        nextCraft[emptyIdx] = { ...src, count: split };
        setCraftGrid(nextCraft);
        setPicked({ area: 'craft', index: emptyIdx });
      }
      return;
    }

    if (addr.area === 'chest' && chestSlots) {
      const emptyIdx = chestSlots.findIndex((s) => !s);
      if (emptyIdx >= 0) {
        const nextChest = cloneSlots(chestSlots);
        nextChest[addr.index] = { ...src, count: keep };
        nextChest[emptyIdx] = { ...src, count: split };
        onChestUpdate(nextChest, inventory);
        setPicked({ area: 'chest', index: emptyIdx });
      }
    }
  };

  const handleDropSlot = (target: SlotAddress, raw: string) => {
    const decoded = dragFrom ?? decodeSlotAddr(raw);
    setDragFrom(null);
    if (!decoded) return;
    performTransfer(decoded, target);
    setPicked(null);
  };

  const pickedSlotData = picked ? getSlotByAddr(picked) : null;
  const canSplitPicked =
    !!picked &&
    !!pickedSlotData &&
    pickedSlotData.count > 1 &&
    !pickedSlotData.durability &&
    (picked.area === 'inv' || picked.area === 'craft' || picked.area === 'chest');

  const burnRatio =
    furnaceState && furnaceState.burnTotal > 0
      ? Math.max(0, Math.min(1, furnaceState.burnTime / furnaceState.burnTotal))
      : 0;
  const cookRatio =
    furnaceState && furnaceState.cookTotal > 0
      ? Math.max(0, Math.min(1, furnaceState.cookTime / furnaceState.cookTotal))
      : 0;

  const title = isCraftingTable
    ? 'Meja Kerajinan (3×3)'
    : isFurnace
      ? 'Tungku Peleburan'
      : isChest
        ? 'Peti Penyimpanan'
        : 'Inventory & Kerajinan';

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-2 sm:p-4"
      style={{ backgroundColor: 'rgba(8, 12, 20, 0.76)' }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`voxel-panel w-full ${
          showRecipes ? 'max-w-[680px]' : 'max-w-[520px]'
        } max-h-[92vh] overflow-y-auto p-3.5 sm:p-5 flex flex-col gap-3`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-bold text-lg sm:text-xl text-white tracking-wide">{title}</h2>
            <p className="text-[11px] sm:text-xs text-slate-300">
              {picked
                ? `Memindahkan ${getItemDef(getSlotByAddr(picked)?.blockId ?? 0).name} — ketuk slot tujuan`
                : hoveredName || 'Seret (PC) atau ketuk (HP) item untuk memindahkan'}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {canSplitPicked && picked && (
              <button
                type="button"
                onClick={() => handleSplitSlot(picked)}
                title="Bagi setengah tumpukan ke slot kosong"
                className="h-9 px-2.5 flex items-center gap-1 text-xs font-semibold bg-amber-600/80 hover:bg-amber-500 border-2 border-amber-300/80 text-white cursor-pointer"
              >
                <Scissors className="w-3.5 h-3.5" />
                <span>Bagi ½</span>
              </button>
            )}
            {!isFurnace && !isChest && (
              <button
                type="button"
                onClick={() => setShowRecipes((v) => !v)}
                className={`h-9 px-2.5 flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
                  showRecipes
                    ? 'bg-emerald-700 border-2 border-emerald-400 text-white'
                    : 'voxel-slot text-slate-200 hover:text-white'
                }`}
              >
                <BookOpen className="w-4 h-4" />
                <span className="hidden sm:inline">Resep</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleCloseClean}
              aria-label="Tutup"
              className="w-9 h-9 flex items-center justify-center text-slate-200 hover:text-white voxel-slot cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Top Station Panel */}
        {isFurnace && furnaceState && (
          <div className="flex items-center justify-center gap-4 sm:gap-6 py-3 px-2 bg-slate-950/45 border border-white/10">
            <div className="flex flex-col items-center gap-2">
              <div className="flex flex-col items-center gap-1">
                <span className="text-[10px] text-slate-400 uppercase tracking-wide">Bahan</span>
                <ItemSlot
                  slot={furnaceState.input}
                  icon={furnaceState.input ? icons[furnaceState.input.blockId] : undefined}
                  mode={mode}
                  address={{ area: 'furnace_input', index: 0 }}
                  selected={picked?.area === 'furnace_input'}
                  hintLabel="Bijih / Daging Mentah / Pasir"
                  onClickSlot={handleSlotClick}
                  onDragStartSlot={setDragFrom}
                  onDropSlot={handleDropSlot}
                  onHoverSlot={setHoveredName}
                />
              </div>

              {/* Animated fire indicator */}
              <div className="relative w-7 h-7 flex items-center justify-center" title="Api tungku">
                <Flame className="w-6 h-6 text-slate-700" />
                {burnRatio > 0 && (
                  <div
                    className="absolute inset-x-0 bottom-0 overflow-hidden flex items-end justify-center"
                    style={{ height: `${Math.max(20, Math.round(burnRatio * 100))}%` }}
                  >
                    <Flame className="w-6 h-6 text-amber-400 fill-orange-500 animate-pulse shrink-0" />
                  </div>
                )}
              </div>

              <div className="flex flex-col items-center gap-1">
                <ItemSlot
                  slot={furnaceState.fuel}
                  icon={furnaceState.fuel ? icons[furnaceState.fuel.blockId] : undefined}
                  mode={mode}
                  address={{ area: 'furnace_fuel', index: 0 }}
                  selected={picked?.area === 'furnace_fuel'}
                  hintLabel="Bahan Bakar (Batu Bara / Kayu / Tongkat)"
                  onClickSlot={handleSlotClick}
                  onDragStartSlot={setDragFrom}
                  onDropSlot={handleDropSlot}
                  onHoverSlot={setHoveredName}
                />
                <span className="text-[10px] text-slate-400 uppercase tracking-wide">Bakar</span>
              </div>
            </div>

            {/* Animated smelting progress arrow */}
            <div className="w-16 sm:w-24 flex flex-col items-center gap-1">
              <div className="w-full h-3 bg-slate-900 border border-white/15 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 to-yellow-300 transition-all duration-100"
                  style={{ width: `${Math.round(cookRatio * 100)}%` }}
                />
              </div>
              <span className="text-[10px] font-mono text-amber-300 tabular-nums">
                {burnRatio > 0 ? `${Math.round(cookRatio * 100)}%` : 'Padam'}
              </span>
            </div>

            <div className="flex flex-col items-center gap-1">
              <span className="text-[10px] text-amber-300 uppercase tracking-wide">Hasil</span>
              <ItemSlot
                slot={furnaceState.output}
                icon={furnaceState.output ? icons[furnaceState.output.blockId] : undefined}
                mode={mode}
                address={{ area: 'furnace_output', index: 0 }}
                readOnlyOutput
                sizeClass="w-12 h-12 sm:w-14 sm:h-14"
                hintLabel="Ketuk untuk mengambil hasil peleburan"
                onClickSlot={handleSlotClick}
                onHoverSlot={setHoveredName}
              />
            </div>
          </div>
        )}

        {isChest && chestSlots && (
          <div className="flex flex-col gap-1.5">
            <h3 className="text-xs font-semibold text-amber-300 tracking-wide">Isi Peti (27 Slot)</h3>
            <div className="grid grid-cols-9 gap-1 sm:gap-1.5 justify-items-center">
              {chestSlots.map((slot, idx) => (
                <ItemSlot
                  key={`c-${idx}`}
                  slot={slot}
                  icon={slot ? icons[slot.blockId] : undefined}
                  mode={mode}
                  address={{ area: 'chest', index: idx }}
                  selected={picked?.area === 'chest' && picked.index === idx}
                  onClickSlot={handleSlotClick}
                  onContextMenuSlot={handleSplitSlot}
                  onDragStartSlot={setDragFrom}
                  onDropSlot={handleDropSlot}
                  onHoverSlot={setHoveredName}
                />
              ))}
            </div>
          </div>
        )}

        {!isFurnace && !isChest && (
          <div className="flex flex-col md:flex-row gap-3 items-stretch">
            {/* Crafting Grid (2x2 in Inventory, 3x3 in Crafting Table) */}
            <div className="flex-1 flex items-center justify-center gap-3 sm:gap-5 p-3 bg-slate-950/45 border border-white/10">
              <div
                className={`grid gap-1 sm:gap-1.5 ${gridSize === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}
                aria-label={`Grid kerajinan ${gridSize}x${gridSize}`}
              >
                {craftGrid.map((slot, idx) => (
                  <ItemSlot
                    key={`cr-${idx}`}
                    slot={slot}
                    icon={slot ? icons[slot.blockId] : undefined}
                    mode={mode}
                    address={{ area: 'craft', index: idx }}
                    selected={picked?.area === 'craft' && picked.index === idx}
                    onClickSlot={handleSlotClick}
                    onContextMenuSlot={handleSplitSlot}
                    onDragStartSlot={setDragFrom}
                    onDropSlot={handleDropSlot}
                    onHoverSlot={setHoveredName}
                  />
                ))}
              </div>

              <span className="text-xl font-bold text-slate-300" aria-hidden="true">→</span>

              <div className="flex flex-col items-center gap-1">
                <span className="text-[10px] text-amber-300 uppercase tracking-wide">Hasil</span>
                <ItemSlot
                  slot={craftOutput}
                  icon={craftOutput ? icons[craftOutput.blockId] : undefined}
                  mode={mode}
                  address={{ area: 'furnace_output', index: 99 }}
                  readOnlyOutput
                  flash={craftFlash}
                  sizeClass="w-12 h-12 sm:w-14 sm:h-14"
                  hintLabel={matchedRecipe ? `Klik untuk membuat ${matchedRecipe.label}` : 'Susun resep'}
                  onClickSlot={handleCraftOutputClick}
                  onHoverSlot={setHoveredName}
                />
              </div>
            </div>

            {/* Upgraded Recipe Book: search, categories, grid & ingredient availability preview */}
            {showRecipes && (
              <div className="w-full md:w-[300px] p-2 bg-slate-950/60 border border-white/10 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[10px] font-semibold text-emerald-300 uppercase tracking-wide">
                    Buku Resep ({filteredRecipes.length})
                  </span>
                </div>

                {/* Search Input */}
                <label className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 pointer-events-none" />
                  <input
                    type="text"
                    value={recipeSearch}
                    onChange={(e) => setRecipeSearch(e.target.value)}
                    placeholder="Cari resep..."
                    aria-label="Cari resep crafting"
                    className="w-full h-7 pl-7 pr-2 bg-slate-900/90 border border-white/15 text-[11px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                  />
                </label>

                {/* Category Tabs */}
                <div className="flex flex-wrap gap-1">
                  {RECIPE_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setRecipeCategory(cat.id)}
                      className={`px-1.5 py-0.5 text-[10px] font-semibold border cursor-pointer ${
                        recipeCategory === cat.id
                          ? 'bg-emerald-700 border-emerald-400 text-white'
                          : 'bg-slate-900/70 border-slate-700/70 text-slate-300 hover:text-white'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                {/* Recipe Icon Grid */}
                <div className="max-h-[120px] md:max-h-[130px] overflow-y-auto grid grid-cols-5 sm:grid-cols-7 md:grid-cols-5 gap-1 pr-0.5">
                  {filteredRecipes.map((r) => {
                    const craftable = canPlayerCraftRecipe(r, inventory, gridSize);
                    const isPreview = previewRecipe?.id === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => handleRecipeClick(r)}
                        onMouseEnter={() => {
                          setPreviewRecipeId(r.id);
                          setHoveredName(`${r.label} (×${r.outputCount})`);
                        }}
                        title={craftable ? `Buat ${r.label} (×${r.outputCount})` : `${r.label} — bahan kurang`}
                        aria-label={`Resep ${r.label}`}
                        className={`relative h-9 flex items-center justify-center border cursor-pointer ${
                          isPreview
                            ? 'ring-1 ring-amber-300 '
                            : ''
                        }${
                          craftable
                            ? 'bg-emerald-900/55 border-emerald-400/75 hover:bg-emerald-800/75'
                            : 'bg-slate-900/45 border-slate-700/60 opacity-60 hover:opacity-90'
                        }`}
                      >
                        <img
                          src={icons[r.outputId]}
                          alt=""
                          className="w-6 h-6 pixelated pointer-events-none"
                          draggable={false}
                        />
                        {r.outputCount > 1 && (
                          <span className="absolute bottom-0 right-0.5 text-[9px] font-mono font-bold text-white text-outline">
                            {r.outputCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {filteredRecipes.length === 0 && (
                    <div className="col-span-full py-3 text-center text-[11px] text-slate-400">
                      Tidak ada resep yang cocok
                    </div>
                  )}
                </div>

                {/* Ingredient Availability Strip */}
                {previewRecipe && (
                  <div className="pt-1.5 border-t border-white/10 flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-semibold text-amber-200 truncate">{previewRecipe.label}</span>
                      <span className="font-mono text-slate-400">×{previewRecipe.outputCount}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {Array.from(getRecipeIngredients(previewRecipe).entries()).map(([ingId, reqCount]) => {
                        const have = inventoryCounts.get(ingId) ?? 0;
                        const ok = have >= reqCount;
                        return (
                          <div
                            key={ingId}
                            title={`${getItemDef(ingId).name}: ${have}/${reqCount}`}
                            className={`flex items-center gap-1 px-1 py-0.5 border text-[10px] font-mono ${
                              ok
                                ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'
                                : 'bg-rose-950/50 border-rose-500/50 text-rose-300'
                            }`}
                          >
                            {icons[ingId] && (
                              <img src={icons[ingId]} alt="" className="w-4 h-4 pixelated pointer-events-none" draggable={false} />
                            )}
                            <span>{have}/{reqCount}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Creative Item Catalog */}
        {mode === 'creative' && !isFurnace && !isChest && (
          <div className="flex flex-col gap-1.5">
            <h3 className="text-xs font-semibold text-amber-300 tracking-wide">
              Katalog Creative ({ALL_CREATIVE_ITEMS.length} item · gulir ke bawah)
            </h3>
            <div className="grid grid-cols-9 sm:grid-cols-10 gap-1 max-h-[192px] overflow-y-auto p-1.5 bg-slate-950/35 border border-white/10 justify-items-center">
              {ALL_CREATIVE_ITEMS.map((itemId) => {
                const def = getItemDef(itemId);
                return (
                  <button
                    key={itemId}
                    type="button"
                    onClick={() => onPickCreative(itemId)}
                    onMouseEnter={() => setHoveredName(def.name)}
                    title={def.name}
                    aria-label={`Ambil ${def.name}`}
                    className="w-9 h-9 flex items-center justify-center voxel-slot hover:border-amber-300 cursor-pointer"
                  >
                    <img
                      src={icons[itemId]}
                      alt=""
                      className="w-7 h-7 pixelated pointer-events-none"
                      draggable={false}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Unified Backpack (slots 9..35) */}
        <div className="flex flex-col items-center gap-1.5">
          <h3 className="text-xs font-semibold text-slate-300 tracking-wide w-full max-w-[448px]">
            Tas Material
          </h3>
          <div className="grid grid-cols-9 gap-1 sm:gap-1.5 w-fit">
            {Array.from({ length: INVENTORY_SIZE - HOTBAR_SIZE }, (_, i) => {
              const idx = HOTBAR_SIZE + i;
              const slot = inventory[idx];
              return (
                <ItemSlot
                  key={`b-${idx}`}
                  slot={slot}
                  icon={slot ? icons[slot.blockId] : undefined}
                  mode={mode}
                  address={{ area: 'inv', index: idx }}
                  selected={picked?.area === 'inv' && picked.index === idx}
                  onClickSlot={handleSlotClick}
                  onContextMenuSlot={handleSplitSlot}
                  onDragStartSlot={setDragFrom}
                  onDropSlot={handleDropSlot}
                  onHoverSlot={setHoveredName}
                />
              );
            })}
          </div>
        </div>

        {/* Unified Hotbar (slots 0..8) */}
        <div className="flex flex-col items-center gap-1.5 pt-2 border-t border-white/10">
          <h3 className="text-xs font-semibold text-emerald-300 tracking-wide w-full max-w-[448px]">
            Hotbar (1–9)
          </h3>
          <div className="grid grid-cols-9 gap-1 sm:gap-1.5 w-fit">
            {Array.from({ length: HOTBAR_SIZE }, (_, idx) => {
              const slot = inventory[idx];
              return (
                <ItemSlot
                  key={`h-${idx}`}
                  slot={slot}
                  icon={slot ? icons[slot.blockId] : undefined}
                  mode={mode}
                  address={{ area: 'inv', index: idx }}
                  selected={picked?.area === 'inv' && picked.index === idx}
                  dragOver={idx === selectedSlot && picked === null}
                  onClickSlot={handleSlotClick}
                  onContextMenuSlot={handleSplitSlot}
                  onDragStartSlot={setDragFrom}
                  onDropSlot={handleDropSlot}
                  onHoverSlot={setHoveredName}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
