"use strict";
// APEX Racing — Web Audio Engine: realistyczne modele silników (V10/V8/V12/Turbo B4/Muscle SC), turbo BOV, wiatr, opony, kolizje i dynamiczna muzyka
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

  // Profile akustyczne różnych jednostek napędowych (harmoniczne, zakres obrotów, formanty wydechu, turbo/kompresor)
  const ENGINE_PROFILES = {
    v10: {
      name: "V10 F1",
      baseHz: 78,
      spanHz: 245,
      speedBias: 36,
      bankRatio: 1.503, // kwinta/wielocylindrowy świst F1
      subRatio: 0.5,
      subLevel: 0.14,
      bankLevel: 0.44,
      drive: 34,
      lowGain: 0.34,
      midFreq0: 680,
      midFreq1: 1980,
      midQ: 2.3,
      midGain: 0.92,
      highFreq0: 1950,
      highFreq1: 3600,
      highGain: 0.46,
      gritFreq: 1650,
      gritGain: 0.16,
      whine: false,
      bov: false,
      lopeAmt: 0.06,
      lopeHz: 11,
      popFreq: 420,
      popVol: 0.20,
      limiterHz: 22,
      harmReal: [0, 0.95, 0.62, 0.46, 0.28, 0.34, 0.16, 0.12, 0.09, 0.07, 0.05],
      harmImag: [0, 0.18, 0.42, 0.24, 0.31, 0.15, 0.20, 0.11, 0.08, 0.05, 0.04],
    },
    v8: {
      name: "V8 GT3",
      baseHz: 48,
      spanHz: 148,
      speedBias: 22,
      bankRatio: 1.006,
      subRatio: 0.5,
      subLevel: 0.58,
      bankLevel: 0.36,
      drive: 44,
      lowGain: 0.72,
      midFreq0: 360,
      midFreq1: 1120,
      midQ: 2.0,
      midGain: 0.85,
      highFreq0: 1200,
      highFreq1: 2450,
      highGain: 0.30,
      gritFreq: 980,
      gritGain: 0.14,
      whine: false,
      bov: false,
      lopeAmt: 0.14,
      lopeHz: 7.5,
      popFreq: 240,
      popVol: 0.26,
      limiterHz: 17,
      harmReal: [0, 1.0, 0.74, 0.38, 0.52, 0.20, 0.24, 0.12, 0.08, 0.05],
      harmImag: [0, 0.1, 0.26, 0.44, 0.18, 0.22, 0.10, 0.07, 0.04, 0.03],
    },
    v12: {
      name: "V12 Hyper",
      baseHz: 62,
      spanHz: 215,
      speedBias: 30,
      bankRatio: 2.004,
      subRatio: 0.5,
      subLevel: 0.24,
      bankLevel: 0.48,
      drive: 30,
      lowGain: 0.48,
      midFreq0: 520,
      midFreq1: 1620,
      midQ: 2.1,
      midGain: 0.90,
      highFreq0: 1700,
      highFreq1: 3250,
      highGain: 0.42,
      gritFreq: 1350,
      gritGain: 0.15,
      whine: false,
      bov: false,
      lopeAmt: 0.04,
      lopeHz: 10,
      popFreq: 340,
      popVol: 0.22,
      limiterHz: 20,
      harmReal: [0, 0.92, 0.78, 0.58, 0.32, 0.28, 0.24, 0.14, 0.10, 0.07, 0.04],
      harmImag: [0, 0.12, 0.24, 0.36, 0.22, 0.18, 0.14, 0.08, 0.05, 0.04, 0.02],
    },
    turbo4: {
      name: "Turbo B4",
      baseHz: 42,
      spanHz: 122,
      speedBias: 16,
      bankRatio: 1.012, // nierówna długość kolektora boksera
      subRatio: 0.5,
      subLevel: 0.68,
      bankLevel: 0.32,
      drive: 42,
      lowGain: 0.78,
      midFreq0: 300,
      midFreq1: 920,
      midQ: 2.4,
      midGain: 0.80,
      highFreq0: 1050,
      highFreq1: 2150,
      highGain: 0.26,
      gritFreq: 1120,
      gritGain: 0.18,
      whine: true,
      whineFreq0: 1650,
      whineFreq1: 4200,
      whineGain: 0.065,
      bov: true,
      lopeAmt: 0.16,
      lopeHz: 6.2,
      popFreq: 210,
      popVol: 0.28,
      limiterHz: 16,
      harmReal: [0, 1.0, 0.45, 0.62, 0.28, 0.36, 0.14, 0.18, 0.09],
      harmImag: [0, 0.15, 0.32, 0.20, 0.28, 0.12, 0.14, 0.06, 0.05],
    },
    muscle: {
      name: "V8 SC",
      baseHz: 37,
      spanHz: 114,
      speedBias: 16,
      bankRatio: 1.008,
      subRatio: 0.5,
      subLevel: 0.84,
      bankLevel: 0.38,
      drive: 52,
      lowGain: 0.96,
      midFreq0: 250,
      midFreq1: 820,
      midQ: 2.2,
      midGain: 0.82,
      highFreq0: 950,
      highFreq1: 1950,
      highGain: 0.22,
      gritFreq: 860,
      gritGain: 0.17,
      whine: true,
      whineFreq0: 980,
      whineFreq1: 2850,
      whineGain: 0.055,
      bov: false,
      lopeAmt: 0.26,
      lopeHz: 5.1,
      popFreq: 175,
      popVol: 0.30,
      limiterHz: 14,
      harmReal: [0, 1.0, 0.82, 0.42, 0.58, 0.22, 0.26, 0.12, 0.08],
      harmImag: [0, 0.08, 0.22, 0.48, 0.16, 0.24, 0.10, 0.08, 0.04],
    },
  };

  // 5 energetycznych, dynamicznych utworów wyścigowych (każdy ma inne tempo, tonację, rytm, bas, arp i melodię)
  const SONGS = [
    {
      id: "velocity",
      name: "Apex Velocity",
      bpm: 140,
      style: "synthwave",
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

  // Realistyczny syntezator silnika (2 banki cylindrów + subharmoniczna + 3 pasma rezonansu wydechu + szum spalin + turbo/SC + wiatr)
  let currentEngineKey = "v10";
  const periodicWaves = {};
  let engOscA = null;
  let engOscB = null;
  let engSubOsc = null;
  let engBankGain = null;
  let engSubGain = null;
  let engShaper = null;
  let engLowFilter = null;
  let engLowGain = null;
  let engMidFilter = null;
  let engMidGain = null;
  let engHighFilter = null;
  let engHighGain = null;
  let engGritSrc = null;
  let engGritFilter = null;
  let engGritGain = null;
  let engWhineOsc = null;
  let engWhineFilter = null;
  let engWhineGain = null;
  let engCutGain = null;
  let engMasterGain = null;

  // Szum aerodynamiczny przy wyższych prędkościach
  let windSrc = null;
  let windFilter = null;
  let windGain = null;

  // Dźwięk pobliskiego rywala
  let botOsc = null;
  let botSubOsc = null;
  let botFilter = null;
  let botGain = null;

  // Pisk opon (dwupasmowy)
  let screechSrc = null;
  let screechFilter = null;
  let screechFilter2 = null;
  let screechGain = null;

  // Szutrowy/trawiasty łoskot poza torem
  let rumbleSrc = null;
  let rumbleFilter = null;
  let rumbleGain = null;

  // Stan silnika & zdarzeń
  let boost = 0; // 0..1 dla turbo/kompresora
  let smoothLoad = 0.2;
  let smoothRpm = 0.12;
  let wasGas = false;
  let lastPopTime = 0;
  let lastBovTime = 0;
  let shiftDipUntil = 0;

  // Stan schedulera muzyki
  let schedulerId = null;
  let stepIndex = 0;
  let barIndex = 0;
  let barsOnTrack = 0;
  let nextNoteTime = 0;
  let intensity = 0.3;
  let musicPlaying = false;
  let lastGear = "N";
  let lastCdSec = -1;
  let lastGoState = false;
  let onTrackChange = null;

  function makeAsymmetricDriveCurve(amount) {
    // Asymetryczny waveshaper imituje parzyste i nieparzyste harmoniczne kolektora wydechowego
    const n = 512, curve = new Float32Array(n);
    const k = Math.max(4, amount);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      const asym = x + 0.16 * x * x;
      curve[i] = Math.tanh(asym * (k / 16)) / Math.tanh(k / 16);
    }
    return curve;
  }

  function getPeriodicWave(key) {
    if (!ctx) return null;
    if (periodicWaves[key]) return periodicWaves[key];
    const p = ENGINE_PROFILES[key] || ENGINE_PROFILES.v10;
    const real = new Float32Array(p.harmReal);
    const imag = new Float32Array(p.harmImag);
    try {
      const w = ctx.createPeriodicWave(real, imag, { disableNormalization: false });
      periodicWaves[key] = w;
      return w;
    } catch {
      return null;
    }
  }

  function applyEngineProfile(key) {
    const k = ENGINE_PROFILES[key] ? key : "v10";
    currentEngineKey = k;
    if (!ctx || !engOscA) return;
    const p = ENGINE_PROFILES[k];
    const w = getPeriodicWave(k);
    if (w) {
      engOscA.setPeriodicWave(w);
      engOscB.setPeriodicWave(w);
    }
    engShaper.curve = makeAsymmetricDriveCurve(p.drive);
    engBankGain.gain.setTargetAtTime(p.bankLevel, ctx.currentTime, 0.06);
    engSubGain.gain.setTargetAtTime(p.subLevel, ctx.currentTime, 0.06);
    engLowGain.gain.setTargetAtTime(p.lowGain, ctx.currentTime, 0.06);
    engMidFilter.Q.setTargetAtTime(p.midQ, ctx.currentTime, 0.06);
    engMidGain.gain.setTargetAtTime(p.midGain, ctx.currentTime, 0.06);
    engHighGain.gain.setTargetAtTime(p.highGain, ctx.currentTime, 0.06);
    engGritFilter.frequency.setTargetAtTime(p.gritFreq, ctx.currentTime, 0.06);
    if (!p.whine) {
      engWhineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
    }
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
    comp.threshold.value = -13;
    comp.knee.value = 16;
    comp.ratio.value = 6.5;
    comp.attack.value = 0.003;
    comp.release.value = 0.12;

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

    // Wspólny bufor szumu (2 s)
    const len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    // --- Wielowarstwowy syntezator spalinowy ---
    const engSum = ctx.createGain();
    engSum.gain.value = 0.58;

    engOscA = ctx.createOscillator();
    engOscA.frequency.value = 78;
    const oscAGain = ctx.createGain();
    oscAGain.gain.value = 0.65;
    engOscA.connect(oscAGain);
    oscAGain.connect(engSum);

    engOscB = ctx.createOscillator();
    engOscB.frequency.value = 117;
    engBankGain = ctx.createGain();
    engBankGain.gain.value = 0.44;
    engOscB.connect(engBankGain);
    engBankGain.connect(engSum);

    engSubOsc = ctx.createOscillator();
    engSubOsc.type = "triangle";
    engSubOsc.frequency.value = 39;
    engSubGain = ctx.createGain();
    engSubGain.gain.value = 0.14;
    engSubOsc.connect(engSubGain);
    engSubGain.connect(engSum);

    engShaper = ctx.createWaveShaper();
    engShaper.curve = makeAsymmetricDriveCurve(34);
    engShaper.oversample = "2x";
    engSum.connect(engShaper);

    // 3 równoległe pasma rezonansu wydechu (dół / warkot środka / metaliczna góra)
    engCutGain = ctx.createGain();
    engCutGain.gain.value = 1;

    engLowFilter = ctx.createBiquadFilter();
    engLowFilter.type = "lowpass";
    engLowFilter.frequency.value = 215;
    engLowFilter.Q.value = 1.4;
    engLowGain = ctx.createGain();
    engLowGain.gain.value = 0.34;
    engShaper.connect(engLowFilter);
    engLowFilter.connect(engLowGain);
    engLowGain.connect(engCutGain);

    engMidFilter = ctx.createBiquadFilter();
    engMidFilter.type = "bandpass";
    engMidFilter.frequency.value = 760;
    engMidFilter.Q.value = 2.2;
    engMidGain = ctx.createGain();
    engMidGain.gain.value = 0.90;
    engShaper.connect(engMidFilter);
    engMidFilter.connect(engMidGain);
    engMidGain.connect(engCutGain);

    engHighFilter = ctx.createBiquadFilter();
    engHighFilter.type = "bandpass";
    engHighFilter.frequency.value = 2100;
    engHighFilter.Q.value = 1.5;
    engHighGain = ctx.createGain();
    engHighGain.gain.value = 0.44;
    engShaper.connect(engHighFilter);
    engHighFilter.connect(engHighGain);
    engHighGain.connect(engCutGain);

    // Szum przepływu spalin (dodaje mechaniczny „oddech” zamiast czystego syntezatora)
    engGritSrc = ctx.createBufferSource();
    engGritSrc.buffer = noiseBuf;
    engGritSrc.loop = true;
    engGritFilter = ctx.createBiquadFilter();
    engGritFilter.type = "bandpass";
    engGritFilter.frequency.value = 1400;
    engGritFilter.Q.value = 1.1;
    engGritGain = ctx.createGain();
    engGritGain.gain.value = 0;
    engGritSrc.connect(engGritFilter);
    engGritFilter.connect(engGritGain);
    engGritGain.connect(engCutGain);

    // Świst turbosprężarki / kompresora
    engWhineOsc = ctx.createOscillator();
    engWhineOsc.type = "sine";
    engWhineOsc.frequency.value = 1800;
    engWhineFilter = ctx.createBiquadFilter();
    engWhineFilter.type = "bandpass";
    engWhineFilter.frequency.value = 1800;
    engWhineFilter.Q.value = 4.2;
    engWhineGain = ctx.createGain();
    engWhineGain.gain.value = 0;
    engWhineOsc.connect(engWhineFilter);
    engWhineFilter.connect(engWhineGain);
    engWhineGain.connect(engCutGain);

    engMasterGain = ctx.createGain();
    engMasterGain.gain.value = 0;
    engCutGain.connect(engMasterGain);
    engMasterGain.connect(sfxBus);

    engOscA.start();
    engOscB.start();
    engSubOsc.start();
    engGritSrc.start();
    engWhineOsc.start();

    // --- Szum pędu powietrza ---
    windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 520;
    windFilter.Q.value = 0.7;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(sfxBus);
    windSrc.start();

    // --- Pobliski rywal (dwie lekkie warstwy) ---
    botFilter = ctx.createBiquadFilter();
    botFilter.type = "bandpass";
    botFilter.frequency.value = 320;
    botFilter.Q.value = 1.6;
    botGain = ctx.createGain();
    botGain.gain.value = 0;
    botOsc = ctx.createOscillator();
    botOsc.type = "sawtooth";
    botOsc.frequency.value = 105;
    botSubOsc = ctx.createOscillator();
    botSubOsc.type = "triangle";
    botSubOsc.frequency.value = 52.5;
    botOsc.connect(botFilter);
    botSubOsc.connect(botFilter);
    botFilter.connect(botGain);
    botGain.connect(sfxBus);
    botOsc.start();
    botSubOsc.start();

    // --- Pisk opon (dwupasmowy rezonans gumy na asfalcie) ---
    screechSrc = ctx.createBufferSource();
    screechSrc.buffer = noiseBuf;
    screechSrc.loop = true;
    screechFilter = ctx.createBiquadFilter();
    screechFilter.type = "bandpass";
    screechFilter.frequency.value = 1520;
    screechFilter.Q.value = 7.5;
    screechFilter2 = ctx.createBiquadFilter();
    screechFilter2.type = "bandpass";
    screechFilter2.frequency.value = 2480;
    screechFilter2.Q.value = 5.5;
    screechGain = ctx.createGain();
    screechGain.gain.value = 0;
    screechSrc.connect(screechFilter);
    screechSrc.connect(screechFilter2);
    screechFilter.connect(screechGain);
    screechFilter2.connect(screechGain);
    screechGain.connect(sfxBus);
    screechSrc.start();

    // --- Łoskot pobocza (trawa / żwir) ---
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

    applyEngineProfile(currentEngineKey);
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

  // --- Głosy perkusji i syntezatorów muzyki ---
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

    if (song.kick[step]) playKick(t, 0.78 + hi * 0.25);
    if (song.snare[step] && hi > 0.25) playSnare(t, 0.55 + hi * 0.45);
    if (hi > 0.72) {
      if (song.hatHigh[step]) playHat(t, 0.45 + hi * 0.45, step % 4 === 2);
    } else if (song.hat[step] && hi > 0.28) {
      playHat(t, 0.4 + hi * 0.35, step % 4 === 2);
    }

    const bassNote = root + song.bassPat[step];
    if (step % 2 === 0 || hi > 0.45) {
      playBass(t, bassNote, stepDur * 1.55, song.bassWave, 0.72 + hi * 0.28);
    }

    if (step === 0) playChordPad(t, song.chords[chordIdx], stepDur * 14, 0.65 + hi * 0.45);
    else if (step === 8 && hi > 0.6) playChordPad(t, song.chords[chordIdx], stepDur * 7, 0.5);

    if (hi > 0.48 && step % 2 === 0) {
      const arpNote = root + 24 + song.arpOffsets[(step / 2 + bar) % song.arpOffsets.length];
      playLead(t, arpNote, stepDur * 1.15, "triangle", 0.38 * hi);
    }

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

  // --- Efekty jednorazowe (zmiana biegów, strzały z wydechu, turbo BOV, kolizje, odliczanie) ---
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

  function playExhaustPop(prof, scale) {
    if (!ctx || prefs.muted || ctx.state !== "running") return;
    const now = ctx.currentTime;
    const s = scale || 1;
    const n = ctx.createBufferSource();
    n.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.setValueAtTime(prof.popFreq * (0.85 + Math.random() * 0.35), now);
    f.frequency.exponentialRampToValueAtTime(prof.popFreq * 0.45, now + 0.09);
    f.Q.value = 1.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(prof.popVol * s, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    n.connect(f);
    f.connect(g);
    g.connect(sfxBus);
    n.start(now);
    n.stop(now + 0.11);

    // Sub-impuls „pufnięcia” spalin
    const o = ctx.createOscillator();
    const og = ctx.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(prof.popFreq * 0.48, now);
    o.frequency.exponentialRampToValueAtTime(42, now + 0.075);
    og.gain.setValueAtTime(0.18 * s, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    o.connect(og);
    og.connect(sfxBus);
    o.start(now);
    o.stop(now + 0.095);
  }

  function playTurboBov(strength) {
    if (!ctx || prefs.muted || ctx.state !== "running") return;
    const now = ctx.currentTime;
    const st = clampNum(strength, 0.25, 1, 0.6);
    // Charakterystyczny „flutter” zaworu upustowego turbiny (3 krótkie impulsy)
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.068;
      const n = ctx.createBufferSource();
      n.buffer = noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.setValueAtTime(2800 - i * 420, t);
      f.frequency.exponentialRampToValueAtTime(1150, t + 0.09);
      f.Q.value = 3.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime((0.16 - i * 0.038) * st, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      n.connect(f);
      f.connect(g);
      g.connect(sfxBus);
      n.start(t);
      n.stop(t + 0.12);
    }
  }

  function playShiftPop(isUp, prof) {
    if (!ctx || prefs.muted || ctx.state !== "running") return;
    const now = ctx.currentTime;
    if (isUp) {
      // Krótkie odcięcie zapłonu (ignition cut) + strzał z wydechu
      shiftDipUntil = now + 0.055;
      engCutGain.gain.cancelScheduledValues(now);
      engCutGain.gain.setValueAtTime(0.28, now);
      engCutGain.gain.linearRampToValueAtTime(1, now + 0.07);
      playExhaustPop(prof, 1.0);
      if (prof.bov && boost > 0.32) {
        playTurboBov(boost);
      }
    } else {
      // Redukcja biegu — krótka przegazówka (rev-match blip)
      playExhaustPop(prof, 0.55);
    }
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

  // Aktualizacja ciągła co klatkę
  function update(state) {
    if (!ctx || ctx.state !== "running") return;
    const now = ctx.currentTime;

    const running = state && state.running;
    const cd = state ? state.cd : 0;
    const go = state ? state.go : 0;
    const speedKmh = state ? state.speedKmh : 0;
    const vmaxKmh = state && state.vmaxKmh ? state.vmaxKmh : 300;
    const gas = state ? state.gas : false;
    const brake = state ? state.brake : false;
    const gear = state ? String(state.gear) : "N";
    const slip = state ? state.slip : 0;
    const offRoad = state ? state.offRoad : 0;
    const nearestBotDist = state && Number.isFinite(state.nearestBotDist) ? state.nearestBotDist : 9999;
    const nearestBotKmh = state ? state.nearestBotKmh : 0;
    const engType = state && state.engineType ? state.engineType : currentEngineKey;

    if (engType !== currentEngineKey) {
      applyEngineProfile(engType);
    }
    const prof = ENGINE_PROFILES[currentEngineKey] || ENGINE_PROFILES.v10;

    // Odliczanie i GO!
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

    // Dynamiczna intensywność muzyki
    let targetInt = 0.26;
    if (running) {
      if (cd > 0) targetInt = 0.42;
      else {
        targetInt = 0.56 + clampNum(speedKmh / Math.max(240, vmaxKmh * 0.92), 0, 1, 0) * 0.44;
        if (slip > 0.35) targetInt = Math.min(1, targetInt + 0.12);
      }
    }
    intensity += (targetInt - intensity) * 0.08;
    const targetMusicFreq = 900 + intensity * 11500;
    musicFilter.frequency.setTargetAtTime(targetMusicFreq, now, 0.12);

    // Skalowane progi obrotów względem V-max wybranego modelu auta
    const speedRatio = clampNum(speedKmh / Math.max(180, vmaxKmh), 0, 1.08, 0);
    const gearSpan = [
      [0, 0.19],
      [0.14, 0.36],
      [0.29, 0.54],
      [0.46, 0.71],
      [0.63, 0.87],
      [0.78, 1.02],
    ];
    let rpmTarget;
    if (cd > 0) {
      rpmTarget = gas ? 0.62 + Math.sin(now * 26) * 0.09 + Math.sin(now * 7.3) * 0.05 : 0.11;
    } else if (gear === "N") {
      rpmTarget = gas ? 0.68 + Math.sin(now * 24) * 0.06 : 0.09;
    } else if (gear === "R") {
      rpmTarget = clampNum(speedKmh / 48, 0.1, 0.85, 0.15);
    } else {
      const gi = clampNum(Number(gear) - 1, 0, 5, 0);
      const [lo, hi] = gearSpan[gi];
      rpmTarget = clampNum((speedRatio - lo) / Math.max(hi - lo, 0.1), 0.14, 1.03, 0.2);
    }

    // Zmiana biegu (upshift bang / downshift blip)
    if (running && gear !== lastGear && !["N", "R"].includes(gear) && !["N", "R"].includes(lastGear)) {
      const gNow = Number(gear), gPrev = Number(lastGear);
      if (gNow > gPrev) playShiftPop(true, prof);
      else if (gNow < gPrev) playShiftPop(false, prof);
    }
    lastGear = gear;

    if (!running || state.dead) {
      engMasterGain.gain.setTargetAtTime(0, now, 0.08);
      windGain.gain.setTargetAtTime(0, now, 0.08);
      botGain.gain.setTargetAtTime(0, now, 0.08);
      screechGain.gain.setTargetAtTime(0, now, 0.06);
      rumbleGain.gain.setTargetAtTime(0, now, 0.06);
      boost = 0;
      wasGas = false;
      return;
    }

    // Płynne obroty i obciążenie przepustnicy
    smoothRpm += (rpmTarget - smoothRpm) * (gas ? 0.22 : 0.12);
    const loadTarget = gas ? 1.0 : brake ? 0.42 : 0.22;
    smoothLoad += (loadTarget - smoothLoad) * (gas ? 0.26 : 0.11);

    // Ładowanie turbo/kompresora
    if (gas && smoothRpm > 0.34) {
      boost = Math.min(1, boost + 0.028);
    } else {
      boost = Math.max(0, boost - 0.065);
    }

    // Lift-off: zawór upustowy turbo (BOV) + strzelanie z wydechu przy odpuszczeniu gazu
    if (wasGas && !gas && running && cd <= 0) {
      if (prof.bov && boost > 0.35 && now - lastBovTime > 0.45) {
        playTurboBov(boost);
        lastBovTime = now;
      }
      if (smoothRpm > 0.56 && now - lastPopTime > 0.22) {
        playExhaustPop(prof, 0.65);
        lastPopTime = now;
      }
    }
    if (!gas && smoothRpm > 0.62 && now - lastPopTime > 0.16 && Math.random() < 0.11) {
      playExhaustPop(prof, 0.42);
      lastPopTime = now;
    }
    wasGas = gas;

    // Nierówna praca na biegu jałowym (lope) + szybkie odcięcie przy czerwonym polu (limiter)
    const idleFactor = clampNum((0.24 - smoothRpm) / 0.24, 0, 1, 0);
    const lope = idleFactor * prof.lopeAmt * (Math.sin(now * prof.lopeHz * Math.PI * 2) * 0.6 + Math.sin(now * prof.lopeHz * 3.1) * 0.4);
    const rpmMod = clampNum(smoothRpm + lope * 0.08, 0.05, 1.05, 0.12);

    const onLimiter = gas && cd <= 0 && smoothRpm > 0.965 && gear !== "N";
    const limiterGate = onLimiter ? (Math.sin(now * prof.limiterHz * Math.PI * 2) > 0 ? 1 : 0.26) : 1;

    // Częstotliwości cylindrów + formanty wydechu
    const baseFreq = prof.baseHz + rpmMod * prof.spanHz + speedRatio * prof.speedBias;
    engOscA.frequency.setTargetAtTime(baseFreq, now, 0.028);
    engOscB.frequency.setTargetAtTime(baseFreq * prof.bankRatio, now, 0.028);
    engSubOsc.frequency.setTargetAtTime(baseFreq * prof.subRatio, now, 0.03);

    const midFreq = prof.midFreq0 + (prof.midFreq1 - prof.midFreq0) * (rpmMod * 0.72 + smoothLoad * 0.28);
    const highFreq = prof.highFreq0 + (prof.highFreq1 - prof.highFreq0) * rpmMod;
    engMidFilter.frequency.setTargetAtTime(midFreq, now, 0.04);
    engHighFilter.frequency.setTargetAtTime(highFreq, now, 0.04);
    engGritFilter.frequency.setTargetAtTime(prof.gritFreq * (0.75 + rpmMod * 0.85), now, 0.05);
    engGritGain.gain.setTargetAtTime(prof.gritGain * (0.28 + smoothLoad * 0.72) * (0.45 + rpmMod * 0.55), now, 0.04);

    // Świst turbo / kompresora
    if (prof.whine) {
      const wFreq = prof.whineFreq0 + (prof.whineFreq1 - prof.whineFreq0) * (0.25 * rpmMod + 0.75 * boost);
      engWhineOsc.frequency.setTargetAtTime(wFreq, now, 0.04);
      engWhineFilter.frequency.setTargetAtTime(wFreq, now, 0.04);
      engWhineGain.gain.setTargetAtTime(prof.whineGain * boost * (gas ? 1 : 0.45), now, 0.05);
    }

    const baseGain = (0.068 + rpmMod * 0.115 + smoothLoad * 0.085) * limiterGate;
    engMasterGain.gain.setTargetAtTime(baseGain, now, 0.032);
    if (now > shiftDipUntil && onLimiter) {
      engCutGain.gain.setTargetAtTime(limiterGate, now, 0.012);
    } else if (now > shiftDipUntil) {
      engCutGain.gain.setTargetAtTime(1, now, 0.03);
    }

    // Szum aerodynamiczny (wiatr powyżej ~85 km/h)
    const windAmt = clampNum((speedKmh - 85) / 230, 0, 1, 0);
    windFilter.frequency.setTargetAtTime(380 + windAmt * 980, now, 0.08);
    windGain.gain.setTargetAtTime(windAmt * windAmt * 0.11, now, 0.08);

    // Pobliski rywal
    if (nearestBotDist < 200) {
      const prox = Math.pow(1 - nearestBotDist / 200, 1.55);
      const bFreq = 68 + clampNum(nearestBotKmh / 300, 0, 1, 0.4) * 165;
      botOsc.frequency.setTargetAtTime(bFreq, now, 0.05);
      botSubOsc.frequency.setTargetAtTime(bFreq * 0.5, now, 0.05);
      botFilter.frequency.setTargetAtTime(210 + bFreq * 1.45, now, 0.05);
      botGain.gain.setTargetAtTime(prox * 0.11, now, 0.05);
    } else {
      botGain.gain.setTargetAtTime(0, now, 0.1);
    }

    // Pisk opon (dwupasmowy)
    const scLevel = offRoad ? 0 : clampNum(slip, 0, 1, 0) * 0.21;
    screechFilter.frequency.setTargetAtTime(1280 + slip * 660, now, 0.04);
    screechFilter2.frequency.setTargetAtTime(2220 + slip * 780, now, 0.04);
    screechGain.gain.setTargetAtTime(scLevel, now, 0.04);

    // Łoskot poza torem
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
    engines: ENGINE_PROFILES,
    unlock,
    update,
    playCollision,
    playLapChime,
    playPitDone,
    playWarn,
    setEngine(type) {
      applyEngineProfile(type);
    },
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
