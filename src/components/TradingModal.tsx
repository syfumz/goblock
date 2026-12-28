import { useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { getItemDef } from '../game/items';
import { ActiveVillagerHud, InventorySlot, ItemType } from '../game/types';
import { countItemInInventory, getDailyPhaseLabel } from '../game/villagerAi';

interface TradingModalProps {
  villager: ActiveVillagerHud;
  inventory: (InventorySlot | null)[];
  icons: Record<number, string>;
  onTrade: (tradeId: string) => { ok: boolean; reason?: string };
  onClose: () => void;
}

export function TradingModal({
  villager,
  inventory,
  icons,
  onTrade,
  onClose,
}: TradingModalProps) {
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const emeraldCount = countItemInInventory(inventory, ItemType.EMERALD);

  const handleTrade = (tradeId: string) => {
    const res = onTrade(tradeId);
    if (res.ok) {
      setFeedback({ ok: true, text: 'Transaksi berhasil!' });
    } else {
      setFeedback({ ok: false, text: res.reason ?? 'Transaksi gagal' });
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-6 bg-slate-950/75"
      role="dialog"
      aria-modal="true"
      aria-label={`Barter dengan ${villager.name}`}
    >
      <div className="voxel-panel w-full max-w-lg max-h-[88vh] flex flex-col bg-[#27272e] border-2 border-[#62626d] text-slate-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 bg-[#1d1d23] border-b border-[#4a4a55]">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display font-bold text-base sm:text-lg text-amber-200 truncate">
                {villager.name}
              </h2>
              <span className="px-2 py-0.5 text-[11px] font-semibold bg-emerald-900/90 border border-emerald-500/60 text-emerald-200">
                {villager.professionLabel}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Waktu: {getDailyPhaseLabel(villager.dailyPhase)} • Pilih penawaran untuk berdagang
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className="flex items-center gap-1.5 px-2.5 py-1 bg-[#141418] border border-emerald-600/60"
              title="Zamrud di inventori"
            >
              {icons[ItemType.EMERALD] && (
                <img
                  src={icons[ItemType.EMERALD]}
                  alt="Zamrud"
                  className="w-5 h-5 pixelated"
                />
              )}
              <span className="font-mono text-sm font-bold text-emerald-300">{emeraldCount}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center bg-[#32323b] hover:bg-[#41414c] border border-[#62626d] text-slate-200 cursor-pointer"
              aria-label="Tutup perdagangan"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`px-4 py-1.5 text-xs font-medium border-b ${
              feedback.ok
                ? 'bg-emerald-950/90 border-emerald-600/50 text-emerald-200'
                : 'bg-red-950/90 border-red-600/50 text-red-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Trades List */}
        <div className="p-3 sm:p-4 overflow-y-auto space-y-2.5">
          {villager.trades.map((trade) => {
            const costDef = getItemDef(trade.costId);
            const resultDef = getItemDef(trade.resultId);
            const ownedCost = countItemInInventory(inventory, trade.costId);
            const canAfford = ownedCost >= trade.costCount && trade.stock > 0;

            return (
              <div
                key={trade.id}
                className={`flex items-center justify-between gap-2 p-2.5 border ${
                  canAfford
                    ? 'bg-[#1f1f26] border-[#52525e]'
                    : 'bg-[#19191f] border-[#393944] opacity-75'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {/* Cost */}
                  <div className="flex items-center gap-1.5 min-w-0">
                    <div className="w-10 h-10 bg-[#121216] border border-[#4a4a55] flex items-center justify-center relative shrink-0">
                      {icons[trade.costId] && (
                        <img
                          src={icons[trade.costId]}
                          alt={costDef.name}
                          className="w-7 h-7 pixelated"
                        />
                      )}
                      <span className="absolute bottom-0 right-0.5 text-[10px] font-bold font-mono text-white drop-shadow">
                        {trade.costCount}
                      </span>
                    </div>
                    <div className="min-w-0 hidden sm:block">
                      <div className="text-xs font-medium text-slate-200 truncate">
                        {costDef.name}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Punya: {ownedCost}
                      </div>
                    </div>
                  </div>

                  <ArrowRight className="w-4 h-4 text-amber-300 shrink-0" />

                  {/* Result */}
                  <div className="flex items-center gap-1.5 min-w-0">
                    <div className="w-10 h-10 bg-[#121216] border border-emerald-700/60 flex items-center justify-center relative shrink-0">
                      {icons[trade.resultId] && (
                        <img
                          src={icons[trade.resultId]}
                          alt={resultDef.name}
                          className="w-7 h-7 pixelated"
                        />
                      )}
                      <span className="absolute bottom-0 right-0.5 text-[10px] font-bold font-mono text-emerald-200 drop-shadow">
                        {trade.resultCount}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-emerald-200 truncate">
                        {resultDef.name}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Stok: {trade.stock}/{trade.maxStock}
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!canAfford}
                  onClick={() => handleTrade(trade.id)}
                  className={`min-h-[44px] px-3.5 text-xs font-bold border shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed ${
                    canAfford
                      ? 'bg-emerald-700 hover:bg-emerald-600 active:bg-emerald-800 border-emerald-400 text-white'
                      : 'bg-[#2a2a33] border-[#42424d] text-slate-500'
                  }`}
                >
                  {trade.stock <= 0 ? 'Habis' : 'Tukar'}
                </button>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-[#1d1d23] border-t border-[#4a4a55] flex items-center justify-between text-[11px] text-slate-400">
          <span>Stok terisi ulang setiap pagi hari</span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] px-3 bg-[#32323b] hover:bg-[#41414c] border border-[#62626d] text-slate-100 font-semibold cursor-pointer"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
}
