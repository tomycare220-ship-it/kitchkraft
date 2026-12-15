class KitchenAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  public playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.14,
    slideTo?: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public pickup(): void {
    this.playTone(440, 0.1, 'triangle', 0.12, 660);
  }

  public serve(combo = 1): void {
    const base = 520 + Math.min(combo, 8) * 55;
    this.playTone(base, 0.12, 'triangle', 0.15);
    setTimeout(() => this.playTone(base * 1.25, 0.16, 'sine', 0.14), 60);
  }

  public dash(): void {
    this.playTone(280, 0.12, 'sawtooth', 0.08, 120);
  }

  public extinguish(): void {
    this.playTone(720, 0.14, 'sine', 0.12, 1040);
  }

  public telegraph(): void {
    this.playTone(310, 0.07, 'square', 0.045, 360);
  }

  public hit(): void {
    this.playTone(145, 0.22, 'sawtooth', 0.18, 52);
  }

  public waveClear(): void {
    [523, 659, 784].forEach((f, idx) => {
      setTimeout(() => this.playTone(f, 0.16, 'triangle', 0.13), idx * 80);
    });
  }

  public victory(): void {
    [523, 659, 784, 1046].forEach((f, idx) => {
      setTimeout(() => this.playTone(f, 0.24, 'triangle', 0.15), idx * 95);
    });
  }
}

export const kitchenAudio = new KitchenAudioEngine();
