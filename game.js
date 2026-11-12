/* ============================================================
   SPEED RACER X
   Neon highway arcade racer — 60 seconds, 3 lives, big combos.
   Vanilla JS + Canvas 2D, no build step required.
   ============================================================ */
(() => {
  "use strict";

  /* ----------------------------------------------------------
     Utilities
     ---------------------------------------------------------- */
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const randInt = (a, b) => Math.floor(rand(a, b + 1));
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const mod = (n, m) => ((n % m) + m) % m;
  const smooth = (t) => t * t * (3 - 2 * t);
  const dist2 = (x1, y1, x2, y2) => {
    const dx = x1 - x2;
    const dy = y1 - y2;
    return dx * dx + dy * dy;
  };
  const fmt = (n) => Math.floor(n).toLocaleString("en-US");
  const now = () => performance.now() / 1000;

  function rr(c, x, y, w, h, r) {
    const rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    c.beginPath();
    c.moveTo(x + rad, y);
    c.arcTo(x + w, y, x + w, y + h, rad);
    c.arcTo(x + w, y + h, x, y + h, rad);
    c.arcTo(x, y + h, x, y, rad);
    c.arcTo(x, y, x + w, y, rad);
    c.closePath();
  }

  /* ----------------------------------------------------------
     DOM
     ---------------------------------------------------------- */
  const $ = (id) => document.getElementById(id);
  const canvas = $("game");
  const ctx = canvas.getContext("2d", { alpha: false });
  const shell = $("shell");

  const ui = {
    hud: $("hud"),
    score: $("score"),
    best: $("best"),
    timer: $("timer"),
    timerFill: $("timerFill"),
    speed: $("speedVal"),
    distance: $("distVal"),
    lives: $("lives"),
    nitroPips: $("nitroPips"),
    combo: $("combo"),
    comboMult: $("comboMult"),
    comboFill: $("comboFill"),
    muteBtn: $("muteBtn"),
    pauseBtn: $("pauseBtn"),
    touch: $("touch"),
    nitroCount: $("touchNitroCount"),
    menu: $("menu"),
    carPicker: $("carPicker"),
    menuBest: $("menuBest"),
    startBtn: $("startBtn"),
    gameover: $("gameover"),
    overEyebrow: $("overEyebrow"),
    overTitle: $("overTitle"),
    finalScore: $("finalScore"),
    newBest: $("newBest"),
    statDistance: $("statDistance"),
    statCoins: $("statCoins"),
    statNear: $("statNear"),
    statSpeed: $("statSpeed"),
    overBest: $("overBest"),
    replayBtn: $("replayBtn"),
    menuBtn: $("menuBtn"),
    paused: $("paused"),
    resumeBtn: $("resumeBtn"),
    restartBtn: $("restartBtn"),
    quitBtn: $("quitBtn"),
    btnLeft: $("btnLeft"),
    btnRight: $("btnRight"),
    btnNitro: $("btnNitro"),
    flash: $("flash"),
  };

  const isTouch = matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0;
  if (isTouch) document.body.classList.add("touch-mode");

  /* ----------------------------------------------------------
     Persistence
     ---------------------------------------------------------- */
  const SAVE_KEY = "speedRacerX.save.v1";
  const save = { best: 0, car: "vortex", muted: false };

  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (typeof data.best === "number" && data.best >= 0) save.best = data.best;
      if (typeof data.car === "string") save.car = data.car;
      save.muted = !!data.muted;
    } catch (e) { /* storage unavailable — run in-memory */ }
  }
  let saveTimer = 0;
  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ }
    }, 120);
  }
  loadSave();
  document.body.classList.toggle("muted", save.muted);

  /* ----------------------------------------------------------
     Audio — everything synthesized with WebAudio
     ---------------------------------------------------------- */
  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.noiseBuf = null;
      this.engine = null;
      this.muted = save.muted;
    }

    ensure() {
      if (this.ctx) {
        if (this.ctx.state === "suspended") this.ctx.resume();
        return true;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.85;
        this.master.connect(this.ctx.destination);
        this.noiseBuf = this.makeNoise();
      } catch (e) {
        this.ctx = null;
        return false;
      }
      return true;
    }

    makeNoise() {
      const rate = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, rate * 1.2, rate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      return buf;
    }

    setMuted(m) {
      this.muted = m;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(m ? 0 : 0.85, this.ctx.currentTime, 0.08);
      }
    }

    startEngine() {
      if (!this.ensure() || this.engine) return;
      const c = this.ctx;
      const gain = c.createGain();
      gain.gain.value = 0;
      const filter = c.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 420;
      filter.Q.value = 1.4;
      filter.connect(gain);
      gain.connect(this.master);

      const o1 = c.createOscillator();
      const o2 = c.createOscillator();
      o1.type = "sawtooth";
      o2.type = "sawtooth";
      o1.frequency.value = 52;
      o2.frequency.value = 104;
      o1.detune.value = -5;
      o2.detune.value = 7;
      o1.connect(filter);
      o2.connect(filter);
      o1.start();
      o2.start();
      gain.gain.setTargetAtTime(0.05, c.currentTime, 0.3);
      this.engine = { gain, filter, o1, o2 };
    }

    updateEngine(ratio, boosting) {
      if (!this.engine || !this.ctx) return;
      const t = this.ctx.currentTime;
      const base = 44 + ratio * 76 + (boosting ? 26 : 0);
      this.engine.o1.frequency.setTargetAtTime(base, t, 0.08);
      this.engine.o2.frequency.setTargetAtTime(base * 2.02, t, 0.08);
      this.engine.filter.frequency.setTargetAtTime(240 + ratio * 980 + (boosting ? 700 : 0), t, 0.12);
      this.engine.gain.gain.setTargetAtTime(boosting ? 0.075 : 0.042, t, 0.15);
    }

    stopEngine() {
      if (!this.engine || !this.ctx) return;
      const e = this.engine;
      const t = this.ctx.currentTime;
      e.gain.gain.setTargetAtTime(0, t, 0.07);
      try {
        e.o1.stop(t + 0.6);
        e.o2.stop(t + 0.6);
      } catch (err) { /* already stopped */ }
      this.engine = null;
    }

    tone(freq, dur, type = "sine", vol = 0.12, slideTo = null, delay = 0) {
      if (!this.ensure()) return;
      const c = this.ctx;
      const t = c.currentTime + delay;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + dur + 0.03);
    }

    noiseBurst(dur, vol, f0, f1, type = "bandpass", delay = 0) {
      if (!this.ensure()) return;
      const c = this.ctx;
      const t = c.currentTime + delay;
      const src = c.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = c.createBiquadFilter();
      f.type = type;
      f.Q.value = 1.1;
      f.frequency.setValueAtTime(f0, t);
      f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f);
      f.connect(g);
      g.connect(this.master);
      src.start(t);
      src.stop(t + dur + 0.05);
    }

    coin() {
      this.tone(1180, 0.075, "triangle", 0.09, 1568);
      this.tone(1760, 0.09, "triangle", 0.055, 2349, 0.055);
    }
    nearMiss() { this.noiseBurst(0.22, 0.12, 420, 3000, "bandpass"); }
    nitro() {
      this.noiseBurst(0.7, 0.16, 160, 2800, "bandpass");
      this.tone(120, 0.55, "sawtooth", 0.07, 900);
    }
    powerup() {
      this.tone(523, 0.1, "triangle", 0.1, 660);
      this.tone(784, 0.1, "triangle", 0.1, 988, 0.08);
      this.tone(1046, 0.16, "triangle", 0.08, 1318, 0.16);
    }
    crash() {
      this.noiseBurst(0.5, 0.4, 1800, 90, "lowpass");
      this.tone(110, 0.45, "sine", 0.3, 34);
      this.tone(220, 0.12, "square", 0.06, 60);
    }
    uiBlip() { this.tone(660, 0.06, "square", 0.035, 880); }
    tick() { this.tone(880, 0.07, "square", 0.05); }
    go() {
      this.tone(440, 0.1, "square", 0.06, 660);
      this.tone(880, 0.22, "square", 0.07, 1320, 0.1);
    }
  }

  const audio = new AudioEngine();

  /* ----------------------------------------------------------
     Car roster
     ---------------------------------------------------------- */
  const CARS = [
    {
      id: "vortex", name: "VORTEX-X", tag: "BALANCED",
      main: "#27c8ff", light: "#9ff6ff", dark: "#0c3f78",
      trim: "#e9feff", glow: "rgba(52,200,255,0.34)",
    },
    {
      id: "inferno", name: "INFERNO", tag: "AGGRESSIVE",
      main: "#ff3d63", light: "#ffc2cf", dark: "#6d0f2a",
      trim: "#ffe3ea", glow: "rgba(255,70,110,0.34)",
    },
    {
      id: "wraith", name: "WRAITH", tag: "STEALTH",
      main: "#a260ff", light: "#e6ccff", dark: "#3a1470",
      trim: "#f3e6ff", glow: "rgba(168,85,255,0.36)",
    },
  ];
  const carById = (id) => CARS.find((c) => c.id === id) || CARS[0];
  if (!CARS.some((c) => c.id === save.car)) save.car = CARS[0].id;

  /* ----------------------------------------------------------
     Canvas / layout
     ---------------------------------------------------------- */
  let W = 960;
  let H = 720;
  let DPR = 1;
  let time = 0;

  const layout = {
    roadX: 0, roadW: 0, laneW: 0,
    playerW: 0, playerH: 0, playerY: 0,
    leftGutter: 0, rightGutter: 0,
  };

  let skyGrad = null;
  let roadGrad = null;
  let shoulderGrad = null;
  let fogGrad = null;
  let nitroGrad = null;
  let city = [];
  let dust = [];
  let citySpan = 1600;
  let speedLines = [];

  const traffic = [];
  const pickups = [];
  const obstacles = [];
  const particles = [];
  const floaters = [];

  const player = {
    x: 0, y: 0, vx: 0, w: 0, h: 0, tilt: 0,
    pal: carById(save.car),
  };

  function computeLayout() {
    const old = {
      roadX: layout.roadX,
      roadW: layout.roadW,
      laneW: layout.laneW,
    };

    layout.roadW = clamp(Math.min(W * 0.76, H * 0.62, 620), 230, 620);
    layout.roadX = (W - layout.roadW) / 2;
    layout.laneW = layout.roadW / 4;
    layout.leftGutter = layout.roadX;
    layout.rightGutter = W - (layout.roadX + layout.roadW);
    layout.playerW = layout.laneW * 0.66;
    layout.playerH = layout.playerW * 1.86;
    layout.playerY = H - Math.max(H * 0.185, layout.playerH * 0.92);

    player.w = layout.playerW;
    player.h = layout.playerH;
    player.y = layout.playerY;

    const remap = (e) => {
      if (old.roadW > 0) {
        const s = layout.laneW / old.laneW;
        e.x = layout.roadX + (e.x - old.roadX) * s;
        e.w *= s;
        e.h *= s;
      }
    };
    if (old.roadW > 0) {
      player.x = layout.roadX + (player.x - old.roadX) * (layout.laneW / old.laneW);
      traffic.forEach(remap);
      pickups.forEach(remap);
      obstacles.forEach(remap);
    }
    player.x = clamp(player.x, layout.roadX + player.w * 0.7, layout.roadX + layout.roadW - player.w * 0.7);
    player.y = layout.playerY;

    buildGradients();
    buildCity();
    buildDust();
    buildSpeedLines();
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    W = Math.max(320, rect.width || window.innerWidth);
    H = Math.max(400, rect.height || window.innerHeight);
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    computeLayout();
    sprites.coin = sprites.coin || makeCoinSprite();
    sprites.nitro = sprites.nitro || makeNitroSprite();
  }

  function buildGradients() {
    skyGrad = ctx.createLinearGradient(0, 0, 0, H);
    skyGrad.addColorStop(0, "#090518");
    skyGrad.addColorStop(0.45, "#070412");
    skyGrad.addColorStop(1, "#04020b");

    roadGrad = ctx.createLinearGradient(layout.roadX, 0, layout.roadX + layout.roadW, 0);
    roadGrad.addColorStop(0, "#08070f");
    roadGrad.addColorStop(0.18, "#121020");
    roadGrad.addColorStop(0.5, "#191628");
    roadGrad.addColorStop(0.82, "#121020");
    roadGrad.addColorStop(1, "#08070f");

    shoulderGrad = ctx.createLinearGradient(layout.roadX - 16, 0, layout.roadX, 0);

    fogGrad = ctx.createLinearGradient(0, 0, 0, H * 0.26);
    fogGrad.addColorStop(0, "rgba(6,4,18,0.96)");
    fogGrad.addColorStop(0.45, "rgba(6,4,18,0.55)");
    fogGrad.addColorStop(1, "rgba(6,4,18,0)");

    nitroGrad = ctx.createRadialGradient(W / 2, H * 0.62, H * 0.1, W / 2, H * 0.62, H * 0.75);
    nitroGrad.addColorStop(0, "rgba(90,220,255,0)");
    nitroGrad.addColorStop(0.6, "rgba(60,160,255,0.06)");
    nitroGrad.addColorStop(1, "rgba(80,40,200,0.22)");
  }

  function buildCity() {
    city = [];
    citySpan = 1700;
    const rows = 11;
    const sides = [
      { x0: 4, w: layout.leftGutter - 18, dir: 1 },
      { x0: layout.roadX + layout.roadW + 14, w: layout.rightGutter - 18, dir: -1 },
    ];
    sides.forEach((side) => {
      if (side.w < 14) return;
      for (let i = 0; i < rows; i++) {
        const bw = rand(side.w * 0.42, side.w * 0.92);
        const bh = rand(70, 250);
        const x = side.x0 + rand(0, Math.max(0, side.w - bw));
        const y = (i * citySpan) / rows + rand(-32, 32);
        city.push({
          x, y, w: bw, h: bh,
          color: pick(["#080714", "#0a0818", "#0c0920", "#070612"]),
          neon: Math.random() < 0.48 ? "rgba(67,243,255," : "rgba(255,46,136,",
          neonA: rand(0.25, 0.7),
          antenna: Math.random() < 0.4,
          lights: Math.random() < 0.65,
        });
      }
    });
  }

  function buildDust() {
    dust = [];
    for (let i = 0; i < 42; i++) {
      dust.push({
        x: rand(0, W),
        y: rand(0, H),
        r: rand(0.5, 1.8),
        a: rand(0.06, 0.28),
        sp: rand(0.07, 0.24),
        col: Math.random() < 0.5 ? "120,230,255" : "190,120,255",
      });
    }
  }

  function buildSpeedLines() {
    speedLines = [];
    for (let i = 0; i < 30; i++) {
      speedLines.push({
        x: rand(0, W),
        y: rand(-H, H),
        len: rand(H * 0.06, H * 0.22),
        v: rand(0.8, 1.8),
        a: rand(0.12, 0.6),
        w: rand(0.6, 1.8),
      });
    }
  }

  /* ----------------------------------------------------------
     Sprites (coins / nitro) rendered once
     ---------------------------------------------------------- */
  const sprites = { coin: null, nitro: null };

  function makeCoinSprite() {
    const s = 128;
    const c = document.createElement("canvas");
    c.width = c.height = s;
    const g = c.getContext("2d");
    const cx = s / 2;
    const glow = g.createRadialGradient(cx, cx, s * 0.06, cx, cx, s * 0.5);
    glow.addColorStop(0, "rgba(255,236,150,0.55)");
    glow.addColorStop(0.4, "rgba(255,190,60,0.16)");
    glow.addColorStop(1, "rgba(255,150,0,0)");
    g.fillStyle = glow;
    g.fillRect(0, 0, s, s);

    const r = s * 0.27;
    const grad = g.createRadialGradient(cx - r * 0.35, cx - r * 0.4, r * 0.1, cx, cx, r);
    grad.addColorStop(0, "#fffbe0");
    grad.addColorStop(0.35, "#ffe26a");
    grad.addColorStop(0.75, "#ffb41e");
    grad.addColorStop(1, "#b86b00");
    g.fillStyle = grad;
    g.beginPath();
    g.arc(cx, cx, r, 0, Math.PI * 2);
    g.fill();

    g.lineWidth = r * 0.12;
    g.strokeStyle = "rgba(255,245,190,0.9)";
    g.beginPath();
    g.arc(cx, cx, r * 0.78, 0, Math.PI * 2);
    g.stroke();

    g.strokeStyle = "rgba(140,74,0,0.55)";
    g.lineWidth = r * 0.09;
    g.beginPath();
    g.arc(cx, cx, r * 0.58, 0, Math.PI * 2);
    g.stroke();

    g.fillStyle = "rgba(120,64,0,0.85)";
    g.beginPath();
    g.moveTo(cx, cx - r * 0.4);
    g.lineTo(cx + r * 0.32, cx);
    g.lineTo(cx, cx + r * 0.42);
    g.lineTo(cx - r * 0.32, cx);
    g.closePath();
    g.fill();

    g.fillStyle = "rgba(255,250,210,0.75)";
    g.beginPath();
    g.ellipse(cx - r * 0.28, cx - r * 0.32, r * 0.22, r * 0.12, -0.6, 0, Math.PI * 2);
    g.fill();
    return c;
  }

  function makeNitroSprite() {
    const s = 140;
    const c = document.createElement("canvas");
    c.width = c.height = s;
    const g = c.getContext("2d");
    const cx = s / 2;
    const glow = g.createRadialGradient(cx, cx, s * 0.05, cx, cx, s * 0.5);
    glow.addColorStop(0, "rgba(160,245,255,0.6)");
    glow.addColorStop(0.35, "rgba(60,190,255,0.25)");
    glow.addColorStop(1, "rgba(20,80,255,0)");
    g.fillStyle = glow;
    g.fillRect(0, 0, s, s);

    const r = s * 0.25;
    g.save();
    g.translate(cx, cx);
    g.rotate(Math.PI / 4);
    const grad = g.createLinearGradient(-r, -r, r, r);
    grad.addColorStop(0, "#d8fdff");
    grad.addColorStop(0.4, "#49d9ff");
    grad.addColorStop(1, "#1a5cff");
    g.fillStyle = grad;
    rr(g, -r * 0.72, -r * 0.72, r * 1.44, r * 1.44, r * 0.3);
    g.fill();
    g.strokeStyle = "rgba(230,255,255,0.9)";
    g.lineWidth = s * 0.014;
    g.stroke();
    g.restore();

    g.fillStyle = "rgba(255,255,255,0.95)";
    g.beginPath();
    g.moveTo(cx + r * 0.16, cx - r * 0.8);
    g.lineTo(cx - r * 0.36, cx + r * 0.08);
    g.lineTo(cx - r * 0.02, cx + r * 0.08);
    g.lineTo(cx - r * 0.18, cx + r * 0.82);
    g.lineTo(cx + r * 0.38, cx - r * 0.06);
    g.lineTo(cx + r * 0.02, cx - r * 0.06);
    g.closePath();
    g.fill();
    return c;
  }

  /* ----------------------------------------------------------
     Game state
     ---------------------------------------------------------- */
  const DURATION = 60;

  const state = {
    mode: "menu", // menu | playing | paused | over
    timeLeft: DURATION,
    elapsed: 0,
    score: 0,
    distanceScore: 0,
    distance: 0,
    coins: 0,
    nearMisses: 0,
    topSpeed: 0,
    lives: 3,
    best: save.best,
    combo: 0,
    comboTimer: 0,
    multiplier: 1,
    nitro: 0,
    boostTime: 0,
    invuln: 0,
    crashSlow: 0,
    shake: 0,
    flash: 0,
    boostFlash: 0,
    scroll: 0,
    scrollSpeed: 0,
    speedKmh: 180,
    overReason: "time",
    newBest: false,
    started: false,
    hudAccum: 0,
    lastTick: 61,
    overTimer: null,
  };

  const MAX_NITRO = 3;
  const COMBO_WINDOW = 2.8;

  let spawnTimer = 0;
  let coinTimer = 0;
  let nitroTimer = 0;
  let lastSafeLane = 1;

  /* ----------------------------------------------------------
     Garage / menu
     ---------------------------------------------------------- */
  function buildCarPicker() {
    ui.carPicker.innerHTML = "";
    CARS.forEach((car) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "car-card" + (car.id === save.car ? " selected" : "");
      btn.dataset.id = car.id;
      btn.style.setProperty("--card-accent", car.main);
      btn.style.setProperty("--card-glow", car.glow);
      btn.setAttribute("aria-label", `Select ${car.name}`);
      btn.innerHTML = `<canvas width="192" height="264" aria-hidden="true"></canvas>
        <span class="car-name">${car.name}</span>
        <span class="car-tag">${car.tag}</span>`;

      const c = btn.querySelector("canvas");
      drawCarPreview(c, car);

      btn.addEventListener("click", () => {
        save.car = car.id;
        player.pal = car;
        persist();
        audio.ensure();
        audio.uiBlip();
        ui.carPicker.querySelectorAll(".car-card").forEach((el) => {
          el.classList.toggle("selected", el.dataset.id === car.id);
        });
        drawCarPreview(c, car);
      });
      ui.carPicker.appendChild(btn);
    });
  }

  function drawCarPreview(cv, car) {
    const g = cv.getContext("2d");
    const w = 90;
    const h = 150;
    const scale = Math.min(cv.width / (w + 30), cv.height / (h + 24));
    g.setTransform(scale, 0, 0, scale, cv.width / 2, cv.height / 2 - 6);
    g.clearRect(-cv.width, -cv.height, cv.width * 2, cv.height * 2);
    const glow = g.createRadialGradient(0, 10, 4, 0, 10, w * 0.95);
    glow.addColorStop(0, car.glow);
    glow.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = glow;
    g.beginPath();
    g.ellipse(0, 10, w * 0.95, h * 0.5, 0, 0, Math.PI * 2);
    g.fill();
    drawCarShape(g, w, h, car, { t: 0.6, boost: false, trim: car.trim });
  }

  function buildHud() {
    ui.lives.innerHTML = "";
    for (let i = 0; i < 3; i++) {
      const s = document.createElement("span");
      s.className = "life";
      ui.lives.appendChild(s);
    }
    ui.nitroPips.innerHTML = "";
    for (let i = 0; i < MAX_NITRO; i++) {
      const s = document.createElement("span");
      s.className = "pip";
      ui.nitroPips.appendChild(s);
    }
  }

  function setHidden(el, hidden) {
    el.classList.toggle("hidden", hidden);
  }

  function updateMenuBest() {
    state.best = Math.max(state.best, save.best);
    ui.menuBest.textContent = fmt(state.best);
  }

  function showMenu() {
    state.mode = "menu";
    clearTimeout(state.overTimer);
    setHidden(ui.menu, false);
    setHidden(ui.gameover, true);
    setHidden(ui.paused, true);
    setHidden(ui.hud, true);
    setHidden(ui.touch, true);
    shell.classList.remove("boosting");
    audio.stopEngine();
    resetWorld();
    updateMenuBest();
    drawCarPreview(
      ui.carPicker.querySelector(".selected canvas") || ui.carPicker.querySelector("canvas"),
      carById(save.car)
    );
  }

  function resetWorld() {
    traffic.length = 0;
    pickups.length = 0;
    obstacles.length = 0;
    particles.length = 0;
    floaters.length = 0;
    player.x = layout.roadX + layout.roadW / 2;
    player.vx = 0;
    player.tilt = 0;
    player.pal = carById(save.car);
    state.timeLeft = DURATION;
    state.elapsed = 0;
    state.score = 0;
    state.distanceScore = 0;
    state.distance = 0;
    state.coins = 0;
    state.nearMisses = 0;
    state.topSpeed = 0;
    state.lives = 3;
    state.combo = 0;
    state.comboTimer = 0;
    state.multiplier = 1;
    state.nitro = 1;
    state.boostTime = 0;
    state.invuln = 0;
    state.crashSlow = 0;
    state.shake = 0;
    state.flash = 0;
    state.boostFlash = 0;
    state.scrollSpeed = 0;
    state.speedKmh = 180;
    state.started = false;
    state.newBest = false;
    state.overReason = "time";
    state.lastTick = 61;
    state.hudAccum = 1;
    spawnTimer = 0.9;
    coinTimer = 0.5;
    nitroTimer = 5.5;
    lastSafeLane = 1;
    dragging.active = false;
    touchSteer = 0;
    updateHud(true);
  }

  function startGame() {
    clearTimeout(state.overTimer);
    audio.ensure();
    resetWorld();
    player.pal = carById(save.car);
    state.mode = "playing";
    setHidden(ui.menu, true);
    setHidden(ui.gameover, true);
    setHidden(ui.paused, true);
    setHidden(ui.hud, false);
    setHidden(ui.touch, !isTouch);
    audio.startEngine();
    audio.go();
    addFloater("GO!", W / 2, H * 0.45, "#8ff6ff", 34, 1.1);
    updateHud(true);
  }

  function pauseGame() {
    if (state.mode !== "playing") return;
    state.mode = "paused";
    setHidden(ui.paused, false);
    setHidden(ui.touch, true);
    audio.stopEngine();
  }

  function resumeGame() {
    if (state.mode !== "paused") return;
    state.mode = "playing";
    setHidden(ui.paused, true);
    setHidden(ui.touch, !isTouch);
    audio.startEngine();
  }

  function finishRun(reason) {
    if (state.mode === "over" || state.mode === "menu") return;
    state.mode = "over";
    state.overReason = reason;
    state.newBest = state.score > state.best;
    if (state.newBest) {
      state.best = state.score;
      save.best = state.best;
      persist();
    } else {
      state.best = Math.max(state.best, save.best);
    }
    audio.stopEngine();
    shell.classList.remove("boosting");
    setHidden(ui.touch, true);
    updateMenuBest();
    state.overTimer = setTimeout(showGameOver, reason === "wreck" ? 900 : 550);
  }

  function showGameOver() {
    ui.overEyebrow.textContent = state.overReason === "wreck" ? "MACHINE DESTROYED" : "TIMER EXPIRED";
    ui.overTitle.textContent = state.overReason === "wreck" ? "RUN ENDED" : "TIME'S UP";
    ui.finalScore.textContent = fmt(state.score);
    ui.statDistance.textContent = fmtDistance(state.distance);
    ui.statCoins.textContent = fmt(state.coins);
    ui.statNear.textContent = fmt(state.nearMisses);
    ui.statSpeed.textContent = `${Math.round(state.topSpeed)} KM/H`;
    ui.overBest.textContent = fmt(state.best);
    setHidden(ui.newBest, !state.newBest);
    setHidden(ui.gameover, false);
    setHidden(ui.hud, false);
    audio.uiBlip();
  }

  function fmtDistance(m) {
    if (m >= 1000) return `${(m / 1000).toFixed(2)} km`;
    return `${Math.floor(m)} m`;
  }

  /* ----------------------------------------------------------
     Input
     ---------------------------------------------------------- */
  const keys = new Set();
  let touchSteer = 0; // -1 / 0 / 1
  const dragging = { active: false, x: 0 };

  function steerDir() {
    let d = 0;
    if (keys.has("ArrowLeft") || keys.has("a") || keys.has("A")) d -= 1;
    if (keys.has("ArrowRight") || keys.has("d") || keys.has("D")) d += 1;
    if (d === 0) d = touchSteer;
    return d;
  }

  function activateNitro() {
    if (state.mode !== "playing") return;
    if (state.nitro <= 0 || state.boostTime > 0 || state.crashSlow > 0) return;
    state.nitro -= 1;
    state.boostTime = 2.35;
    state.boostFlash = 1;
    state.shake = Math.max(state.shake, 0.18);
    audio.nitro();
    shell.classList.add("boosting");
    spawnNitroBurst();
    addFloater("NITRO!", player.x, player.y - player.h * 0.8, "#7ff5ff", 20, 0.9);
    updateHud(true);
  }

  window.addEventListener("keydown", (e) => {
    const k = e.key;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " ", "Spacebar"].includes(k)) e.preventDefault();

    if (k === " " || k === "Spacebar") {
      if (state.mode === "playing") {
        activateNitro();
      } else if (state.mode === "menu") {
        startGame();
      } else if (state.mode === "over" && !ui.gameover.classList.contains("hidden")) {
        startGame();
      }
      return;
    }

    if (k === "Enter") {
      if (state.mode === "menu") startGame();
      else if (state.mode === "over" && !ui.gameover.classList.contains("hidden")) startGame();
      return;
    }

    if (k === "p" || k === "P" || k === "Escape") {
      if (state.mode === "playing") pauseGame();
      else if (state.mode === "paused") resumeGame();
      return;
    }

    keys.add(k);
  });

  window.addEventListener("keyup", (e) => keys.delete(e.key));
  window.addEventListener("blur", () => {
    keys.clear();
    touchSteer = 0;
    dragging.active = false;
    if (state.mode === "playing") pauseGame();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state.mode === "playing") pauseGame();
  });

  canvas.addEventListener("pointerdown", (e) => {
    if (state.mode !== "playing") return;
    dragging.active = true;
    dragging.x = e.clientX - canvas.getBoundingClientRect().left;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!dragging.active) return;
    dragging.x = e.clientX - canvas.getBoundingClientRect().left;
  });
  const endDrag = () => { dragging.active = false; };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("pointerleave", endDrag);
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  function holdButton(el, onDown, onUp) {
    const down = (e) => {
      e.preventDefault();
      audio.ensure();
      el.classList.add("down");
      onDown();
    };
    const up = (e) => {
      if (e) e.preventDefault();
      el.classList.remove("down");
      onUp();
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("pointerleave", up);
    el.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  holdButton(ui.btnLeft, () => { touchSteer = -1; }, () => { if (touchSteer === -1) touchSteer = 0; });
  holdButton(ui.btnRight, () => { touchSteer = 1; }, () => { if (touchSteer === 1) touchSteer = 0; });
  ui.btnNitro.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    audio.ensure();
    activateNitro();
  });
  ui.btnNitro.addEventListener("contextmenu", (e) => e.preventDefault());

  ui.startBtn.addEventListener("click", () => { audio.ensure(); audio.uiBlip(); startGame(); });
  ui.replayBtn.addEventListener("click", () => { audio.ensure(); audio.uiBlip(); startGame(); });
  ui.menuBtn.addEventListener("click", () => { audio.uiBlip(); showMenu(); });
  ui.resumeBtn.addEventListener("click", () => { audio.uiBlip(); resumeGame(); });
  ui.restartBtn.addEventListener("click", () => { audio.uiBlip(); startGame(); });
  ui.quitBtn.addEventListener("click", () => { audio.uiBlip(); showMenu(); });
  ui.pauseBtn.addEventListener("click", () => { audio.uiBlip(); pauseGame(); });
  ui.muteBtn.addEventListener("click", () => {
    save.muted = !save.muted;
    audio.setMuted(save.muted);
    document.body.classList.toggle("muted", save.muted);
    persist();
    if (!save.muted) { audio.ensure(); audio.uiBlip(); }
  });

  /* ----------------------------------------------------------
     Spawning
     ---------------------------------------------------------- */
  const TRAFFIC_PALETTES = [
    { body: "#2a3550", roof: "#3d4d70", trim: "#57d7ff", glow: "rgba(87,215,255,0.55)" },
    { body: "#4d1d33", roof: "#6b2a47", trim: "#ff5a9e", glow: "rgba(255,90,158,0.55)" },
    { body: "#173b35", roof: "#1f554b", trim: "#42ffc6", glow: "rgba(66,255,198,0.5)" },
    { body: "#443514", roof: "#5e4a1e", trim: "#ffcf5c", glow: "rgba(255,207,92,0.5)" },
    { body: "#332049", roof: "#472c63", trim: "#b47bff", glow: "rgba(180,123,255,0.55)" },
    { body: "#1d2742", roof: "#2a3a60", trim: "#7fa8ff", glow: "rgba(127,168,255,0.5)" },
  ];

  const laneX = (lane) => layout.roadX + (lane + 0.5) * layout.laneW;

  function trafficInLane(lane, maxY = Infinity) {
    return traffic.some((e) => e.lane === lane && e.y < maxY);
  }
  function obstacleInLane(lane, maxY = Infinity) {
    return obstacles.some((e) => e.lane === lane && e.y < maxY);
  }
  function laneClear(lane) {
    return !trafficInLane(lane) && !obstacleInLane(lane);
  }

  function spawnTraffic(lane, y) {
    const laneW = layout.laneW;
    const kind = pick(["sedan", "sedan", "sport", "sport", "van", "truck"]);
    const wf = kind === "truck" ? 0.7 : kind === "van" ? 0.64 : kind === "sport" ? 0.56 : 0.6;
    const w = laneW * wf;
    const h = w * (kind === "truck" ? 1.8 : kind === "van" ? 2.0 : rand(1.78, 1.96));
    const e = {
      kind,
      lane,
      x: laneX(lane),
      y: y == null ? -h - rand(16, 90) : y,
      w,
      h,
      vy: rand(0.6, 0.66),
      pal: pick(TRAFFIC_PALETTES),
      passed: false,
      wobble: rand(0, Math.PI * 2),
    };
    traffic.push(e);
    return e;
  }

  function spawnObstacle(lane, y) {
    const laneW = layout.laneW;
    const w = laneW * 0.82;
    const h = Math.max(24, laneW * 0.3);
    const e = {
      lane,
      x: laneX(lane),
      y: y == null ? -h - rand(10, 70) : y,
      w,
      h,
      phase: rand(0, Math.PI * 2),
    };
    obstacles.push(e);
    return e;
  }

  function spawnCoin(x, y, phase) {
    pickups.push({
      type: "coin",
      x,
      y,
      r: layout.laneW * 0.17,
      phase: phase || rand(0, Math.PI * 2),
      taken: false,
    });
  }

  function spawnCoinRun() {
    let lane = freeLane();
    if (lane == null) return;
    const drift = Math.random() < 0.28 ? (Math.random() < 0.5 ? -1 : 1) : 0;
    const lane2 = clamp(lane + drift, 0, 3);
    const count = randInt(3, 5);
    const spacing = layout.laneW * rand(0.9, 1.12);
    const startY = -spacing * count - rand(0, 50);
    for (let i = 0; i < count; i++) {
      const t = count > 1 ? i / (count - 1) : 0;
      spawnCoin(lerp(laneX(lane), laneX(lane2), t), startY + i * spacing, i * 0.8);
    }
  }

  function spawnNitroPickup() {
    const lane = freeLane();
    if (lane == null) return;
    pickups.push({
      type: "nitro",
      x: laneX(lane),
      y: -layout.laneW - rand(10, 70),
      r: layout.laneW * 0.25,
      phase: rand(0, Math.PI * 2),
      taken: false,
    });
  }

  function freeLane() {
    const candidates = [0, 1, 2, 3].filter(laneClear);
    if (candidates.length) return pick(candidates);
    if (Math.random() < 0.25) return randInt(0, 3);
    return null;
  }

  function spawnWave() {
    const lanes = [0, 1, 2, 3];
    const progress = clamp(state.elapsed / DURATION, 0, 1);
    const playerLane = clamp(
      Math.floor((player.x - layout.roadX) / layout.laneW),
      0,
      3
    );

    // Keep the escape lane near the player's racing line so waves never
    // become impossible to dodge. The rest of the lane choice stays random.
    let safe;
    const roll = Math.random();
    if (roll < 0.45) safe = clamp(playerLane + randInt(-1, 1), 0, 3);
    else if (roll < 0.8) safe = clamp(lastSafeLane + randInt(-1, 1), 0, 3);
    else safe = randInt(0, 3);

    const others = lanes.filter((l) => l !== safe);
    for (let i = others.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      [others[i], others[j]] = [others[j], others[i]];
    }

    let blockCount = Math.random() < 0.45 ? 1 : 2;
    if (progress > 0.7 && Math.abs(safe - playerLane) <= 1 && Math.random() < 0.18) {
      blockCount = 3;
    }
    if (progress < 0.22) blockCount = 1;

    lastSafeLane = safe;

    let spawned = 0;
    for (let i = 0; i < others.length && spawned < blockCount; i++) {
      const lane = others[i];
      const obstacle = Math.random() < (progress > 0.55 ? 0.34 : 0.22);
      if (obstacle) {
        if (trafficInLane(lane) || obstacleInLane(lane, H * 0.32)) continue;
        spawnObstacle(lane);
      } else {
        if (obstacleInLane(lane) || trafficInLane(lane, H * 0.34)) continue;
        spawnTraffic(lane, -layout.laneW * rand(0.4, 1.2));
      }
      spawned++;
    }
  }

  /* ----------------------------------------------------------
     Scoring helpers
     ---------------------------------------------------------- */
  function bumpCombo() {
    state.combo += 1;
    state.comboTimer = COMBO_WINDOW;
    state.multiplier = Math.min(5, 1 + Math.floor(state.combo / 5));
  }

  function awardNearMiss(e) {
    state.nearMisses += 1;
    bumpCombo();
    const pts = 15 * state.multiplier;
    state.score += pts;
    addFloater(`+${pts}`, clamp(e.x, 60, W - 60), player.y - player.h * 0.55, "#ffd166", 15, 0.75);
    addFloater("NEAR MISS", clamp(e.x, 70, W - 70), player.y - player.h * 0.55 - 20, "rgba(255,209,102,0.7)", 9, 0.75);
    spawnSparkBurst(e.x, player.y, 6, "#ffd166", 0.6);
    state.shake = Math.max(state.shake, 0.12);
    audio.nearMiss();
  }

  function collectPickup(p) {
    p.taken = true;
    if (p.type === "coin") {
      state.coins += 1;
      bumpCombo();
      const pts = 10 * state.multiplier;
      state.score += pts;
      addFloater(`+${pts}`, p.x, p.y - 10, "#ffe27a", 15, 0.7);
      spawnSparkBurst(p.x, p.y, 9, "#ffd166", 0.85);
      audio.coin();
    } else {
      if (state.nitro < MAX_NITRO) {
        state.nitro += 1;
        addFloater("NITRO +1", p.x, p.y - 12, "#7ff5ff", 15, 0.9);
      } else {
        state.score += 20;
        addFloater("+20", p.x, p.y - 12, "#7ff5ff", 15, 0.8);
      }
      spawnSparkBurst(p.x, p.y, 16, "#7ff5ff", 1.2);
      audio.powerup();
    }
    updateHud(true);
  }

  function registerCrash(e) {
    if (state.invuln > 0 || state.crashSlow > 0.5) return false;
    state.lives -= 1;
    state.shake = 1;
    state.flash = 1;
    state.crashSlow = 0.95;
    state.invuln = 2.3;
    state.combo = 0;
    state.comboTimer = 0;
    state.multiplier = 1;
    state.boostTime = 0;
    shell.classList.remove("boosting");
    explode(e.x, e.y, e.w, e.h);
    audio.crash();
    addFloater("CRASH!", player.x, player.y - player.h * 0.8, "#ff5b8a", 22, 1);

    // Invulnerability gives the player a clean window to recover; no array
    // surgery here, so the collision loops stay predictable.
    updateHud(true);
    if (state.lives <= 0) {
      finishRun("wreck");
      return false;
    }
    return true;
  }

  /* ----------------------------------------------------------
     Player + entity updates
     ---------------------------------------------------------- */
  function updatePlayer(dt) {
    const maxV = layout.roadW * 1.6;
    const boosting = state.boostTime > 0;
    let targetV;

    if (dragging.active) {
      const dx = dragging.x - player.x;
      targetV = clamp(dx * 9, -maxV, maxV);
    } else {
      targetV = steerDir() * maxV * (boosting ? 1.12 : 1);
    }

    const k = dragging.active ? 16 : 13;
    player.vx = lerp(player.vx, targetV, 1 - Math.exp(-dt * k));
    player.x += player.vx * dt;

    const minX = layout.roadX + player.w * 0.58;
    const maxX = layout.roadX + layout.roadW - player.w * 0.58;
    if (player.x < minX) {
      player.x = minX;
      player.vx = Math.max(0, player.vx * 0.15);
    } else if (player.x > maxX) {
      player.x = maxX;
      player.vx = Math.min(0, player.vx * 0.15);
    }
    player.tilt = lerp(player.tilt, clamp(player.vx / maxV, -1, 1) * 0.16, 1 - Math.exp(-dt * 11));

    if (boosting && Math.random() < 0.85) {
      spawnBoostParticle();
    }
  }

  function rectOverlap(x1, y1, w1, h1, x2, y2, w2, h2) {
    return Math.abs(x1 - x2) * 2 < w1 + w2 && Math.abs(y1 - y2) * 2 < h1 + h2;
  }

  function updateEntities(dt, scroll) {
    const phW = player.w * 0.66;
    const phH = player.h * 0.8;

    for (let i = traffic.length - 1; i >= 0; i--) {
      const e = traffic[i];
      e.y += scroll * e.vy * dt;
      if (e.y - e.h * 0.6 > H + 60) {
        traffic.splice(i, 1);
        continue;
      }
      const gap = Math.abs(e.x - player.x) - (e.w * 0.42 + phW * 0.5);
      if (!e.passed && e.y > player.y + player.h * 0.18) {
        e.passed = true;
        if (gap > 1 && gap < layout.laneW * 0.4) awardNearMiss(e);
      }
      if (state.invuln <= 0 && rectOverlap(player.x, player.y, phW, phH, e.x, e.y, e.w * 0.82, e.h * 0.9)) {
        const alive = registerCrash(e);
        traffic.splice(i, 1);
        if (!alive) return;
      }
    }

    for (let i = obstacles.length - 1; i >= 0; i--) {
      const e = obstacles[i];
      e.y += scroll * dt;
      if (e.y - e.h > H + 60) {
        obstacles.splice(i, 1);
        continue;
      }
      if (state.invuln <= 0 && rectOverlap(player.x, player.y, phW, phH, e.x, e.y, e.w * 0.9, e.h * 0.86)) {
        const alive = registerCrash(e);
        obstacles.splice(i, 1);
        if (!alive) return;
      }
    }

    for (let i = pickups.length - 1; i >= 0; i--) {
      const p = pickups[i];
      p.y += scroll * dt;
      p.x += player.vx * dt * 0.05;
      if (p.y - p.r > H + 80) {
        pickups.splice(i, 1);
        continue;
      }
      if (!p.taken && rectOverlap(player.x, player.y, player.w * 0.7, player.h * 0.68, p.x, p.y, p.r * 1.5, p.r * 1.5)) {
        collectPickup(p);
        pickups.splice(i, 1);
      }
    }
  }

  /* ----------------------------------------------------------
     Particles + floating text
     ---------------------------------------------------------- */
  const MAX_PARTICLES = 340;

  function addParticle(p) {
    if (particles.length >= MAX_PARTICLES) particles.shift();
    p.max = p.life;
    particles.push(p);
  }

  function spawnSparkBurst(x, y, count, color, spread = 1) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(40, 260) * spread;
      addParticle({
        kind: "spark",
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 30,
        size: rand(1.4, 3.6) * spread,
        life: rand(0.28, 0.72),
        drag: 2.4,
        color,
      });
    }
  }

  function explode(x, y, w, h) {
    addParticle({
      kind: "ring",
      x, y,
      r: 8,
      vr: Math.max(w, h) * 3.2,
      life: 0.55,
      width: 5,
      color: "#ffb44d",
    });
    addParticle({
      kind: "ring",
      x, y,
      r: 4,
      vr: Math.max(w, h) * 2.1,
      life: 0.4,
      width: 2.5,
      color: "#fff3c4",
    });
    const colors = ["#ffdf7a", "#ff9d2e", "#ff4d6d", "#fff4d0", "#ff6ee0"];
    for (let i = 0; i < 34; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(60, 520);
      addParticle({
        kind: "spark",
        x: x + rand(-w * 0.3, w * 0.3),
        y: y + rand(-h * 0.3, h * 0.3),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: rand(1.6, 5),
        life: rand(0.35, 1.1),
        drag: 1.6,
        color: pick(colors),
      });
    }
    for (let i = 0; i < 10; i++) {
      addParticle({
        kind: "smoke",
        x: x + rand(-w * 0.4, w * 0.4),
        y: y + rand(-h * 0.4, h * 0.4),
        vx: rand(-60, 60),
        vy: rand(-90, 20),
        size: rand(6, 18),
        life: rand(0.5, 1.2),
        drag: 1.4,
        color: "rgba(50,40,70,",
      });
    }
  }

  function poof(x, y, w, h) {
    for (let i = 0; i < 8; i++) {
      addParticle({
        kind: "smoke",
        x: x + rand(-w * 0.4, w * 0.4),
        y: y + rand(-h * 0.4, h * 0.4),
        vx: rand(-40, 40),
        vy: rand(-70, 30),
        size: rand(4, 12),
        life: rand(0.3, 0.7),
        drag: 1.8,
        color: "rgba(60,55,85,",
      });
    }
  }

  function spawnBoostParticle() {
    const a = player.tilt;
    const backY = player.y + player.h * 0.44;
    const off = rand(-0.17, 0.17) * player.w;
    addParticle({
      kind: "spark",
      x: player.x + off + Math.sin(a) * player.h * 0.1,
      y: backY,
      vx: rand(-30, 30) - player.vx * 0.15,
      vy: rand(180, 420),
      size: rand(2, 5.5),
      life: rand(0.18, 0.42),
      drag: 1.2,
      color: Math.random() < 0.5 ? "#9ff6ff" : "#3f8bff",
    });
  }

  function spawnNitroBurst() {
    for (let i = 0; i < 22; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(60, 300);
      addParticle({
        kind: "spark",
        x: player.x + rand(-player.w * 0.5, player.w * 0.5),
        y: player.y + rand(-player.h * 0.4, player.h * 0.4),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: rand(1.5, 4.2),
        life: rand(0.25, 0.6),
        drag: 2,
        color: pick(["#a8fbff", "#4fd8ff", "#9b7bff"]),
      });
    }
    addParticle({
      kind: "ring",
      x: player.x,
      y: player.y,
      r: player.w * 0.5,
      vr: player.w * 5,
      life: 0.4,
      width: 3,
      color: "#7ff5ff",
    });
  }

  function addFloater(text, x, y, color, size, life) {
    if (floaters.length > 24) floaters.shift();
    floaters.push({ text, x, y, color, size, life, max: life });
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const d = Math.exp(-p.drag * dt);
      p.vx *= d;
      p.vy *= d;
      if (p.kind === "ring") {
        p.r += p.vr * dt;
        p.vr *= Math.exp(-2.2 * dt);
      }
      if (p.kind === "smoke") p.size += dt * 14;
    }
  }

  function updateFloaters(dt) {
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      f.life -= dt;
      f.y -= 46 * dt;
      if (f.life <= 0) floaters.splice(i, 1);
    }
  }

  function updateShake(dt) {
    state.shake *= Math.exp(-5.5 * dt);
    if (state.shake < 0.002) state.shake = 0;
    state.flash = Math.max(0, state.flash - dt * 2.4);
    state.boostFlash = Math.max(0, state.boostFlash - dt * 1.8);
  }

  /* ----------------------------------------------------------
     Main update
     ---------------------------------------------------------- */
  function updateSpawner(dt, progress) {
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnWave();
      spawnTimer = lerp(1.15, 0.6, progress) * rand(0.85, 1.2) * (state.boostTime > 0 ? 0.92 : 1);
    }
    coinTimer -= dt;
    if (coinTimer <= 0) {
      spawnCoinRun();
      coinTimer = rand(1.8, 3.1);
    }
    nitroTimer -= dt;
    if (nitroTimer <= 0) {
      spawnNitroPickup();
      nitroTimer = rand(8.5, 13);
    }
  }

  function updatePlaying(dt) {
    state.elapsed += dt;
    state.timeLeft = Math.max(0, DURATION - state.elapsed);
    const progress = clamp(state.elapsed / DURATION, 0, 1);
    const boosting = state.boostTime > 0;

    if (boosting) {
      state.boostTime = Math.max(0, state.boostTime - dt);
      if (state.boostTime <= 0) shell.classList.remove("boosting");
    }
    if (state.crashSlow > 0) state.crashSlow = Math.max(0, state.crashSlow - dt);
    if (state.invuln > 0) state.invuln = Math.max(0, state.invuln - dt);

    const base = H * (0.47 + 0.35 * smooth(progress));
    let scroll = base * (boosting ? 1.52 : 1);
    if (state.crashSlow > 0) scroll *= 0.5;
    state.scrollSpeed = scroll;
    state.scroll += scroll * dt;

    const kmh = Math.round(178 + progress * 222 + (boosting ? 135 : 0) - (state.crashSlow > 0 ? 75 : 0));
    state.speedKmh = kmh;
    state.topSpeed = Math.max(state.topSpeed, kmh);

    state.distance += (kmh * dt) / 3.6;
    const ds = Math.floor(state.distance / 10);
    if (ds > state.distanceScore) {
      state.score += ds - state.distanceScore;
      state.distanceScore = ds;
    }

    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.comboTimer = 0;
        state.combo = 0;
        state.multiplier = 1;
      } else {
        state.multiplier = Math.min(5, 1 + Math.floor(state.combo / 5));
      }
    }

    updatePlayer(dt);
    updateSpawner(dt, progress);
    updateEntities(dt, scroll);
    if (state.mode !== "playing") return;

    audio.updateEngine(clamp(kmh / 430, 0, 1), boosting);

    if (state.timeLeft <= 10 && state.timeLeft > 0) {
      const s = Math.ceil(state.timeLeft);
      if (s !== state.lastTick) {
        state.lastTick = s;
        audio.tick();
      }
    }

    if (state.timeLeft <= 0) finishRun("time");
  }

  function update(dt) {
    time += dt;
    updateShake(dt);

    if (state.mode === "menu") {
      state.scroll += H * 0.3 * dt;
      player.tilt = Math.sin(time * 0.9) * 0.02;
      updateParticles(dt);
      updateFloaters(dt);
      return;
    }

    if (state.mode === "paused") return;

    if (state.mode === "over") {
      state.scroll += state.scrollSpeed * 0.12 * dt;
      updateParticles(dt);
      updateFloaters(dt);
      return;
    }

    updatePlaying(dt);
    updateParticles(dt);
    updateFloaters(dt);

    state.hudAccum += dt;
    if (state.hudAccum > 0.08) {
      state.hudAccum = 0;
      updateHud();
    }
  }

  /* ----------------------------------------------------------
     Background — city, grid, dust
     ---------------------------------------------------------- */
  function drawBackground() {
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, H);

    // neon glow bleeding up from the highway
    const glow = ctx.createRadialGradient(W / 2, H * 0.02, 10, W / 2, H * 0.02, H * 0.55);
    glow.addColorStop(0, "rgba(90,60,200,0.28)");
    glow.addColorStop(0.45, "rgba(30,90,170,0.1)");
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H * 0.7);

    // faint city grid
    const gs = Math.max(52, W / 18);
    const offY = mod(state.scroll * 0.12, gs);
    ctx.strokeStyle = "rgba(80,70,170,0.10)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= W; x += gs) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
    }
    for (let y = offY; y <= H; y += gs) {
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
    }
    ctx.stroke();

    // drifting city dust
    for (let i = 0; i < dust.length; i++) {
      const d = dust[i];
      const y = mod(d.y + state.scroll * d.sp, H);
      ctx.fillStyle = `rgba(${d.col},${d.a})`;
      ctx.beginPath();
      ctx.arc(d.x, y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCity() {
    const off = state.scroll * 0.28;
    for (let i = 0; i < city.length; i++) {
      const b = city[i];
      const y = mod(b.y + off, citySpan) - 170;
      if (y > H + 280 || y + b.h < -280) continue;

      ctx.fillStyle = b.color;
      rr(ctx, b.x, y, b.w, b.h, 5);
      ctx.fill();
      ctx.strokeStyle = "rgba(120,170,255,0.055)";
      ctx.lineWidth = 1;
      ctx.stroke();

      if (b.w > 24 && b.h > 50) {
        ctx.strokeStyle = "rgba(255,255,255,0.035)";
        rr(ctx, b.x + b.w * 0.14, y + b.h * 0.12, b.w * 0.72, b.h * 0.55, 3);
        ctx.stroke();
      }

      const edgeX = b.x < W / 2 ? b.x + b.w - 1 : b.x + 1;
      ctx.strokeStyle = b.neon + (b.neonA * 0.14) + ")";
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(edgeX, y + 6);
      ctx.lineTo(edgeX, y + b.h - 6);
      ctx.stroke();
      ctx.strokeStyle = b.neon + (b.neonA * 0.8) + ")";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      if (b.w > 30) {
        const n = Math.min(8, Math.floor(b.w / 15));
        for (let k = 0; k < n; k++) {
          const fx = Math.sin((b.x + b.y) * 0.017 + k * 12.9) * 0.5 + 0.5;
          const fy = Math.sin((b.x - b.y) * 0.013 + k * 7.3) * 0.5 + 0.5;
          ctx.fillStyle = k % 3 === 0 ? "rgba(255,110,170,0.22)" : "rgba(100,220,255,0.18)";
          ctx.fillRect(b.x + 5 + fx * (b.w - 12), y + 6 + fy * (b.h - 16), 3, 4);
        }
      }

      if (b.antenna) {
        const ax = b.x + b.w * 0.72;
        const ay = y + b.h * 0.28;
        ctx.fillStyle = "rgba(255,70,120,0.6)";
        ctx.beginPath();
        ctx.arc(ax, ay, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,70,120,0.16)";
        ctx.beginPath();
        ctx.arc(ax, ay, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /* ----------------------------------------------------------
     Road
     ---------------------------------------------------------- */
  function drawRoad() {
    const { roadX, roadW } = layout;

    // shoulders
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fillRect(roadX - 14, 0, 14, H);
    ctx.fillRect(roadX + roadW, 0, 14, H);

    // asphalt
    ctx.fillStyle = roadGrad;
    ctx.fillRect(roadX, 0, roadW, H);

    // subtle scan stripes across the asphalt
    const sheenY = mod(state.scroll * 1.35, H * 0.5);
    const sheen = ctx.createLinearGradient(0, sheenY - H * 0.12, 0, sheenY + H * 0.12);
    sheen.addColorStop(0, "rgba(120,200,255,0)");
    sheen.addColorStop(0.5, "rgba(140,210,255,0.035)");
    sheen.addColorStop(1, "rgba(120,200,255,0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(roadX, sheenY - H * 0.12, roadW, H * 0.24);

    // lane dashes
    const period = Math.max(70, H * 0.12);
    const dash = Math.max(30, H * 0.055);
    const off = mod(state.scroll, period);
    for (let lane = 1; lane < 4; lane++) {
      const x = roadX + lane * layout.laneW;
      ctx.fillStyle = "rgba(110,235,255,0.09)";
      for (let y = -period + off; y < H + period; y += period) {
        ctx.fillRect(x - 3.5, y, 7, dash);
      }
      ctx.fillStyle = "rgba(190,248,255,0.5)";
      for (let y = -period + off; y < H + period; y += period) {
        ctx.fillRect(x - 1.2, y, 2.4, dash);
      }
    }

    // neon edges
    const edges = [
      { x: roadX + 2, rgb: "67,243,255" },
      { x: roadX + roadW - 2, rgb: "255,46,136" },
    ];
    edges.forEach((e) => {
      ctx.fillStyle = `rgba(${e.rgb},0.1)`;
      ctx.fillRect(e.x - 7, 0, 14, H);
      ctx.fillStyle = `rgba(${e.rgb},0.7)`;
      ctx.fillRect(e.x - 1.4, 0, 2.8, H);
      ctx.fillStyle = `rgba(255,255,255,0.32)`;
      ctx.fillRect(e.x - 0.5, 0, 1, H);
    });

    // start/end depth shadow
    const topShade = ctx.createLinearGradient(0, 0, 0, H * 0.18);
    topShade.addColorStop(0, "rgba(0,0,0,0.55)");
    topShade.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = topShade;
    ctx.fillRect(roadX, 0, roadW, H * 0.18);
  }

  function drawEdgeProps() {
    const step = Math.max(112, H * 0.14);
    const off = mod(state.scroll, step);
    for (let y = -step + off; y < H + step; y += step) {
      drawPylon(layout.roadX - 11, y, "67,243,255");
      drawPylon(layout.roadX + layout.roadW + 11, y, "255,46,136");
    }
  }

  function drawPylon(x, y, rgb) {
    ctx.fillStyle = `rgba(${rgb},0.07)`;
    ctx.beginPath();
    ctx.ellipse(x, y, 13, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(${rgb},0.85)`;
    rr(ctx, x - 2.4, y - 10, 4.8, 20, 2.4);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    rr(ctx, x - 1, y - 8, 2, 8, 1);
    ctx.fill();
  }

  /* ----------------------------------------------------------
     Collectibles
     ---------------------------------------------------------- */
  function drawPickups() {
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      const bob = Math.sin(time * 3.4 + p.phase) * 3;
      if (p.type === "coin") {
        const r = p.r;
        const sx = 0.32 + 0.68 * Math.abs(Math.cos(time * 2.7 + p.phase));
        ctx.save();
        ctx.translate(p.x, p.y + bob);
        ctx.scale(sx, 1);
        ctx.drawImage(sprites.coin, -r * 1.9, -r * 1.9, r * 3.8, r * 3.8);
        ctx.restore();
        ctx.globalAlpha = 0.18 + 0.12 * Math.sin(time * 4 + p.phase);
        ctx.fillStyle = "#ffe9a0";
        ctx.beginPath();
        ctx.arc(p.x - r * 0.3, p.y + bob - r * 0.5, r * 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      } else {
        const r = p.r;
        const pulse = 1 + Math.sin(time * 4.4 + p.phase) * 0.08;
        ctx.save();
        ctx.translate(p.x, p.y + bob);
        ctx.rotate(Math.sin(time * 1.6 + p.phase) * 0.12);
        ctx.drawImage(sprites.nitro, -r * 1.9 * pulse, -r * 1.9 * pulse, r * 3.8 * pulse, r * 3.8 * pulse);
        ctx.restore();
        ctx.strokeStyle = `rgba(90,220,255,${0.16 + 0.14 * Math.sin(time * 4 + p.phase)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y + bob, r * (1.3 + 0.12 * Math.sin(time * 3 + p.phase)), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  /* ----------------------------------------------------------
     Obstacles + traffic
     ---------------------------------------------------------- */
  function drawObstacles() {
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      ctx.save();
      ctx.translate(o.x, o.y);

      ctx.fillStyle = "rgba(0,0,0,0.4)";
      ctx.beginPath();
      ctx.ellipse(0, o.h * 0.25, o.w * 0.6, o.h * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();

      // hazard block
      ctx.save();
      rr(ctx, -o.w / 2, -o.h / 2, o.w, o.h, 4);
      ctx.clip();
      ctx.fillStyle = "#1a1020";
      ctx.fillRect(-o.w / 2, -o.h / 2, o.w, o.h);
      const stripeW = o.h * 0.55;
      ctx.strokeStyle = "rgba(255,157,46,0.9)";
      ctx.lineWidth = stripeW * 0.62;
      for (let s = -o.w; s < o.w * 1.5; s += stripeW * 1.7) {
        ctx.beginPath();
        ctx.moveTo(-o.w / 2 + s, o.h / 2);
        ctx.lineTo(-o.w / 2 + s + o.h, -o.h / 2);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(0,0,0,0.3)";
      ctx.fillRect(-o.w / 2, -o.h / 2, o.w, o.h * 0.14);
      ctx.restore();

      // neon border
      ctx.strokeStyle = "rgba(255,94,150,0.9)";
      ctx.lineWidth = 1.6;
      rr(ctx, -o.w / 2, -o.h / 2, o.w, o.h, 4);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,94,150,0.15)";
      ctx.lineWidth = 6;
      ctx.stroke();

      // blinking marker lights
      const blink = 0.35 + 0.65 * Math.abs(Math.sin(time * 5 + o.phase));
      ctx.fillStyle = `rgba(255,190,70,${blink})`;
      ctx.beginPath();
      ctx.arc(-o.w / 2 + 5, -o.h / 2 + 5, 2.6, 0, Math.PI * 2);
      ctx.arc(o.w / 2 - 5, -o.h / 2 + 5, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255,190,70,${blink * 0.18})`;
      ctx.beginPath();
      ctx.arc(-o.w / 2 + 5, -o.h / 2 + 5, 9, 0, Math.PI * 2);
      ctx.arc(o.w / 2 - 5, -o.h / 2 + 5, 9, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  function drawTraffic() {
    for (let i = 0; i < traffic.length; i++) drawTrafficCar(traffic[i]);
  }

  function drawTrafficCar(e) {
    const { w, h, pal, kind } = e;
    ctx.save();
    ctx.translate(e.x, e.y);

    // ground shadow
    ctx.fillStyle = "rgba(0,0,0,0.4)";
    ctx.beginPath();
    ctx.ellipse(0, h * 0.06, w * 0.62, h * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();

    // wheels
    ctx.fillStyle = "#04050c";
    rr(ctx, -w * 0.57, -h * 0.36, w * 0.16, h * 0.2, 2);
    ctx.fill();
    rr(ctx, w * 0.41, -h * 0.36, w * 0.16, h * 0.2, 2);
    ctx.fill();
    rr(ctx, -w * 0.57, h * 0.16, w * 0.16, h * 0.2, 2);
    ctx.fill();
    rr(ctx, w * 0.41, h * 0.16, w * 0.16, h * 0.2, 2);
    ctx.fill();

    // body
    const bg = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
    bg.addColorStop(0, pal.body);
    bg.addColorStop(0.5, pal.roof);
    bg.addColorStop(1, pal.body);
    ctx.fillStyle = bg;

    if (kind === "truck" || kind === "van") {
      rr(ctx, -w * 0.49, -h * 0.5, w * 0.98, h * 0.97, kind === "van" ? w * 0.12 : 4);
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.5)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      if (kind === "truck") {
        ctx.fillStyle = "rgba(0,0,0,0.34)";
        rr(ctx, -w * 0.42, -h * 0.44, w * 0.84, h * 0.62, 3);
        ctx.fill();
        ctx.strokeStyle = pal.trim;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    } else {
      ctx.beginPath();
      ctx.moveTo(0, -h * 0.5);
      ctx.quadraticCurveTo(w * 0.35, -h * 0.42, w * 0.44, -h * 0.18);
      ctx.lineTo(w * 0.48, h * 0.28);
      ctx.quadraticCurveTo(w * 0.47, h * 0.45, w * 0.3, h * 0.47);
      ctx.lineTo(-w * 0.3, h * 0.47);
      ctx.quadraticCurveTo(-w * 0.47, h * 0.45, -w * 0.48, h * 0.28);
      ctx.lineTo(-w * 0.44, -h * 0.18);
      ctx.quadraticCurveTo(-w * 0.35, -h * 0.42, 0, -h * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.5)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // cabin / windscreen
    if (kind === "truck") {
      ctx.fillStyle = "rgba(6,14,26,0.9)";
      rr(ctx, -w * 0.32, -h * 0.47, w * 0.64, h * 0.12, 3);
      ctx.fill();
    } else if (kind === "van") {
      ctx.fillStyle = "rgba(7,16,30,0.88)";
      rr(ctx, -w * 0.34, -h * 0.36, w * 0.68, h * 0.24, 4);
      ctx.fill();
      ctx.fillStyle = "rgba(7,16,30,0.7)";
      rr(ctx, -w * 0.3, h * 0.06, w * 0.6, h * 0.18, 3);
      ctx.fill();
    } else {
      const cg = ctx.createLinearGradient(0, -h * 0.32, 0, h * 0.2);
      cg.addColorStop(0, "rgba(10,24,44,0.95)");
      cg.addColorStop(1, "rgba(30,70,110,0.85)");
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.moveTo(0, -h * 0.31);
      ctx.quadraticCurveTo(w * 0.2, -h * 0.2, w * 0.23, h * 0.05);
      ctx.quadraticCurveTo(w * 0.24, h * 0.2, 0, h * 0.23);
      ctx.quadraticCurveTo(-w * 0.24, h * 0.2, -w * 0.23, h * 0.05);
      ctx.quadraticCurveTo(-w * 0.2, -h * 0.2, 0, -h * 0.31);
      ctx.fill();
      ctx.strokeStyle = "rgba(160,230,255,0.28)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // neon side trim
    ctx.strokeStyle = pal.trim;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = Math.max(1, w * 0.026);
    ctx.beginPath();
    ctx.moveTo(-w * 0.44, -h * 0.14);
    ctx.lineTo(-w * 0.45, h * 0.3);
    ctx.moveTo(w * 0.44, -h * 0.14);
    ctx.lineTo(w * 0.45, h * 0.3);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // taillights
    const lightY = h * 0.4;
    ctx.fillStyle = "#ff2b4a";
    rr(ctx, -w * 0.34, lightY, w * 0.2, h * 0.045, 2);
    ctx.fill();
    rr(ctx, w * 0.14, lightY, w * 0.2, h * 0.045, 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,60,80,0.22)";
    ctx.beginPath();
    ctx.ellipse(-w * 0.24, lightY + h * 0.02, w * 0.2, h * 0.09, 0, 0, Math.PI * 2);
    ctx.ellipse(w * 0.24, lightY + h * 0.02, w * 0.2, h * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,240,240,0.85)";
    rr(ctx, -w * 0.32, lightY + h * 0.012, w * 0.16, h * 0.018, 1);
    ctx.fill();
    rr(ctx, w * 0.16, lightY + h * 0.012, w * 0.16, h * 0.018, 1);
    ctx.fill();

    // roof accent
    ctx.strokeStyle = "rgba(190,235,255,0.16)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.44);
    ctx.lineTo(0, h * 0.3);
    ctx.stroke();

    ctx.restore();
  }

  /* ----------------------------------------------------------
     Player car
     ---------------------------------------------------------- */
  function drawCarShape(c, w, h, pal, opts = {}) {
    const hw = w / 2;
    const hh = h / 2;
    const boost = !!opts.boost;

    // underglow
    c.save();
    c.globalCompositeOperation = "lighter";
    const ug = c.createRadialGradient(0, h * 0.12, 0, 0, h * 0.12, w * 0.95);
    ug.addColorStop(0, pal.glow);
    ug.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = ug;
    c.beginPath();
    c.ellipse(0, h * 0.14, w * 0.95, h * 0.62, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();

    // nitro flames (behind body)
    if (boost) {
      c.save();
      c.globalCompositeOperation = "lighter";
      for (const side of [-1, 1]) {
        const fx = side * w * 0.17;
        const len = h * (0.3 + Math.random() * 0.24);
        c.fillStyle = "rgba(60,170,255,0.5)";
        c.beginPath();
        c.moveTo(fx - w * 0.11, hh * 0.82);
        c.lineTo(fx + w * 0.11, hh * 0.82);
        c.lineTo(fx + (Math.random() - 0.5) * w * 0.14, hh * 0.82 + len);
        c.closePath();
        c.fill();
        c.fillStyle = "rgba(190,250,255,0.75)";
        c.beginPath();
        c.moveTo(fx - w * 0.05, hh * 0.83);
        c.lineTo(fx + w * 0.05, hh * 0.83);
        c.lineTo(fx + (Math.random() - 0.5) * w * 0.08, hh * 0.83 + len * 0.55);
        c.closePath();
        c.fill();
      }
      c.restore();
    }

    // wheels
    c.fillStyle = "#03040a";
    rr(c, -hw * 1.0, -hh * 0.68, w * 0.16, h * 0.2, 2.5);
    c.fill();
    rr(c, hw * 0.84, -hh * 0.68, w * 0.16, h * 0.2, 2.5);
    c.fill();
    rr(c, -hw * 1.0, hh * 0.18, w * 0.16, h * 0.22, 2.5);
    c.fill();
    rr(c, hw * 0.84, hh * 0.18, w * 0.16, h * 0.22, 2.5);
    c.fill();
    // rim glow
    c.fillStyle = pal.main;
    c.globalAlpha = 0.5;
    c.fillRect(-hw * 0.94, -hh * 0.6, w * 0.035, h * 0.06);
    c.fillRect(hw * 0.9, -hh * 0.6, w * 0.035, h * 0.06);
    c.globalAlpha = 1;

    // body
    const bg = c.createLinearGradient(-hw, 0, hw, 0);
    bg.addColorStop(0, pal.dark);
    bg.addColorStop(0.18, pal.main);
    bg.addColorStop(0.5, pal.light);
    bg.addColorStop(0.82, pal.main);
    bg.addColorStop(1, pal.dark);
    c.fillStyle = bg;
    c.beginPath();
    c.moveTo(0, -hh);
    c.quadraticCurveTo(w * 0.23, -hh * 0.94, w * 0.35, -hh * 0.6);
    c.lineTo(w * 0.45, hh * 0.12);
    c.quadraticCurveTo(w * 0.47, hh * 0.6, w * 0.34, hh * 0.85);
    c.lineTo(w * 0.3, hh * 0.94);
    c.lineTo(-w * 0.3, hh * 0.94);
    c.lineTo(-w * 0.34, hh * 0.85);
    c.quadraticCurveTo(-w * 0.47, hh * 0.6, -w * 0.45, hh * 0.12);
    c.lineTo(-w * 0.35, -hh * 0.6);
    c.quadraticCurveTo(-w * 0.23, -hh * 0.94, 0, -hh);
    c.closePath();
    c.fill();
    c.strokeStyle = "rgba(2,4,12,0.7)";
    c.lineWidth = Math.max(1, w * 0.02);
    c.stroke();

    // nose highlight
    c.fillStyle = "rgba(255,255,255,0.22)";
    c.beginPath();
    c.moveTo(0, -hh * 0.94);
    c.lineTo(w * 0.1, -hh * 0.66);
    c.lineTo(-w * 0.1, -hh * 0.66);
    c.closePath();
    c.fill();

    // cockpit
    const cg = c.createLinearGradient(0, -hh * 0.4, 0, hh * 0.42);
    cg.addColorStop(0, "#c9f6ff");
    cg.addColorStop(0.18, "#2d5f86");
    cg.addColorStop(0.65, "#0a1a2e");
    cg.addColorStop(1, "#16324a");
    c.fillStyle = cg;
    c.beginPath();
    c.moveTo(0, -hh * 0.34);
    c.quadraticCurveTo(w * 0.17, -hh * 0.22, w * 0.21, hh * 0.14);
    c.quadraticCurveTo(w * 0.2, hh * 0.3, 0, hh * 0.34);
    c.quadraticCurveTo(-w * 0.2, hh * 0.3, -w * 0.21, hh * 0.14);
    c.quadraticCurveTo(-w * 0.17, -hh * 0.22, 0, -hh * 0.34);
    c.closePath();
    c.fill();
    c.strokeStyle = "rgba(190,250,255,0.55)";
    c.lineWidth = 1;
    c.stroke();

    // cockpit center line
    c.strokeStyle = "rgba(220,253,255,0.28)";
    c.beginPath();
    c.moveTo(0, -hh * 0.28);
    c.lineTo(0, hh * 0.28);
    c.stroke();

    // side neon stripes
    c.strokeStyle = pal.trim;
    c.globalAlpha = 0.65;
    c.lineWidth = Math.max(1, w * 0.024);
    c.beginPath();
    c.moveTo(-w * 0.41, -hh * 0.42);
    c.quadraticCurveTo(-w * 0.44, hh * 0.1, -w * 0.38, hh * 0.72);
    c.moveTo(w * 0.41, -hh * 0.42);
    c.quadraticCurveTo(w * 0.44, hh * 0.1, w * 0.38, hh * 0.72);
    c.stroke();
    c.globalAlpha = 1;

    // headlights
    c.fillStyle = "#f0feff";
    c.beginPath();
    c.moveTo(w * 0.11, -hh * 0.82);
    c.lineTo(w * 0.27, -hh * 0.6);
    c.lineTo(w * 0.19, -hh * 0.54);
    c.lineTo(w * 0.07, -hh * 0.76);
    c.closePath();
    c.fill();
    c.beginPath();
    c.moveTo(-w * 0.11, -hh * 0.82);
    c.lineTo(-w * 0.27, -hh * 0.6);
    c.lineTo(-w * 0.19, -hh * 0.54);
    c.lineTo(-w * 0.07, -hh * 0.76);
    c.closePath();
    c.fill();
    c.fillStyle = "rgba(180,245,255,0.18)";
    c.beginPath();
    c.ellipse(0, -hh * 0.7, w * 0.4, h * 0.12, 0, 0, Math.PI * 2);
    c.fill();

    // taillights
    c.fillStyle = "#ff2f52";
    rr(c, -w * 0.32, hh * 0.6, w * 0.2, h * 0.05, 1.5);
    c.fill();
    rr(c, w * 0.12, hh * 0.6, w * 0.2, h * 0.05, 1.5);
    c.fill();
    c.fillStyle = "rgba(255,60,90,0.25)";
    c.beginPath();
    c.ellipse(-w * 0.22, hh * 0.65, w * 0.22, h * 0.1, 0, 0, Math.PI * 2);
    c.ellipse(w * 0.22, hh * 0.65, w * 0.22, h * 0.1, 0, 0, Math.PI * 2);
    c.fill();

    // thruster nozzles
    c.fillStyle = "#08111f";
    for (const side of [-1, 1]) {
      c.beginPath();
      c.arc(side * w * 0.17, hh * 0.76, w * 0.055, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = pal.trim;
      c.globalAlpha = 0.6;
      c.lineWidth = 1;
      c.stroke();
      c.globalAlpha = 1;
    }

    // rear spoiler
    c.fillStyle = "#0c1522";
    rr(c, -w * 0.46, hh * 0.86, w * 0.92, h * 0.075, 2);
    c.fill();
    c.fillStyle = pal.trim;
    c.globalAlpha = 0.7;
    c.fillRect(-w * 0.46, hh * 0.86, w * 0.92, Math.max(1, h * 0.012));
    c.globalAlpha = 1;
    c.fillStyle = "#0c1522";
    c.fillRect(-w * 0.44, hh * 0.78, w * 0.04, h * 0.08);
    c.fillRect(w * 0.4, hh * 0.78, w * 0.04, h * 0.08);
  }

  function drawPlayer() {
    if (state.mode === "playing" && state.invuln > 0 && Math.floor(state.invuln * 11) % 2 === 0) return;
    const boosting = state.boostTime > 0;
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.tilt);
    drawCarShape(ctx, player.w, player.h, player.pal, { boost: boosting, t: time });
    ctx.restore();
  }

  /* ----------------------------------------------------------
     Particles / text / overlays
     ---------------------------------------------------------- */
  function drawParticles() {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.kind === "smoke") continue;
      const a = clamp(p.life / p.max, 0, 1);
      ctx.globalAlpha = a;
      if (p.kind === "ring") {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.width * a;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1, p.r), 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.4, p.size * a), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.kind !== "smoke") continue;
      const a = clamp(p.life / p.max, 0, 1) * 0.35;
      ctx.fillStyle = p.color + a + ")";
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawFloaters() {
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < floaters.length; i++) {
      const f = floaters[i];
      const a = clamp(f.life / f.max, 0, 1);
      const pop = 1 + (1 - a) * 0.12;
      ctx.globalAlpha = a;
      ctx.font = `800 ${f.size * pop}px Orbitron, sans-serif`;
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.restore();
  }

  function drawSpeedLines(dt) {
    const playing = state.mode === "playing";
    const speed = playing ? state.scrollSpeed : H * 0.3;
    const boost = state.boostTime > 0 ? 1 : 0;
    const intensity = playing
      ? clamp((speed / (H * 0.47) - 1) * 0.9 + boost * 0.9, 0, 1.6)
      : 0.15;
    if (intensity < 0.06) return;

    const speedFactor = speed / (H * 0.6);
    for (let i = 0; i < speedLines.length; i++) {
      const l = speedLines[i];
      l.y += (140 + speedFactor * 1100 * l.v + boost * 500) * dt;
      if (l.y - l.len > H) {
        l.y = -rand(0, H * 0.3);
        l.x = rand(0, W);
        l.len = rand(H * 0.06, H * 0.22);
        l.a = rand(0.12, 0.6);
      }
      const inRoad = l.x > layout.roadX && l.x < layout.roadX + layout.roadW;
      ctx.globalAlpha = clamp(intensity * l.a * (inRoad ? 0.45 : 1), 0, 0.7);
      ctx.fillStyle = boost ? "#aef7ff" : "#bfeaff";
      ctx.fillRect(l.x, l.y, l.w, l.len);
    }
    ctx.globalAlpha = 1;
  }

  function drawOverlayFX() {
    if (state.boostTime > 0 || state.boostFlash > 0) {
      const a = clamp((state.boostTime > 0 ? 0.75 : 0) + state.boostFlash * 0.5, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = nitroGrad;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
      // subtle chromatic edge streaks
      if (state.boostTime > 0) {
        ctx.fillStyle = "rgba(120,240,255,0.06)";
        ctx.fillRect(0, 0, W * 0.06, H);
        ctx.fillRect(W * 0.94, 0, W * 0.06, H);
      }
    }
    if (state.flash > 0) {
      ctx.fillStyle = `rgba(255,45,85,${state.flash * 0.3})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawFog() {
    ctx.fillStyle = fogGrad;
    ctx.fillRect(0, 0, W, H * 0.26);
  }

  function render(dt) {
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    if (state.shake > 0.001) {
      const s = state.shake * state.shake * 18;
      ctx.translate(rand(-s, s), rand(-s, s));
      ctx.rotate(rand(-1, 1) * state.shake * 0.0035);
    }

    drawBackground();
    drawCity();
    drawRoad();
    drawEdgeProps();
    drawPickups();
    drawObstacles();
    drawTraffic();
    drawFog();
    drawPlayer();
    drawParticles();
    ctx.restore();

    drawSpeedLines(dt);
    drawFloaters();
    drawOverlayFX();
  }

  /* ----------------------------------------------------------
     HUD refresh
     ---------------------------------------------------------- */
  const hudCache = {};

  function setText(el, key, value) {
    if (hudCache[key] !== value) {
      hudCache[key] = value;
      el.textContent = value;
    }
  }

  function updateHud(force) {
    setText(ui.score, "score", fmt(state.score));
    setText(ui.best, "best", `BEST ${fmt(Math.max(state.best, state.score))}`);
    const secs = Math.max(0, Math.ceil(state.timeLeft));
    setText(ui.timer, "timer", String(secs));
    ui.timer.classList.toggle("danger", state.timeLeft <= 10);

    const fillPct = `${clamp((state.timeLeft / DURATION) * 100, 0, 100).toFixed(1)}%`;
    if (hudCache.fill !== fillPct) {
      hudCache.fill = fillPct;
      ui.timerFill.style.width = fillPct;
    }

    const kmh = Math.round(state.speedKmh);
    if (hudCache.kmh !== kmh) {
      hudCache.kmh = kmh;
      ui.speed.innerHTML = `${kmh}<i>KM/H</i>`;
    }
    const distTxt = state.distance >= 1000
      ? `${(state.distance / 1000).toFixed(2)}<i>KM</i>`
      : `${Math.floor(state.distance)}<i>M</i>`;
    if (hudCache.dist !== distTxt) {
      hudCache.dist = distTxt;
      ui.distance.innerHTML = distTxt;
    }

    // lives + nitro pips
    if (hudCache.lives !== state.lives) {
      hudCache.lives = state.lives;
      Array.from(ui.lives.children).forEach((el, i) => {
        el.classList.toggle("lost", i >= state.lives);
      });
    }
    if (hudCache.nitro !== state.nitro) {
      hudCache.nitro = state.nitro;
      Array.from(ui.nitroPips.children).forEach((el, i) => {
        el.classList.toggle("charged", i < state.nitro);
      });
      ui.nitroCount.textContent = String(state.nitro);
      ui.btnNitro.classList.toggle("empty", state.nitro <= 0);
      ui.btnNitro.classList.toggle("ready", state.nitro > 0);
    }

    // combo
    const comboOn = state.mode === "playing" && state.combo > 0 && state.comboTimer > 0;
    ui.combo.classList.toggle("on", comboOn);
    if (comboOn) {
      setText(ui.comboMult, "mult", `×${state.multiplier}`);
      const w = `${clamp((state.comboTimer / COMBO_WINDOW) * 100, 0, 100).toFixed(0)}%`;
      if (hudCache.comboW !== w) {
        hudCache.comboW = w;
        ui.comboFill.style.width = w;
      }
    }

    if (force) {
      hudCache.lives = -1;
      hudCache.nitro = -1;
      hudCache.kmh = -1;
      hudCache.dist = "";
    }
  }

  /* ----------------------------------------------------------
     Resize + boot
     ---------------------------------------------------------- */
  let resizeQueued = false;
  function scheduleResize() {
    if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(() => {
      resizeQueued = false;
      resize();
    });
  }

  if (window.ResizeObserver) {
    new ResizeObserver(scheduleResize).observe(shell);
  }
  window.addEventListener("resize", scheduleResize);
  window.addEventListener("orientationchange", () => setTimeout(scheduleResize, 240));

  let lastFrame = performance.now();

  function loop(ts) {
    const dt = clamp((ts - lastFrame) / 1000, 0.0001, 0.05);
    lastFrame = ts;
    update(dt);
    render(dt);
    requestAnimationFrame(loop);
  }

  buildHud();
  buildCarPicker();
  resize();
  showMenu();
  updateHud(true);
  requestAnimationFrame(loop);
})();
