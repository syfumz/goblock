import { useEffect } from 'react';
import { X, Volume2, VolumeX, Maximize2, Minimize2 } from 'lucide-react';
import { getPresetSettings } from '../game/graphicsConfig';
import { GameSettings, GraphicsQuality, ParticleQuality, ShadowQuality, WaterQuality } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  isTouch: boolean;
  isSoftwareGl: boolean;
  isFullscreen?: boolean;
  fullscreenSupported?: boolean;
  fullscreenNote?: string | null;
  onToggleFullscreen?: () => void;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

const QUALITY_OPTIONS: { value: GraphicsQuality; label: string }[] = [
  { value: 'low', label: 'Rendah' },
  { value: 'medium', label: 'Sedang' },
  { value: 'high', label: 'Tinggi' },
  { value: 'ultra', label: 'Ultra' },
];

const SHADOW_OPTIONS: { value: ShadowQuality; label: string }[] = [
  { value: 'off', label: 'Mati' },
  { value: 'low', label: 'Rendah' },
  { value: 'medium', label: 'Sedang' },
  { value: 'high', label: 'Tinggi' },
];

const PARTICLE_OPTIONS: { value: ParticleQuality; label: string }[] = [
  { value: 'low', label: 'Hemat' },
  { value: 'medium', label: 'Sedang' },
  { value: 'high', label: 'Penuh' },
];

const WATER_OPTIONS: { value: WaterQuality; label: string }[] = [
  { value: 'simple', label: 'Sederhana' },
  { value: 'animated', label: 'Gelombang' },
];

