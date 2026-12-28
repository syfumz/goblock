import { BlockSoundGroup } from './types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private rainGain: GainNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  public enabled = true;
  public volume = 0.7;

  public unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
        this.createNoiseBuffer();
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer() {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 1.5;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  public setSettings(enabled: boolean, volume: number) {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.rainGain && this.ctx) {
      this.rainGain.gain.setTargetAtTime(enabled ? this.rainTarget * this.volume : 0, this.ctx.currentTime, 0.15);
    }
  }

  private rainTarget = 0;

  public setRaining(active: boolean) {
    this.rainTarget = active ? 0.08 : 0;
    if (!this.ctx || !this.noiseBuffer) return;
    if (active && !this.rainSource) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1200;
      filter.Q.value = 0.5;

      const gain = this.ctx.createGain();
      gain.gain.value = 0;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();
      this.rainSource = src;
      this.rainGain = gain;
    }
    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(
        this.enabled ? this.rainTarget * this.volume : 0,
        this.ctx.currentTime,
        0.4,
      );
    }
  }

  private playTone(freq: number, endFreq: number, dur: number, type: OscillatorType, gainAmt: number) {
    if (!this.enabled || !this.ctx || this.volume <= 0) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + dur);
    gain.gain.setValueAtTime(gainAmt * this.volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur);
  }

  private playNoiseBurst(filterFreq: number, dur: number, gainAmt: number, q = 1.0) {
    if (!this.enabled || !this.ctx || !this.noiseBuffer || this.volume <= 0) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = q;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainAmt * this.volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(t, Math.random() * 0.5, dur);
  }

  public playBlockBreak(group: BlockSoundGroup) {
    const jitter = 0.92 + Math.random() * 0.16;
    switch (group) {
      case 'stone':
        this.playNoiseBurst(900 * jitter, 0.11, 0.2, 1.4);
        this.playTone(190 * jitter, 80, 0.09, 'square', 0.06);
        break;
      case 'wood':
        this.playNoiseBurst(620 * jitter, 0.1, 0.18, 1.2);
        this.playTone(230 * jitter, 110, 0.08, 'triangle', 0.12);
        break;
      case 'glass':
        this.playNoiseBurst(3400 * jitter, 0.14, 0.16, 2.2);
        this.playTone(1450 * jitter, 760, 0.1, 'sine', 0.08);
        break;
      case 'sand':
      case 'leaves':
        this.playNoiseBurst(1600 * jitter, 0.09, 0.12, 0.8);
        break;
      default:
        this.playNoiseBurst(520 * jitter, 0.1, 0.16, 1.0);
        this.playTone(140 * jitter, 70, 0.08, 'triangle', 0.1);
    }
  }

  public playBlockPlace(group: BlockSoundGroup) {
    const jitter = 0.92 + Math.random() * 0.16;
    if (group === 'stone') {
      this.playTone(260 * jitter, 130, 0.06, 'square', 0.06);
    } else if (group === 'glass') {
      this.playTone(900 * jitter, 520, 0.06, 'sine', 0.08);
    } else {
      this.playTone(190 * jitter, 95, 0.07, 'triangle', 0.12);
    }
    this.playNoiseBurst(700 * jitter, 0.05, 0.08, 1.2);
  }

  public playStep(inWater: boolean) {
    const jitter = 0.88 + Math.random() * 0.24;
    if (inWater) {
      this.playNoiseBurst(950 * jitter, 0.09, 0.09, 0.7);
    } else {
      this.playNoiseBurst(440 * jitter, 0.05, 0.045, 1.1);
    }
  }

  public playJump() {
    this.playTone(165, 310, 0.09, 'sine', 0.07);
  }

  public playLand(hard: boolean) {
    this.playNoiseBurst(hard ? 260 : 380, hard ? 0.14 : 0.07, hard ? 0.2 : 0.09, 0.8);
  }

  public playHurt() {
    this.playTone(210, 75, 0.18, 'sawtooth', 0.14);
    this.playNoiseBurst(400, 0.12, 0.12, 0.9);
  }

  public playEnemyHit() {
    this.playTone(300, 140, 0.08, 'square', 0.09);
    this.playNoiseBurst(1100, 0.07, 0.11, 1.3);
  }

  public playEnemyKo() {
    this.playTone(220, 60, 0.22, 'sawtooth', 0.12);
  }

  public playPickup() {
    const jitter = 0.95 + Math.random() * 0.15;
    this.playTone(540 * jitter, 880 * jitter, 0.08, 'sine', 0.06);
  }

  public playClick() {
    this.playTone(620, 420, 0.04, 'triangle', 0.05);
  }

  public playAnimalSound(kind: string) {
    const j = 0.92 + Math.random() * 0.16;
    switch (kind) {
      case 'cow':
        this.playTone(135 * j, 95 * j, 0.42, 'sawtooth', 0.06);
        break;
      case 'pig':
        this.playTone(290 * j, 190 * j, 0.14, 'triangle', 0.08);
        break;
      case 'sheep':
        this.playTone(260 * j, 210 * j, 0.28, 'sawtooth', 0.05);
        break;
      case 'chicken':
        this.playTone(680 * j, 920 * j, 0.07, 'square', 0.04);
        break;
      case 'horse':
        this.playTone(460 * j, 310 * j, 0.28, 'triangle', 0.07);
        break;
      case 'wolf':
        this.playTone(320 * j, 160 * j, 0.16, 'sawtooth', 0.07);
        break;
      case 'cat':
        this.playTone(580 * j, 420 * j, 0.2, 'sine', 0.06);
        break;
      case 'rabbit':
        this.playTone(760 * j, 980 * j, 0.06, 'sine', 0.04);
        break;
    }
  }

  public playHostileSound(kind: string) {
    const j = 0.9 + Math.random() * 0.2;
    switch (kind) {
      case 'zombie':
        this.playTone(125 * j, 75 * j, 0.34, 'sawtooth', 0.07);
        break;
      case 'skeleton':
        this.playNoiseBurst(1800 * j, 0.08, 0.09, 2.0);
        break;
      case 'creeper':
        this.playNoiseBurst(2600 * j, 0.48, 0.14, 1.5);
        break;
      case 'spider':
        this.playNoiseBurst(3200 * j, 0.14, 0.08, 2.4);
        break;
      case 'enderman':
        this.playTone(190 * j, 520 * j, 0.26, 'sine', 0.09);
        break;
    }
  }

  public playExplosion() {
    this.playNoiseBurst(280, 0.55, 0.36, 0.6);
    this.playTone(120, 42, 0.45, 'sawtooth', 0.22);
  }

  public playShear() {
    this.playNoiseBurst(2900, 0.09, 0.14, 2.8);
    this.playTone(720, 480, 0.05, 'triangle', 0.05);
  }

  public playMilk() {
    this.playNoiseBurst(920, 0.18, 0.1, 1.4);
    this.playTone(340, 260, 0.12, 'sine', 0.07);
  }

  public dispose() {
    try {
      if (this.rainSource) {
        this.rainSource.stop();
        this.rainSource.disconnect();
        this.rainSource = null;
      }
      if (this.rainGain) {
        this.rainGain.disconnect();
        this.rainGain = null;
      }
      this.noiseBuffer = null;
      this.ctx?.close().catch(() => {});
      this.ctx = null;
    } catch {
      // Ignore cleanup errors
    }
  }
}
