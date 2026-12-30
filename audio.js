"use strict";
// APEX Racing — Web Audio Engine: silnik, opony, kolizje, odliczanie i dynamiczna muzyka wyścigowa (5 utworów)
(function () {
  const STORAGE_KEY = "apex_audio_v1";
  const DEFAULT_PREFS = {
    muted: false,
    sfxVol: 0.72,
    musicVol: 0.50,
    trackIndex: 0,
    autoNext: true,
  };

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_PREFS };
      const parsed = JSON.parse(raw);
      return {
        muted: Boolean(parsed.muted),
        sfxVol: clampNum(parsed.sfxVol, 0, 1, DEFAULT_PREFS.sfxVol),
        musicVol: clampNum(parsed.musicVol, 0, 1, DEFAULT_PREFS.musicVol),
        trackIndex: Number.isInteger(parsed.trackIndex) ? parsed.trackIndex : 0,
        autoNext: parsed.autoNext !== false,
      };
    } catch {
      return { ...DEFAULT_PREFS };
    }
  }
  function savePrefs() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs)); } catch {}
  }
  const clampNum = (v, a, b, d) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : d;
  };
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  // 5 energetycznych, dynamicznych utworów wyścigowych (każdy ma inne tempo, tonację, rytm, bas, arp i melodię)
  const SONGS = [
    {
      id: "velocity",
      name: "Apex Velocity",
      bpm: 140,
      style: "synthwave",
      // F minor: F1=41, Db1=37, Eb1=39, C1=36
      roots: [41, 41, 37, 39],
      bassPat: [0, 12, 0, 0, 12, 0, 7, 12, 0, 12, 0, 12, 0, 7, 10, 7],
      kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
      snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      hat: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0],
      hatHigh: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      chords: [
        [53, 56, 60],
        [53, 56, 60],
        [49, 53, 56],
        [51, 55, 58],
      ],
      arpOffsets: [0, 3, 7, 12, 7, 3, 12, 7],
      lead: [
        [72, 0, 75, 0, 77, 0, 75, 72, 70, 0, 68, 0, 70, 72, 0, 0],
        [77, 0, 75, 0, 72, 0, 68, 0, 70, 0, 72, 75, 77, 0, 79, 0],
        [73, 0, 77, 0, 80, 0, 77, 73, 72, 0, 70, 0, 68, 0, 70, 0],
        [75, 0, 79, 0, 82, 0, 79, 75, 77, 0, 75, 0, 72, 0, 70, 0],
      ],
      leadWave: "sawtooth",
      bassWave: "sawtooth",
    },
    {
      id: "monza",
      name: "Night Monza",
      bpm: 148,
      style: "eurobeat",
      // D minor: D=38, Bb=34, C=36, A=33
      roots: [38, 34, 36, 33],
      bassPat: [0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 7, 12, 10, 12],
      kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0],
      snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
      hat: [0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0],
      hatHigh: [1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1],
      chords: [
        [50, 53, 57],
        [46, 50, 53],
        [48, 52, 55],
        [45, 49, 52],
      ],
      arpOffsets: [0, 12, 7, 12, 3, 12, 7, 15],
      lead: [
        [74, 74, 0, 77, 79, 0, 77, 74, 81, 0, 79, 0, 77, 76, 74, 0],
        [70, 0, 74, 77, 79, 0, 77, 74, 74, 0, 72, 0, 70, 0, 72, 74],
        [72, 72, 0, 76, 79, 0, 81, 79, 76, 0, 72, 0, 74, 76, 79, 0],
        [69, 0, 73, 76, 81, 0, 79, 76, 74, 0, 73, 0, 74, 0, 76, 0],
      ],
      leadWave: "square",
      bassWave: "sawtooth",
    },
    {
      id: "silverstone",
      name: "Silverstone Surge",
      bpm: 132,
      style: "techno",
      // A minor: A=33, A=33, F=29, G=31
      roots: [33, 33, 29, 31],
      bassPat: [0, 0, 12, 0, 0, 7, 0, 10, 0, 0, 12, 0, 7, 0, 10, 12],
      kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1],
      snare: [0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0],
      hat: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1, 0, 0, 1, 0],
      hatHigh: [1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1],
      chords: [
        [45, 52, 57],
        [45, 52, 57],
        [41, 48, 53],
        [43, 50, 55],
      ],
      arpOffsets: [0, 7, 12, 10, 7, 3, 7, 12],
      lead: [
        [69, 0, 0, 72, 0, 74, 72, 0, 69, 0, 67, 0, 69, 0, 0, 0],
        [69, 0, 76, 0, 74, 0, 72, 0, 71, 0, 72, 0, 74, 0, 72, 0],
        [65, 0, 69, 0, 72, 0, 74, 0, 72, 0, 69, 0, 67, 0, 65, 0],
        [67, 0, 71, 0, 74, 0, 76, 0, 74, 0, 71, 0, 72, 0, 74, 0],
      ],
      leadWave: "sawtooth",
      bassWave: "square",
    },
    {
      id: "greenhell",
      name: "Green Hell Drift",
      bpm: 156,
      style: "dnb",
      // E minor: E=40, C=36, D=38, B=35
      roots: [40, 36, 38, 35],
      bassPat: [0, 0, 0, 7, 0, 0, 12, 0, 10, 0, 0, 7, 0, 5, 7, 0],
      kick: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0],
      snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      hat: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
      hatHigh: [1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1],
      chords: [
        [52, 55, 59],
        [48, 52, 55],
        [50, 54, 57],
        [47, 51, 54],
      ],
      arpOffsets: [0, 3, 7, 10, 12, 10, 7, 3],
      lead: [
        [76, 0, 79, 0, 83, 0, 79, 0, 76, 74, 71, 0, 74, 0, 76, 0],
        [72, 0, 76, 0, 79, 0, 83, 0, 79, 0, 76, 0, 74, 0, 72, 0],
        [74, 0, 78, 0, 81, 0, 78, 0, 74, 72, 69, 0, 72, 0, 74, 0],
        [71, 0, 75, 0, 78, 0, 83, 0, 81, 0, 78, 0, 75, 0, 74, 0],
      ],
      leadWave: "sawtooth",
      bassWave: "sawtooth",
    },
    {
      id: "pole",
      name: "Pole Position",
      bpm: 126,
      style: "electro",
      // C minor: C=36, Ab=32, Bb=34, G=31
      roots: [36, 32, 34, 31],
      bassPat: [0, 12, 0, 7, 0, 10, 7, 0, 0, 12, 0, 7, 10, 12, 10, 7],
      kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
      snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      hat: [0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0],
      hatHigh: [1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1],
      chords: [
        [48, 51, 55, 58],
        [44, 48, 51, 55],
        [46, 50, 53, 56],
        [43, 47, 50, 55],
      ],
      arpOffsets: [0, 7, 3, 12, 10, 7, 3, 15],
      lead: [
        [72, 0, 75, 0, 79, 0, 75, 72, 74, 0, 72, 0, 70, 0, 67, 0],
        [68, 0, 72, 0, 75, 0, 79, 0, 75, 0, 72, 0, 70, 0, 72, 0],
        [70, 0, 74, 0, 77, 0, 74, 70, 72, 0, 74, 0, 77, 0, 75, 0],
        [67, 0, 71, 0, 74, 0, 79, 0, 77, 0, 74, 0, 72, 0, 71, 0],
      ],
      leadWave: "triangle",
      bassWave: "sawtooth",
    },
  ];

  let prefs = loadPrefs();
  prefs.trackIndex = ((prefs.trackIndex % SONGS.length) + SONGS.length) % SONGS.length;

  let ctx = null;
  let master = null;
  let sfxBus = null;
  let musicBus = null;
  let musicFilter = null;
  let noiseBuf = null;
  let unlocked = false;

  // Engine & surface nodes
  let engSub = null;
  let engMid = null;
  let engTop = null;
  let engFilter = null;
  let engGain = null;
  let engMidGain = null;
  let engTopGain = null;
  let botOsc = null;
  let botFilter = null;
  let botGain = null;
  let screechSrc = null;
  let screechFilter = null;
  let screechGain = null;
  let rumbleSrc = null;
  let rumbleFilter = null;
  let rumbleGain = null;

  // Music scheduler state
  let schedulerId = null;
  let stepIndex = 0;
  let barIndex = 0;
  let barsOnTrack = 0;
  let nextNoteTime = 0;
  let intensity = 0.3; // 0..1
  let musicPlaying = false;
  let lastGear = "N";
  let lastCdSec = -1;
  let lastGoState = false;
  let onTrackChange = null;

  function makeDistortionCurve(amount) {
    const n = 256, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  function init() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      ctx = new AC();
    } catch {
      return;
    }

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 18;
    comp.ratio.value = 6;
    comp.attack.value = 0.004;
    comp.release.value = 0.14;

    master = ctx.createGain();
    master.gain.value = prefs.muted ? 0 : 1;
    master.connect(comp);
    comp.connect(ctx.destination);

    sfxBus = ctx.createGain();
    sfxBus.gain.value = prefs.sfxVol;
    sfxBus.connect(master);

    musicFilter = ctx.createBiquadFilter();
    musicFilter.type = "lowpass";
    musicFilter.frequency.value = 1800;
    musicFilter.Q.value = 0.8;

    musicBus = ctx.createGain();
    musicBus.gain.value = prefs.musicVol * 0.55;
    musicFilter.connect(musicBus);
    musicBus.connect(master);

    // Shared white noise buffer (2s)
    const len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    // --- Engine synthesizer (multi-layer F1/GT roar) ---
    const shaper = ctx.createWaveShaper();
    shaper.curve = makeDistortionCurve(28);
    shaper.oversample = "2x";

    engFilter = ctx.createBiquadFilter();
    engFilter.type = "lowpass";
    engFilter.frequency.value = 380;
    engFilter.Q.value = 2.6;

    engGain = ctx.createGain();
    engGain.gain.value = 0;

    engSub = ctx.createOscillator();
    engSub.type = "sawtooth";
    engSub.frequency.value = 72;
    const subG = ctx.createGain();
    subG.gain.value = 0.55;
    engSub.connect(subG);
    subG.connect(engFilter);

    engMid = ctx.createOscillator();
    engMid.type = "sawtooth";
    engMid.detune.value = 11;
    engMid.frequency.value = 144;
    engMidGain = ctx.createGain();
    engMidGain.gain.value = 0.35;
    engMid.connect(engMidGain);
    engMidGain.connect(shaper);
    shaper.connect(engFilter);

    engTop = ctx.createOscillator();
    engTop.type = "triangle";
    engTop.frequency.value = 288;
    engTopGain = ctx.createGain();
    engTopGain.gain.value = 0.14;
    engTop.connect(engTopGain);
    engTopGain.connect(engFilter);

    engFilter.connect(engGain);
    engGain.connect(sfxBus);

    engSub.start();
    engMid.start();
    engTop.start();

    // --- Nearby opponent car engine hum ---
    botFilter = ctx.createBiquadFilter();
    botFilter.type = "bandpass";
    botFilter.frequency.value = 260;
    botFilter.Q.value = 1.8;
    botGain = ctx.createGain();
    botGain.gain.value = 0;
    botOsc = ctx.createOscillator();
    botOsc.type = "sawtooth";
    botOsc.frequency.value = 110;
    botOsc.connect(botFilter);
    botFilter.connect(botGain);
    botGain.connect(sfxBus);
    botOsc.start();

    // --- Tire screech ---
    screechSrc = ctx.createBufferSource();
    screechSrc.buffer = noiseBuf;
    screechSrc.loop = true;
    screechFilter = ctx.createBiquadFilter();
    screechFilter.type = "bandpass";
    screechFilter.frequency.value = 1650;
    screechFilter.Q.value = 6.5;
    screechGain = ctx.createGain();
    screechGain.gain.value = 0;
    screechSrc.connect(screechFilter);
    screechFilter.connect(screechGain);
    screechGain.connect(sfxBus);
    screechSrc.start();

    // --- Off-track grass / gravel rumble ---
    rumbleSrc = ctx.createBufferSource();
    rumbleSrc.buffer = noiseBuf;
    rumbleSrc.loop = true;
    rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = "lowpass";
    rumbleFilter.frequency.value = 220;
    rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 0;
    rumbleSrc.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(sfxBus);
    rumbleSrc.start();
  }

  function unlock() {
    init();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    if (!unlocked) {
      unlocked = true;
      startMusic();
    }
  }

  // --- Drum & synth voices for dynamic music ---
  function playKick(t, vel) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(145, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.13);
    g.gain.setValueAtTime(0.55 * vel, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g);
    g.connect(musicFilter);
    o.start(t);
    o.stop(t + 0.24);
  }

  function playSnare(t, vel) {
    const n = ctx.createBufferSource();
    n.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = 950;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.28 * vel, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    n.connect(f);
    f.connect(g);
    g.connect(musicFilter);
    n.start(t);
    n.stop(t + 0.15);

    const body = ctx.createOscillator();
    const bg = ctx.createGain();
    body.type = "triangle";
    body.frequency.setValueAtTime(210, t);
    body.frequency.exponentialRampToValueAtTime(95, t + 0.08);
    bg.gain.setValueAtTime(0.22 * vel, t);
    bg.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    body.connect(bg);
    bg.connect(musicFilter);
    body.start(t);
    body.stop(t + 0.1);
  }

  function playHat(t, vel, open) {
    const n = ctx.createBufferSource();
    n.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = 6800;
    const g = ctx.createGain();
    const dur = open ? 0.09 : 0.032;
    g.gain.setValueAtTime(0.11 * vel, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    n.connect(f);
    f.connect(g);
    g.connect(musicFilter);
    n.start(t);
    n.stop(t + dur + 0.01);
  }

  function playBass(t, midi, dur, wave, vel) {
    const o = ctx.createOscillator();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    o.type = wave || "sawtooth";
    o.frequency.setValueAtTime(mtof(midi), t);
    f.type = "lowpass";
    f.frequency.setValueAtTime(520 + intensity * 1100, t);
    f.frequency.exponentialRampToValueAtTime(190, t + dur);
    f.Q.value = 2.8;
    g.gain.setValueAtTime(0.24 * vel, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(f);
    f.connect(g);
    g.connect(musicFilter);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function playChordPad(t, chord, dur, vel) {
    chord.forEach((m) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(mtof(m), t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.055 * vel, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g);
      g.connect(musicFilter);
      o.start(t);
      o.stop(t + dur + 0.02);
    });
  }

  function playLead(t, midi, dur, wave, vel) {
    const o = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = wave || "sawtooth";
    o2.type = "triangle";
    const freq = mtof(midi);
    o.frequency.setValueAtTime(freq, t);
    o2.frequency.setValueAtTime(freq * 1.004, t);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.095 * vel, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    o2.connect(g);
    g.connect(musicFilter);
    o.start(t);
    o2.start(t);
    o.stop(t + dur + 0.02);
    o2.stop(t + dur + 0.02);
  }

  function scheduleStep(song, step, bar, t, stepDur) {
    const chordIdx = bar % song.roots.length;
    const root = song.roots[chordIdx];
    const hi = intensity;

    // Drums
    if (song.kick[step]) playKick(t, 0.78 + hi * 0.25);
    if (song.snare[step] && hi > 0.25) playSnare(t, 0.55 + hi * 0.45);
    if (hi > 0.72) {
      if (song.hatHigh[step]) playHat(t, 0.45 + hi * 0.45, step % 4 === 2);
    } else if (song.hat[step] && hi > 0.28) {
      playHat(t, 0.4 + hi * 0.35, step % 4 === 2);
    }

    // Bassline
    const bassNote = root + song.bassPat[step];
    if (step % 2 === 0 || hi > 0.45) {
      playBass(t, bassNote, stepDur * 1.55, song.bassWave, 0.72 + hi * 0.28);
    }

    // Chords on beat 1 (and slight accent on beat 3 at high energy)
    if (step === 0) playChordPad(t, song.chords[chordIdx], stepDur * 14, 0.65 + hi * 0.45);
    else if (step === 8 && hi > 0.6) playChordPad(t, song.chords[chordIdx], stepDur * 7, 0.5);

    // Sparkling Arpeggio (kicks in above low intensity)
    if (hi > 0.48 && step % 2 === 0) {
      const arpNote = root + 24 + song.arpOffsets[(step / 2 + bar) % song.arpOffsets.length];
      playLead(t, arpNote, stepDur * 1.15, "triangle", 0.38 * hi);
    }

    // Main Lead Melody (full race energy)
    if (hi > 0.56) {
      const leadNote = song.lead[chordIdx][step];
      if (leadNote > 0) {
        playLead(t, leadNote, stepDur * 2.1, song.leadWave, 0.55 + (hi - 0.56) * 1.0);
      }
    }
  }

  function scheduler() {
    if (!ctx || !musicPlaying || ctx.state !== "running") return;
    const lookahead = 0.14;
    while (nextNoteTime < ctx.currentTime + lookahead) {
      const song = SONGS[prefs.trackIndex];
      const stepDur = 60 / song.bpm / 4;
      scheduleStep(song, stepIndex, barIndex, nextNoteTime, stepDur);
      nextNoteTime += stepDur;
      stepIndex++;
      if (stepIndex >= 16) {
        stepIndex = 0;
        barIndex++;
        barsOnTrack++;
        // Automatycznie zmień piosenkę co ~48 taktów (~1,3–1,5 min), żeby muzyka nie była monotonna
        if (prefs.autoNext && barsOnTrack >= 48) {
          barsOnTrack = 0;
          barIndex = 0;
          prefs.trackIndex = (prefs.trackIndex + 1) % SONGS.length;
          savePrefs();
          if (typeof onTrackChange === "function") onTrackChange(SONGS[prefs.trackIndex], prefs.trackIndex);
        }
      }
    }
  }

  function startMusic() {
    if (!ctx || musicPlaying) return;
    musicPlaying = true;
    stepIndex = 0;
    barIndex = 0;
    barsOnTrack = 0;
    nextNoteTime = ctx.currentTime + 0.06;
    schedulerId = setInterval(scheduler, 35);
    if (typeof onTrackChange === "function") onTrackChange(SONGS[prefs.trackIndex], prefs.trackIndex);
  }

  // --- One-shot sound effects ---
  function playTone(freqStart, freqEnd, dur, type, vol) {
    if (!ctx || prefs.muted || ctx.state !== "running") return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freqStart, now);
    if (freqEnd && freqEnd !== freqStart) {
      o.frequency.exponentialRampToValueAtTime(freqEnd, now + dur);
    }
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    o.connect(g);
    g.connect(sfxBus);
    o.start(now);
    o.stop(now + dur + 0.02);
  }

  function playShiftPop() {
    if (!ctx || prefs.muted || ctx.state !== "running") return;
    const now = ctx.currentTime;
    const n = ctx.createBufferSource();
    n.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 340;
    f.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    n.connect(f);
    f.connect(g);
    g.connect(sfxBus);
    n.start(now);
    n.stop(now + 0.09);
  }

  function playCollision(impact) {
    if (!ctx || prefs.muted || ctx.state !== "running") return;
    const k = clampNum((impact - 15) / 180, 0.15, 1, 0.4);
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const og = ctx.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(125 * (1 + k * 0.25), now);
    o.frequency.exponentialRampToValueAtTime(34, now + 0.18);
    og.gain.setValueAtTime(0.42 * k, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    o.connect(og);
    og.connect(sfxBus);
    o.start(now);
    o.stop(now + 0.22);

    const n = ctx.createBufferSource();
    n.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 800 + k * 1400;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.28 * k, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    n.connect(f);
    f.connect(ng);
    ng.connect(sfxBus);
    n.start(now);
    n.stop(now + 0.16);
  }

  function playCountdownBeep(isGo) {
    if (isGo) {
      playTone(880, 880, 0.34, "triangle", 0.28);
      playTone(1318.5, 1318.5, 0.38, "sine", 0.18);
    } else {
      playTone(440, 440, 0.14, "square", 0.14);
    }
  }

  function playLapChime(best) {
    if (best) {
      playTone(659.25, 659.25, 0.14, "triangle", 0.18);
      setTimeout(() => playTone(880, 880, 0.18, "triangle", 0.2), 90);
      setTimeout(() => playTone(1174.66, 1174.66, 0.28, "triangle", 0.22), 180);
    } else {
      playTone(587.33, 587.33, 0.15, "triangle", 0.16);
      setTimeout(() => playTone(783.99, 783.99, 0.22, "triangle", 0.18), 100);
    }
  }

  function playPitDone() {
    playTone(523.25, 659.25, 0.18, "triangle", 0.18);
    setTimeout(() => playTone(783.99, 1046.5, 0.28, "triangle", 0.2), 120);
  }

  function playWarn() {
    playTone(300, 210, 0.16, "sawtooth", 0.12);
  }

  // Per-frame continuous update (called from game loop)
  function update(state) {
    if (!ctx || ctx.state !== "running") return;
    const now = ctx.currentTime;

    const running = state && state.running;
    const cd = state ? state.cd : 0;
    const go = state ? state.go : 0;
    const speedKmh = state ? state.speedKmh : 0;
    const gas = state ? state.gas : false;
    const brake = state ? state.brake : false;
    const gear = state ? String(state.gear) : "N";
    const slip = state ? state.slip : 0;
    const offRoad = state ? state.offRoad : 0; // 0 = asphalt, 1 = grass, 2 = gravel
    const nearestBotDist = state && Number.isFinite(state.nearestBotDist) ? state.nearestBotDist : 9999;
    const nearestBotKmh = state ? state.nearestBotKmh : 0;

    // Countdown & GO! lights
    if (running && cd > 0) {
      const sec = Math.ceil(cd);
      if (sec !== lastCdSec && sec >= 1 && sec <= 5) {
        lastCdSec = sec;
        playCountdownBeep(false);
      }
      lastGoState = false;
    } else if (running && go > 0 && !lastGoState) {
      lastGoState = true;
      lastCdSec = -1;
      playCountdownBeep(true);
    } else if (!running) {
      lastCdSec = -1;
    }

    // Dynamic music intensity & filter opening with speed / race state
    let targetInt = 0.26;
    if (running) {
      if (cd > 0) targetInt = 0.42;
      else {
        targetInt = 0.56 + clampNum(speedKmh / 270, 0, 1, 0) * 0.44;
        if (slip > 0.35) targetInt = Math.min(1, targetInt + 0.12);
      }
    }
    intensity += (targetInt - intensity) * 0.08;
    const targetMusicFreq = 900 + intensity * 11500;
    musicFilter.frequency.setTargetAtTime(targetMusicFreq, now, 0.12);

    // Engine RPM curve by gear (thresholds match game.js)
    const speedPxApprox = speedKmh / (0.95 / 1.4);
    const gearMax = { N: 40, R: 67, 1: 74, 2: 147, 3: 221, 4: 295, 5: 368, 6: 465 };
    const gearMin = { N: 0, R: 0, 1: 0, 2: 60, 3: 120, 4: 185, 5: 255, 6: 325 };
    const gMin = gearMin[gear] ?? 0;
    const gMax = gearMax[gear] ?? 450;

    if (running && gear !== lastGear && !["N", "R"].includes(gear) && !["N", "R"].includes(lastGear)) {
      if (Number(gear) > Number(lastGear)) playShiftPop();
    }
    lastGear = gear;

    if (!running || state.dead) {
      engGain.gain.setTargetAtTime(0, now, 0.08);
      botGain.gain.setTargetAtTime(0, now, 0.08);
      screechGain.gain.setTargetAtTime(0, now, 0.06);
      rumbleGain.gain.setTargetAtTime(0, now, 0.06);
      return;
    }

    let rpmRatio;
    if (cd > 0) {
      rpmRatio = gas ? 0.58 + Math.sin(now * 28) * 0.08 : 0.12;
    } else if (gear === "N") {
      rpmRatio = gas ? 0.65 : 0.09;
    } else {
      rpmRatio = clampNum((speedPxApprox - gMin) / Math.max(gMax - gMin, 30), 0.1, 1.05, 0.15);
    }

    const baseFreq = 58 + rpmRatio * 145 + (speedKmh / 300) * 28;
    engSub.frequency.setTargetAtTime(baseFreq, now, 0.035);
    engMid.frequency.setTargetAtTime(baseFreq * 2.0, now, 0.035);
    engTop.frequency.setTargetAtTime(baseFreq * 4.02, now, 0.04);

    const load = gas ? 1 : brake ? 0.55 : 0.35;
    engFilter.frequency.setTargetAtTime(280 + rpmRatio * 950 + load * 420, now, 0.05);
    engTopGain.gain.setTargetAtTime(0.06 + rpmRatio * 0.22 * load, now, 0.05);
    engGain.gain.setTargetAtTime(0.075 + rpmRatio * 0.13 + (gas ? 0.055 : 0), now, 0.05);

    // Nearby bot engine pass-by drone
    if (nearestBotDist < 190) {
      const prox = Math.pow(1 - nearestBotDist / 190, 1.6);
      const bFreq = 82 + clampNum(nearestBotKmh / 300, 0, 1, 0.4) * 160;
      botOsc.frequency.setTargetAtTime(bFreq, now, 0.06);
      botFilter.frequency.setTargetAtTime(190 + bFreq * 1.4, now, 0.06);
      botGain.gain.setTargetAtTime(prox * 0.12, now, 0.06);
    } else {
      botGain.gain.setTargetAtTime(0, now, 0.1);
    }

    // Tire screech & off-track rumble
    const scLevel = offRoad ? 0 : clampNum(slip, 0, 1, 0) * 0.24;
    screechFilter.frequency.setTargetAtTime(1350 + slip * 700, now, 0.04);
    screechGain.gain.setTargetAtTime(scLevel, now, 0.04);

    const rmLevel = offRoad > 0 && speedKmh > 12 ? clampNum(speedKmh / 140, 0.15, 1, 0.4) * (offRoad === 2 ? 0.24 : 0.16) : 0;
    rumbleFilter.frequency.setTargetAtTime(offRoad === 2 ? 320 : 180, now, 0.05);
    rumbleGain.gain.setTargetAtTime(rmLevel, now, 0.05);
  }

  function applyVolumes() {
    if (!ctx) return;
    const now = ctx.currentTime;
    master.gain.setTargetAtTime(prefs.muted ? 0 : 1, now, 0.03);
    sfxBus.gain.setTargetAtTime(prefs.sfxVol, now, 0.03);
    musicBus.gain.setTargetAtTime(prefs.musicVol * 0.55, now, 0.03);
  }

  window.APEX_AUDIO = {
    songs: SONGS,
    unlock,
    update,
    playCollision,
    playLapChime,
    playPitDone,
    playWarn,
    getPrefs: () => ({ ...prefs }),
    getCurrentSong: () => SONGS[prefs.trackIndex],
    setMuted(m) {
      prefs.muted = Boolean(m);
      savePrefs();
      applyVolumes();
      return prefs.muted;
    },
    toggleMute() {
      return this.setMuted(!prefs.muted);
    },
    setSfxVol(v) {
      prefs.sfxVol = clampNum(v, 0, 1, prefs.sfxVol);
      savePrefs();
      applyVolumes();
    },
    setMusicVol(v) {
      prefs.musicVol = clampNum(v, 0, 1, prefs.musicVol);
      savePrefs();
      applyVolumes();
    },
    setTrack(idx) {
      prefs.trackIndex = ((Number(idx) || 0) % SONGS.length + SONGS.length) % SONGS.length;
      barIndex = 0;
      barsOnTrack = 0;
      stepIndex = 0;
      savePrefs();
      if (typeof onTrackChange === "function") onTrackChange(SONGS[prefs.trackIndex], prefs.trackIndex);
      return SONGS[prefs.trackIndex];
    },
    nextTrack() {
      unlock();
      return this.setTrack(prefs.trackIndex + 1);
    },
    prevTrack() {
      unlock();
      return this.setTrack(prefs.trackIndex - 1);
    },
    onTrackChange(fn) {
      onTrackChange = fn;
    },
  };
})();