export function SettingsModal({
  settings,
  isTouch,
  isSoftwareGl,
  isFullscreen = false,
  fullscreenSupported = true,
  fullscreenNote = null,
  onToggleFullscreen,
  onChange,
  onClose,
}: SettingsModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const shadowLabel = SHADOW_OPTIONS.find((o) => o.value === settings.shadowQuality)?.label ?? settings.shadowQuality;
  const particleLabel = PARTICLE_OPTIONS.find((o) => o.value === settings.particleQuality)?.label ?? settings.particleQuality;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4"
      style={{ backgroundColor: 'rgba(8, 12, 20, 0.78)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Pengaturan"
    >
      <div className="voxel-panel w-full max-w-[460px] max-h-[90vh] overflow-y-auto p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="font-display font-bold text-xl text-white">Pengaturan</h2>
            <p className="text-[11px] text-slate-300 leading-snug">
              {isTouch
                ? 'Rekomendasi HP: Sedang atau Rendah agar lancar'
                : 'Rekomendasi PC: Tinggi atau Ultra untuk bayangan penuh'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Pengaturan"
            className="w-9 h-9 flex items-center justify-center voxel-slot text-slate-200 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Graphics Preset */}
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold text-amber-300">Kualitas Grafis</span>
          <div className="grid grid-cols-4 gap-1.5">
            {QUALITY_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChange(getPresetSettings(opt.value, isTouch, isSoftwareGl, settings))}
                className={`py-2 px-1.5 text-xs font-semibold cursor-pointer ${
                  settings.graphicsQuality === opt.value
                    ? 'bg-emerald-600 text-white border-2 border-emerald-300'
                    : 'voxel-slot text-slate-200 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-1 px-2 py-1.5 bg-slate-950/60 border border-white/10 text-[10px] font-mono text-slate-300 text-center">
            <div>
              <div className="text-slate-500">Chunk</div>
              <div className="text-emerald-300 font-bold">{settings.renderDistance}</div>
            </div>
            <div>
              <div className="text-slate-500">Bayangan</div>
              <div className="text-amber-300 font-bold">{shadowLabel}</div>
            </div>
            <div>
              <div className="text-slate-500">Air</div>
              <div className="text-sky-300 font-bold">{settings.waterQuality === 'animated' ? 'Ombak' : 'Datar'}</div>
            </div>
            <div>
              <div className="text-slate-500">Partikel</div>
              <div className="text-emerald-200 font-bold">{particleLabel}</div>
            </div>
          </div>
        </div>

        {/* Render Distance, Brightness, FOV */}
        <div className="flex flex-col gap-2.5 pt-2 border-t border-white/10">
          <label className="flex flex-col gap-1">
            <div className="flex justify-between text-xs text-slate-200">
              <span>Jarak Pandang (Chunk)</span>
              <span className="font-mono tabular-nums">{settings.renderDistance}</span>
            </div>
            <input
              type="range"
              min={2}
              max={5}
              step={1}
              value={settings.renderDistance}
              onChange={(e) => onChange({ ...settings, renderDistance: Number(e.target.value) })}
              className="accent-emerald-500 cursor-pointer"
            />
          </label>

          <label className="flex flex-col gap-1">
            <div className="flex justify-between text-xs text-slate-200">
              <span>Kecerahan</span>
              <span className="font-mono tabular-nums">{Math.round(settings.brightness * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.75}
              max={1.4}
              step={0.05}
              value={settings.brightness}
              onChange={(e) => onChange({ ...settings, brightness: Number(e.target.value) })}
              className="accent-emerald-500 cursor-pointer"
            />
          </label>

          <label className="flex flex-col gap-1">
            <div className="flex justify-between text-xs text-slate-200">
              <span>Sudut Pandang (FOV)</span>
              <span className="font-mono tabular-nums">{settings.fov}°</span>
            </div>
            <input
              type="range"
              min={60}
              max={100}
              step={2}
              value={settings.fov}
              onChange={(e) => onChange({ ...settings, fov: Number(e.target.value) })}
              className="accent-emerald-500 cursor-pointer"
            />
          </label>
        </div>

        {/* Visual Effects */}
        <div className="flex flex-col gap-2.5 pt-2 border-t border-white/10">
          <div className="flex flex-col gap-1">
            <span className="text-xs text-slate-200">Kualitas Bayangan</span>
            <div className="grid grid-cols-4 gap-1.5">
              {SHADOW_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChange({ ...settings, shadowQuality: opt.value })}
                  className={`py-1.5 text-[11px] font-semibold cursor-pointer ${
                    settings.shadowQuality === opt.value
                      ? 'bg-emerald-600 text-white border-2 border-emerald-300'
                      : 'voxel-slot text-slate-200 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-xs text-slate-200">Kualitas Air</span>
              <div className="grid grid-cols-2 gap-1">
                {WATER_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onChange({ ...settings, waterQuality: opt.value })}
                    className={`py-1.5 text-[11px] font-semibold cursor-pointer ${
                      settings.waterQuality === opt.value
                        ? 'bg-sky-600 text-white border-2 border-sky-300'
                        : 'voxel-slot text-slate-200 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-xs text-slate-200">Partikel</span>
              <div className="grid grid-cols-3 gap-1">
                {PARTICLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onChange({ ...settings, particleQuality: opt.value })}
                    className={`py-1.5 text-[10px] font-semibold cursor-pointer ${
                      settings.particleQuality === opt.value
                        ? 'bg-emerald-600 text-white border-2 border-emerald-300'
                        : 'voxel-slot text-slate-200 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
              <span>Ambient Occlusion</span>
              <input
                type="checkbox"
                checked={settings.ambientOcclusion}
                onChange={(e) => onChange({ ...settings, ambientOcclusion: e.target.checked })}
                className="w-4 h-4 accent-emerald-500 cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
              <span>Tampilkan Awan</span>
              <input
                type="checkbox"
                checked={settings.clouds}
                onChange={(e) => onChange({ ...settings, clouds: e.target.checked })}
                className="w-4 h-4 accent-emerald-500 cursor-pointer"
              />
            </label>
          </div>
        </div>

        {/* Audio & Camera */}
        <div className="flex flex-col gap-2.5 pt-2 border-t border-white/10">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-300">Suara & Kontrol</span>
            <button
              type="button"
              onClick={() => onChange({ ...settings, soundEnabled: !settings.soundEnabled })}
              className="flex items-center gap-1.5 px-3 py-1 text-xs font-semibold voxel-slot text-slate-100 cursor-pointer"
            >
              {settings.soundEnabled ? (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Aktif</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-3.5 h-3.5 text-red-400" />
                  <span>Mati</span>
                </>
              )}
            </button>
          </div>

          <label className="flex flex-col gap-1">
            <div className="flex justify-between text-xs text-slate-200">
              <span>Volume</span>
              <span className="font-mono tabular-nums">{Math.round(settings.masterVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.masterVolume}
              onChange={(e) => onChange({ ...settings, masterVolume: Number(e.target.value) })}
              className="accent-emerald-500 cursor-pointer"
            />
          </label>

          <label className="flex flex-col gap-1">
            <div className="flex justify-between text-xs text-slate-200">
              <span>Sensitivitas Kamera</span>
              <span className="font-mono tabular-nums">{settings.lookSensitivity.toFixed(2)}×</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={2.0}
              step={0.05}
              value={settings.lookSensitivity}
              onChange={(e) => onChange({ ...settings, lookSensitivity: Number(e.target.value) })}
              className="accent-emerald-500 cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer pt-1">
            <span>Ledakan Mob Merusak Blok</span>
            <input
              type="checkbox"
              checked={settings.mobGriefing ?? true}
              onChange={(e) => onChange({ ...settings, mobGriefing: e.target.checked })}
              className="w-4 h-4 accent-emerald-500 cursor-pointer"
            />
          </label>

          {onToggleFullscreen && (
            <div className="flex flex-col gap-1.5 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-amber-300">Tampilan Layar</span>
                <button
                  type="button"
                  onClick={onToggleFullscreen}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold voxel-slot text-slate-100 hover:text-white cursor-pointer"
                >
                  {isFullscreen ? (
                    <>
                      <Minimize2 className="w-3.5 h-3.5 text-amber-300" />
                      <span>Keluar Layar Penuh</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Layar Penuh</span>
                    </>
                  )}
                </button>
              </div>
              {(!fullscreenSupported || fullscreenNote) && (
                <p className="text-[11px] text-amber-200/90 leading-snug">
                  {fullscreenNote || 'Browser ini belum mendukung mode layar penuh otomatis.'}
                </p>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="voxel-btn w-full py-2.5 bg-emerald-600 text-white font-display font-bold text-sm cursor-pointer"
        >
          Selesai
        </button>
      </div>
    </div>
  );
}
