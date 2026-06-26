// ============================================================
// SoundManager.js — Procedural Audio Engine (Web Audio API)
// ============================================================

class SoundManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.muted = false; // Start unmuted by default

    // Scheduler states
    this.schedulerTimer = null;
    this.nextStepTime = 0.0;
    this.currentStep = 0;
    this.currentChordIndex = 0;
    this.stepDuration = 0.26; // 8th note duration in seconds (approx. 115 BPM - light, cheerful, upbeat tempo)
    this.lookAhead = 0.15;    // How far ahead to schedule (seconds)
    this.scheduleInterval = 50; // How often to run scheduler loop (ms)

    // A-section (Verse): Cmaj7 - Am7 - Dm7 - G7
    // B-section (Chorus): Fmaj7 - G7 - Em7 - Am7
    this.chords = [
      // Verse (Section A)
      { bass: 36, chord: [60, 64, 67, 71] }, // Cmaj7
      { bass: 33, chord: [57, 60, 64, 67] }, // Am7
      { bass: 26, chord: [50, 53, 57, 60] }, // Dm7
      { bass: 31, chord: [55, 59, 62, 65] }, // G7

      // Chorus (Section B)
      { bass: 29, chord: [53, 57, 60, 64] }, // Fmaj7
      { bass: 31, chord: [55, 59, 62, 65] }, // G7
      { bass: 28, chord: [52, 55, 59, 62] }, // Em7
      { bass: 33, chord: [57, 60, 64, 67] }  // Am7
    ];

    // 64-step cheerful melody (null means rest)
    this.melodyPattern = [
      // Measure 0: Cmaj7
      76, null, 79, null, 81, null, 79, null, // E5, G5, A5, G5
      // Measure 1: Am7
      84, null, 81, null, 79, null, 76, null, // C6, A5, G5, E5
      // Measure 2: Dm7
      74, null, 77, null, 79, null, 81, null, // D5, F5, G5, A5
      // Measure 3: G7
      83, null, 79, null, 77, null, 74, null, // B5, G5, F5, D5

      // Measure 4: Fmaj7 (Uplifting Chorus!)
      81, 83,   84, null, 84, null, 86, null, // A5, B5, C6, C6, D6
      // Measure 5: G7
      83, null, 79, null, 79, null, 81, null, // B5, G5, G5, A5
      // Measure 6: Em7
      79, 81,   83, null, 83, null, 84, null, // G5, A5, B5, B5, C6
      // Measure 7: Am7
      81, null, 88, null, 86, null, 84, null  // A5, E6, D6, C6
    ];
  }

  // Lazy initialize AudioContext on user gesture
  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return;
    }

    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioContextClass();
      
      // Create master gain node
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.muted ? 0 : 0.15, this.ctx.currentTime); // Low BGM volume by default
      this.masterGain.connect(this.ctx.destination);

      // Start BGM loop
      this.nextStepTime = this.ctx.currentTime + 0.1;
      this.startScheduler();
    } catch (e) {
      console.warn("Web Audio API is not supported in this browser", e);
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.ctx) {
      // Resume context if suspended (browser safety)
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      
      // Smoothly fade in/out to prevent audio pops
      const targetGain = muted ? 0 : 0.15;
      this.masterGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.1);
    }
  }

  isMuted() {
    return this.muted;
  }

  // --- Scheduler Loop ---
  startScheduler() {
    if (this.schedulerTimer) return;
    
    const runScheduler = () => {
      if (!this.ctx || this.ctx.state === 'suspended') {
        this.schedulerTimer = setTimeout(runScheduler, this.scheduleInterval);
        return;
      }

      // CRITICAL FIX: If nextStepTime has fallen far behind (e.g. AudioContext was
      // suspended for a long time), reset it to now to prevent the while-loop from
      // running thousands of iterations in one frame and crashing the audio thread.
      if (this.nextStepTime < this.ctx.currentTime - 0.1) {
        this.nextStepTime = this.ctx.currentTime + 0.05;
      }

      while (this.nextStepTime < this.ctx.currentTime + this.lookAhead) {
        this.scheduleStep(this.currentStep, this.nextStepTime);
        this.advanceStep();
      }
      this.schedulerTimer = setTimeout(runScheduler, this.scheduleInterval);
    };

    runScheduler();
  }

  advanceStep() {
    this.currentStep = (this.currentStep + 1) % 8;
    if (this.currentStep === 0) {
      this.currentChordIndex = (this.currentChordIndex + 1) % this.chords.length;
    }
    this.nextStepTime += this.stepDuration;
  }

  // Convert MIDI note to frequency
  midiToFreq(note) {
    return 440 * Math.pow(2, (note - 69) / 12);
  }

  // --- Synthesize BGM Notes ---
  scheduleStep(step, time) {
    if (this.muted) return;

    const chordInfo = this.chords[this.currentChordIndex];

    // 1. Play Bass note in a bouncy, syncopated pattern
    // Play root on step 0 and step 4, and fifth on step 6
    if (step === 0 || step === 4) {
      this.playBassSynth(this.midiToFreq(chordInfo.bass), time, this.stepDuration * 1.5);
    } else if (step === 6) {
      // Play fifth (+7 semitones) for bounce
      this.playBassSynth(this.midiToFreq(chordInfo.bass + 7), time, this.stepDuration * 0.8);
    }

    // 2. Play a gentle pad chord on step 0 (sustained for a warm ambient wash)
    if (step === 0) {
      chordInfo.chord.forEach((note) => {
        this.playPadSynth(this.midiToFreq(note), time, this.stepDuration * 6.5);
      });
    }

    // 3. Play the composed cheerful melody notes
    const globalStep = this.currentChordIndex * 8 + step;
    const melodyNote = this.melodyPattern[globalStep];
    if (melodyNote !== null) {
      this.playMelodySynth(this.midiToFreq(melodyNote), time, this.stepDuration * 0.85);
    }

    // 4. Play light rhythm percussion
    // Quiet, crisp hi-hat on even steps (0, 2, 4, 6) for a steady groove
    if (step % 2 === 0) {
      this.playHiHat(time);
    }
    
    // Woodblock on step 4 (backbeat) and step 7 (upbeat) to act as a cute percussion snare
    if (step === 4) {
      this.playWoodblock(time, 1200);
    } else if (step === 7) {
      this.playWoodblock(time, 1500);
    }
  }

  // Hi-hat: Very quiet, ultra-short white noise burst
  playHiHat(time) {
    const bufferSize = this.ctx.sampleRate * 0.015; // 15ms burst
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(8000, time);
    filter.Q.setValueAtTime(3.0, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.018, time); // Very quiet, subtle tick
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.015);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    source.start(time);
    source.stop(time + 0.02);
  }

  // Woodblock: Soft, pleasant sine-wave frequency sweep
  playWoodblock(time, frequency = 1000) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(frequency, time);
    osc.frequency.exponentialRampToValueAtTime(frequency * 0.75, time + 0.04);

    gain.gain.setValueAtTime(0.05, time); // Subtle, woody pop
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(time);
    osc.stop(time + 0.05);
  }

  // Bass Synthesizer: Warm Triangle wave with lowpass filter decay
  playBassSynth(frequency, time, duration) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(frequency, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(120, time);
    filter.frequency.exponentialRampToValueAtTime(80, time + duration);

    gain.gain.setValueAtTime(0.0, time);
    gain.gain.linearRampToValueAtTime(0.25, time + 0.05); // attack (slightly reduced to balance with drums)
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration); // decay

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(time);
    osc.stop(time + duration);
  }

  // Pad Synthesizer: Soft Sine waves for harmony
  playPadSynth(frequency, time, duration) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(frequency, time);

    gain.gain.setValueAtTime(0.0, time);
    gain.gain.linearRampToValueAtTime(0.08, time + 0.3); // Slow attack
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration); // Slow decay

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(time);
    osc.stop(time + duration);
  }

  // Melody Synthesizer: Bouncy Triangle wave with lowpass pluck
  playMelodySynth(frequency, time, duration) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(frequency, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1200, time);
    filter.frequency.exponentialRampToValueAtTime(300, time + duration);

    gain.gain.setValueAtTime(0.0, time);
    gain.gain.linearRampToValueAtTime(0.12, time + 0.01); // Instant attack
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration); // Bouncy decay

    // Little delay/echo effect simulation
    const delayGain = this.ctx.createGain();
    delayGain.gain.setValueAtTime(0.04, time);
    delayGain.gain.exponentialRampToValueAtTime(0.001, time + duration + 0.3);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    // Wire delay echo
    const delay = this.ctx.createDelay();
    delay.delayTime.setValueAtTime(0.18, time);
    gain.connect(delay);
    delay.connect(delayGain);
    delayGain.connect(this.masterGain);

    osc.start(time);
    osc.stop(time + duration + 0.5);
  }

  // --- Play One-Shot Sound Effects ---

  // Cute bubble popup sound for UI clicks
  playClick() {
    this.init();
    if (this.muted || !this.ctx || this.ctx.state === 'suspended') return;

    const time = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(800, time + 0.08); // Bouncy slide up

    gain.gain.setValueAtTime(0.12, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.08);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(time);
    osc.stop(time + 0.1);
  }

  // Footstep: Quiet low-passed noise burst
  playFootstep() {
    this.init();
    if (this.muted || !this.ctx || this.ctx.state === 'suspended') return;

    const time = this.ctx.currentTime;
    
    // Create buffer with random white noise
    const bufferSize = this.ctx.sampleRate * 0.04; // Very short burst (40ms)
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    // Filter to make it a soft wooden/grass tap
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(220, time);
    filter.Q.setValueAtTime(2.0, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.24, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    noise.start(time);
    noise.stop(time + 0.05);
  }

  // Scene transition chime: Bright, rapid cascading chord arpeggio
  playSceneTransition() {
    this.init();
    if (this.muted || !this.ctx || this.ctx.state === 'suspended') return;

    const time = this.ctx.currentTime;
    // C-major arpeggio notes: C5, E5, G5, C6
    const notes = [72, 76, 79, 84];

    notes.forEach((note, index) => {
      const noteTime = time + index * 0.06; // Cascade cascade
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(this.midiToFreq(note), noteTime);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2000, noteTime);

      gain.gain.setValueAtTime(0.0, noteTime);
      gain.gain.linearRampToValueAtTime(0.08, noteTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.4);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      osc.start(noteTime);
      osc.stop(noteTime + 0.5);
    });
  }

  // Cute upward pitch sweep for jumping (Runner game)
  playJump() {
    this.init();
    if (this.muted || !this.ctx || this.ctx.state === 'suspended') return;

    const time = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle'; // triangle has a nice retro game feel
    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(600, time + 0.15);

    gain.gain.setValueAtTime(0.08, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.15);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(time);
    osc.stop(time + 0.16);
  }

  // Crisp drum/woodblock pop for rhythm game hit
  playHit() {
    this.init();
    if (this.muted || !this.ctx || this.ctx.state === 'suspended') return;

    const time = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(400, time);
    osc.frequency.exponentialRampToValueAtTime(100, time + 0.05);

    gain.gain.setValueAtTime(0.12, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.06);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(time);
    osc.stop(time + 0.07);
  }

  // Metallic coin toss pitch sweep (Wishing well game)
  playToss() {
    this.init();
    if (this.muted || !this.ctx || this.ctx.state === 'suspended') return;

    const time = this.ctx.currentTime;
    // Two oscillators for a slightly detuned metallic ring
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(800, time);
    osc1.frequency.exponentialRampToValueAtTime(1600, time + 0.15);

    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(820, time);
    osc2.frequency.exponentialRampToValueAtTime(1640, time + 0.15);

    gain.gain.setValueAtTime(0.06, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.2);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + 0.21);
    osc2.stop(time + 0.21);
  }

  // Celebratory positive arpeggio (Game victory)
  playGameSuccess() {
    this.init();
    if (this.muted || !this.ctx || this.ctx.state === 'suspended') return;

    const time = this.ctx.currentTime;
    const notes = [60, 64, 67, 72, 76, 84]; // C4, E4, G4, C5, E5, C6 (bright up chord)

    notes.forEach((note, index) => {
      const noteTime = time + index * 0.05;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(this.midiToFreq(note), noteTime);

      gain.gain.setValueAtTime(0.0, noteTime);
      gain.gain.linearRampToValueAtTime(0.1, noteTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.3);

      osc.connect(gain);
      gain.connect(this.masterGain);

      osc.start(noteTime);
      osc.stop(noteTime + 0.4);
    });
  }

  // Descending sad sliding note (Game fail/loss)
  playGameFailure() {
    this.init();
    if (this.muted || !this.ctx || this.ctx.state === 'suspended') return;

    const time = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth'; // slightly buzzy for disappointment
    osc.frequency.setValueAtTime(220, time);
    osc.frequency.linearRampToValueAtTime(110, time + 0.4);

    // Lowpass filter to soften the sawtooth buzz
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(400, time);

    gain.gain.setValueAtTime(0.08, time);
    gain.gain.linearRampToValueAtTime(0.001, time + 0.45);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(time);
    osc.stop(time + 0.5);
  }

  dispose() {
    if (this.schedulerTimer) {
      clearTimeout(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }
}

// Export singleton instance (HMR-safe for Vite/Webpack development)
if (!window.__soundManager__) {
  window.__soundManager__ = new SoundManager();
}
export const soundManager = window.__soundManager__;
export default soundManager;
