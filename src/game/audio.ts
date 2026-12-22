import type { EnemyState, SettingsData } from './types';

export type MusicMood = 'calm' | 'tense' | 'chase' | 'boss';

export class HouseholdAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private settings: SettingsData;
  private mood: MusicMood = 'calm';
  private stepIndex = 0;
  private stepTimer: number | null = null;
  private musicRunning = false;

  constructor(settings: SettingsData) {
    this.settings = { ...settings };
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.createNoiseBuffer();
      this.applyVolumes();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public updateSettings(next: SettingsData): void {
    this.settings = { ...next };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const master = this.settings.muted ? 0 : this.settings.masterVolume;
    this.masterGain.gain.setTargetAtTime(master, now, 0.04);
    this.musicGain.gain.setTargetAtTime(this.settings.musicVolume * 0.42, now, 0.06);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume * 0.85, now, 0.04);
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, sampleRate * 1.5, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  public setMoodFromState(state: EnemyState, isBossLevel: boolean): void {
    let next: MusicMood = 'calm';
    if (state === 'chasing') next = isBossLevel ? 'boss' : 'chase';
    else if (state === 'suspicious' || state === 'investigating' || state === 'searching' || state === 'highly_alert') {
      next = 'tense';
    } else if (isBossLevel) {
      next = 'tense';
    }
    if (this.mood !== next) {
      this.mood = next;
      if (this.musicRunning) {
        this.restartSequencer();
      }
    }
  }

  public startMusic(): void {
    this.unlock();
    if (this.musicRunning) return;
    this.musicRunning = true;
    this.restartSequencer();
  }

  public stopMusic(): void {
    this.musicRunning = false;
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
  }

  private restartSequencer(): void {
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
    const intervalMs =
      this.mood === 'boss'
        ? 145
        : this.mood === 'chase'
          ? 165
          : this.mood === 'tense'
            ? 240
            : 340;
    this.stepTimer = window.setInterval(() => {
      if (!this.musicRunning || !this.ctx || this.ctx.state !== 'running') return;
      this.playMusicBeat();
    }, intervalMs);
  }

  private playMusicBeat(): void {
    if (!this.ctx || !this.musicGain || this.settings.muted) return;
    const t = this.ctx.currentTime;
    const step = this.stepIndex++ % 16;

    // Raga Yaman / Bhairav inspired Indian household scale (Hz)
    const calmNotes = [261.63, 293.66, 329.63, 369.99, 392.0, 440.0, 493.88, 523.25];
    const tenseNotes = [261.63, 277.18, 329.63, 349.23, 392.0, 415.3, 493.88];

    // Tanpura root drone on beat 0 & 8
    if (step === 0 || step === 8) {
      this.playTone(130.81, 'triangle', 0.14, 0.9, t, this.musicGain);
      this.playTone(196.0, 'sine', 0.08, 0.8, t, this.musicGain);
    }

    // Tabla percussion pulse (Bayan low + Dayan high)
    if (this.mood === 'calm') {
      if (step % 4 === 0) this.playTabla(115, 0.16, t);
      if (step % 4 === 2) this.playTabla(340, 0.09, t);
      if (step % 2 === 0 && (step === 0 || step === 4 || step === 6 || step === 10 || step === 12)) {
        const note = calmNotes[(step + Math.floor(this.stepIndex / 16)) % calmNotes.length];
        this.playSitarPluck(note, 0.12, 0.42, t);
      }
    } else if (this.mood === 'tense') {
      if (step % 2 === 0) this.playTabla(step % 4 === 0 ? 128 : 370, 0.14, t);
      if (step % 4 === 0 || step % 4 === 3) {
        const note = tenseNotes[(step * 3) % tenseNotes.length];
        this.playSitarPluck(note, 0.14, 0.25, t);
      }
    } else {
      // Frantic chase / Boss dhol-tabla groove!
      const isBoss = this.mood === 'boss';
      if (step % 4 === 0) {
        this.playTone(89, "sine", 0.28, 0.13, t, this.musicGain);
        this.playTone(68, "sine", 0.22, 0.16, t + 0.145, this.musicGain);
      }
      if (step % 2 === 0) this.playTabla(step % 4 === 0 ? 140 : 410, 0.22, t);
      if (step % 2 === 1) this.playTabla(310, 0.12, t);
      const scale = isBoss ? tenseNotes : calmNotes;
      const melodyIdx = [0, 2, 4, 3, 5, 4, 2, 1, 0, 4, 6, 5, 4, 3, 2, 1][step];
      const freq = scale[melodyIdx % scale.length] * (isBoss ? 1.12 : 1.0);
      this.playSitarPluck(freq, isBoss ? 0.18 : 0.15, 0.16, t);
      if (isBoss && step % 4 === 0) {
        this.playTone(98, 'sawtooth', 0.11, 0.2, t, this.musicGain);
      }
    }
  }

  private playTone(
    freq: number,
    type: OscillatorType,
    vol: number,
    dur: number,
    startTime: number,
    dest: AudioNode,
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(vol, startTime + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
    osc.connect(g);
    g.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.02);
  }

  private playSitarPluck(freq: number, vol: number, dur: number, startTime: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, startTime);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.992, startTime + dur);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq * 2.4, startTime);
    filter.Q.value = 3.2;

    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(vol, startTime + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.musicGain);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.03);
  }

  private playTabla(pitch: number, vol: number, startTime: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch * 1.35, startTime);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.65, startTime + 0.11);
    g.gain.setValueAtTime(vol, startTime);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.13);
    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(startTime);
    osc.stop(startTime + 0.15);
  }

  public playFootstep(sprinting: boolean, crouching: boolean): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.settings.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = sprinting ? 620 : crouching ? 220 : 380;
    const g = this.ctx.createGain();
    const vol = sprinting ? 0.22 : crouching ? 0.045 : 0.1;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(t, Math.random() * 0.4, 0.08);
  }

  public playPickup(): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const t = this.ctx.currentTime;
    this.playTone(523.25, 'triangle', 0.22, 0.12, t, this.sfxGain);
    this.playTone(659.25, 'triangle', 0.22, 0.14, t + 0.07, this.sfxGain);
    this.playTone(783.99, 'triangle', 0.25, 0.22, t + 0.14, this.sfxGain);
  }

  public playHideToggle(entering: boolean): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(entering ? 240 : 170, t);
    osc.frequency.linearRampToValueAtTime(entering ? 150 : 280, t + 0.16);
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  public playPressureCooker(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.settings.muted) return;
    const t = this.ctx.currentTime;
    // Iconic pressure cooker hiss + high whistle
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, t);
    bp.frequency.linearRampToValueAtTime(3400, t + 0.4);
    bp.Q.value = 5.5;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.001, t);
    ng.gain.linearRampToValueAtTime(0.32, t + 0.08);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.78);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.sfxGain);
    src.start(t, 0, 0.8);

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1650, t);
    osc.frequency.exponentialRampToValueAtTime(2550, t + 0.25);
    osc.frequency.exponentialRampToValueAtTime(1950, t + 0.65);
    og.gain.setValueAtTime(0.001, t);
    og.gain.linearRampToValueAtTime(0.24, t + 0.06);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
    osc.connect(og);
    og.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.72);
  }

  public playTvDrama(): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const t = this.ctx.currentTime;
    // Comedic Indian soap opera "Dhoom-tana-na!" sting
    const notes = [440, 466.16, 440, 392, 440];
    notes.forEach((n, i) => {
      this.playTone(n, 'sawtooth', 0.16, 0.12, t + i * 0.09, this.sfxGain!);
    });
  }

  public playUtensils(): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const t = this.ctx.currentTime;
    const freqs = [1120, 1480, 1890, 960, 1620];
    freqs.forEach((f, i) => {
      this.playTone(f, 'square', 0.14, 0.18, t + i * 0.045, this.sfxGain!);
    });
  }

  public playTempleBell(): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const t = this.ctx.currentTime;
    this.playTone(880, 'sine', 0.26, 0.9, t, this.sfxGain);
    this.playTone(1765, 'sine', 0.14, 0.6, t, this.sfxGain);
    this.playTone(2640, 'triangle', 0.08, 0.35, t, this.sfxGain);
  }

  public playSpottedSting(): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const t = this.ctx.currentTime;
    this.playTone(311, 'sawtooth', 0.25, 0.18, t, this.sfxGain);
    this.playTone(466, 'sawtooth', 0.28, 0.24, t + 0.08, this.sfxGain);
    this.playTone(622, 'sawtooth', 0.26, 0.35, t + 0.16, this.sfxGain);
  }

  public playRotiWhoosh(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.settings.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, t);
    bp.frequency.exponentialRampToValueAtTime(1400, t + 0.18);
    bp.frequency.exponentialRampToValueAtTime(420, t + 0.35);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.26, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(t, 0, 0.4);
  }

  public playChappalLaunch(): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(920, t + 0.12);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.28);
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.32);
  }

  public playChappalHit(): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const t = this.ctx.currentTime;
    // Comedic rubber slap + cartoon boing
    this.playTone(150, 'square', 0.34, 0.11, t, this.sfxGain);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, t + 0.04);
    osc.frequency.exponentialRampToValueAtTime(620, t + 0.14);
    osc.frequency.exponentialRampToValueAtTime(200, t + 0.28);
    g.gain.setValueAtTime(0.28, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t + 0.04);
    osc.stop(t + 0.32);
  }

  public playSneezeWindup(): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const t = this.ctx.currentTime;
    // Rising comedic inhale "AAAH... AAAAAH..."
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.linearRampToValueAtTime(420, t + 0.55);
    g.gain.setValueAtTime(0.02, t);
    g.gain.linearRampToValueAtTime(0.2, t + 0.5);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.68);
  }

  public playNuclearSneeze(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.settings.muted) return;
    const t = this.ctx.currentTime;
    // Massive comedic ACHOO blast!
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.45);
    og.gain.setValueAtTime(0.45, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    osc.connect(og);
    og.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.52);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1800, t);
    lp.frequency.exponentialRampToValueAtTime(240, t + 0.48);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.42, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.52);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(this.sfxGain);
    src.start(t, 0, 0.55);
  }

  public playBeltSnap(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.settings.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1400;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.38, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.sfxGain);
    src.start(t, 0, 0.14);
    this.playTone(540, 'triangle', 0.22, 0.09, t, this.sfxGain);
  }

  public playBribeSuccess(): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const t = this.ctx.currentTime;
    this.playTone(440, 'sine', 0.2, 0.1, t, this.sfxGain);
    this.playTone(554.37, 'sine', 0.22, 0.12, t + 0.08, this.sfxGain);
    this.playTone(659.25, 'sine', 0.24, 0.18, t + 0.16, this.sfxGain);
  }

  public playVictoryFanfare(): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, 'triangle', 0.26, 0.32, t + i * 0.11, this.sfxGain!);
    });
  }

  public playCaughtSting(): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const t = this.ctx.currentTime;
    // Triple dramatic zoom chord!
    [0, 0.18, 0.36].forEach((offset, i) => {
      const f = 220 - i * 32;
      this.playTone(f, 'sawtooth', 0.25, 0.18, t + offset, this.sfxGain!);
      this.playTone(f * 1.498, 'sawtooth', 0.18, 0.16, t + offset, this.sfxGain!);
    });
  }

  public dispose(): void {
    this.stopMusic();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
