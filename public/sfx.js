/* ---------- Sound effects: game-style UI sounds + meadow ambience, all synthesized with Web Audio ----------
   No audio files. Browsers only allow sound after the visitor interacts with the page, so the audio engine starts
   on the first pointer/key press. Mute state is saved in localStorage ("sfx-muted"); press M to toggle.
   scene.js calls window.sfx.* at the interaction points; every call is a no-op until audio is running. */
(function () {
  const KEY = "sfx-muted";
  const VOLUME = 0.9;         // master level, everything
  const AMBIENCE = 1.0;       // ambience bed relative to effects
  let muted = false;
  try { muted = localStorage.getItem(KEY) === "1"; } catch (e) {}

  let ctx = null, master = null, fx = null, amb = null, noiseBuf = null, ambTimer = null;
  const live = () => {
    if (!ctx || muted) return false;
    if (ctx.state !== "running" && !document.hidden) ctx.resume();
    return true;
  };
  const running = () => ctx && !muted && ctx.state === "running";

  /* ---- engine ---- */
  function init() {
    if (ctx) { if (!muted && ctx.state !== "running" && !document.hidden) ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = VOLUME;
    const comp = ctx.createDynamicsCompressor(); // keeps stacked sounds from clipping
    comp.threshold.value = -10; comp.ratio.value = 3; comp.attack.value = 0.003; comp.release.value = 0.2;
    master.connect(comp).connect(ctx.destination);
    fx = ctx.createGain(); fx.connect(master);
    amb = ctx.createGain(); amb.gain.value = 0; amb.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const unlock = ctx.createBufferSource(); unlock.buffer = ctx.createBuffer(1, 1, 22050); unlock.connect(ctx.destination); unlock.start(0);
    if (muted) ctx.suspend(); else ctx.resume();
    startAmbience();
  }
  ["pointerdown", "pointerup", "touchend", "click", "keydown"].forEach(t => addEventListener(t, init, { capture: true, passive: true }));
  document.addEventListener("visibilitychange", () => {
    if (!ctx || muted) return;
    if (document.hidden) ctx.suspend(); else ctx.resume();
  });

  function out(node, pan, bus) {
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(p); p.connect(bus || fx);
    } else node.connect(bus || fx);
  }
  // one oscillator voice with a fast attack and exponential decay; small random detune so repeats never sound identical
  function tone({ f, f2, type = "sine", dur = 0.12, vol = 0.4, attack = 0.004, at = 0, pan = 0, lp, bus }) {
    const t = ctx.currentTime + at, j = 0.985 + Math.random() * 0.03;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f * j, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2 * j, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let src = o;
    if (lp) { const fl = ctx.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = lp; o.connect(fl); src = fl; }
    src.connect(g); out(g, pan, bus);
    o.start(t); o.stop(t + dur + 0.03);
  }
  // filtered noise burst, optionally sweeping the filter (whooshes, wood knocks, rustles)
  function noise({ dur = 0.2, vol = 0.2, type = "bandpass", f = 1000, f2, q = 1, attack = 0.01, at = 0, pan = 0, bus }) {
    const t = ctx.currentTime + at;
    const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.playbackRate.value = 0.9 + Math.random() * 0.2;
    fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f, t);
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl).connect(g); out(g, pan, bus);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.03);
  }

  /* ---- the palette ---- */
  // Each project gets its own note from a major pentatonic scale, so every object has a voice and nothing clashes.
  const SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0, 2093.0];
  const note = i => SCALE[((i % 7) + 7) % 7];

  let lastHover = 0;
  const sfx = {
    // pointer lands on a project object: a soft marimba "pip"
    hover(i = 0, pan = 0) {
      if (!live()) return;
      const now = performance.now(); if (now - lastHover < 70) return; lastHover = now;
      const f = note(i);
      tone({ f, f2: f * 1.03, dur: 0.16, vol: 0.3, pan });
      tone({ f: f * 4, dur: 0.03, vol: 0.05, pan });
    },
    // pointer lands on the wooden name sign: a hollow "tok"
    sign(pan = 0) {
      if (!live()) return;
      tone({ f: 240, f2: 190, type: "triangle", dur: 0.09, vol: 0.35, pan });
      noise({ f: 1900, q: 4, dur: 0.035, vol: 0.12, attack: 0.002, pan });
    },
    // any UI button or link: a tight click
    tick() {
      if (!live()) return;
      tone({ f: 1500, f2: 1100, type: "triangle", dur: 0.035, vol: 0.22 });
    },
    // a project opens (the fog rolls in): whoosh + rising three-note arpeggio in that project's key, then a sparkle
    open(i = 0) {
      if (!live()) return;
      noise({ f: 350, f2: 2600, q: 0.9, dur: 0.75, vol: 0.16, attack: 0.25 });
      const k = ((i % 7) + 7) % 7;
      [0, 2, 4].forEach((s, n) => {
        tone({ f: SCALE[k + s], type: "triangle", dur: 0.22, vol: 0.2, at: 0.08 + n * 0.075 });
        tone({ f: SCALE[k + s], type: "square", dur: 0.12, vol: 0.035, at: 0.08 + n * 0.075, lp: 3200 });
      });
      tone({ f: SCALE[k + 4] * 2, dur: 0.5, vol: 0.07, at: 0.34 });
    },
    // the About page (via the name sign)
    about() {
      if (!live()) return;
      sfx.sign();
      noise({ f: 350, f2: 2400, q: 0.9, dur: 0.7, vol: 0.14, attack: 0.25 });
      [392, 523.25, 659.25].forEach((f, n) => tone({ f, type: "triangle", dur: 0.22, vol: 0.18, at: 0.1 + n * 0.08 }));
    },
    // back to the meadow: the whoosh in reverse + two falling notes
    close() {
      if (!live()) return;
      noise({ f: 2400, f2: 380, q: 0.9, dur: 0.55, vol: 0.13, attack: 0.04 });
      tone({ f: 783.99, type: "triangle", dur: 0.16, vol: 0.16, at: 0.02 });
      tone({ f: 523.25, type: "triangle", dur: 0.26, vol: 0.16, at: 0.1 });
    },
    // a controls-card step ticks off: the classic two-note coin
    coin() {
      if (!live()) return;
      tone({ f: 987.77, type: "square", dur: 0.08, vol: 0.18, lp: 4200 });
      tone({ f: 1318.51, type: "square", dur: 0.42, vol: 0.18, at: 0.075, lp: 4200 });
    },
    // all controls learned: a little level-clear fanfare
    fanfare() {
      if (!live()) return;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, n) => tone({ f, type: "square", dur: 0.12, vol: 0.15, at: n * 0.085, lp: 3800 }));
      tone({ f: 1046.5, type: "square", dur: 0.55, vol: 0.15, at: 0.36, lp: 3800 });
      tone({ f: 1318.51, type: "triangle", dur: 0.55, vol: 0.1, at: 0.36 });
    },
    isMuted: () => muted,
    setMuted(m) {
      muted = !!m;
      try { localStorage.setItem(KEY, muted ? "1" : "0"); } catch (e) {}
      if (ctx) { if (muted) ctx.suspend(); else if (!document.hidden) ctx.resume(); }
      syncToggle();
      if (!muted) setTimeout(sfx.tick, 30);
    },
    toggle() { init(); sfx.setMuted(!muted); },
  };
  window.sfx = sfx;

  /* ---- ambience: birds by day, crickets at night (follows the scene's time of day) ---- */
  // ambience belongs to the 3D meadow: any #hash (a project page or About) means a page is covering it
  const onMeadow = () => location.hash.length <= 1;
  function fadeAmbience(fade) {
    if (!ctx) return;
    const t = ctx.currentTime;
    amb.gain.cancelScheduledValues(t);
    amb.gain.setValueAtTime(amb.gain.value, t);
    amb.gain.linearRampToValueAtTime(onMeadow() ? AMBIENCE : 0, t + fade);
  }
  addEventListener("hashchange", () => fadeAmbience(0.8));
  function startAmbience() {
    amb.gain.setValueAtTime(0, ctx.currentTime);
    fadeAmbience(4);
    const loop = () => {
      const night = document.documentElement.dataset.env === "night";
      if (running() && onMeadow()) night ? cricket() : bird();
      ambTimer = setTimeout(loop, night ? 1400 + Math.random() * 2600 : 2600 + Math.random() * 6000);
    };
    ambTimer = setTimeout(loop, 1200);
  }
  function bird() {
    const pan = Math.random() * 1.6 - 0.8, base = 2300 + Math.random() * 1500, n = 2 + Math.floor(Math.random() * 4);
    for (let k = 0; k < n; k++) {
      const t = ctx.currentTime + k * (0.09 + Math.random() * 0.05), f = base * (0.9 + Math.random() * 0.25), d = 0.05 + Math.random() * 0.05;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(f, t);
      o.frequency.linearRampToValueAtTime(f * 1.45, t + d * 0.4);
      o.frequency.linearRampToValueAtTime(f * 0.92, t + d);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.09, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); out(g, pan, amb); o.start(t); o.stop(t + d + 0.02);
    }
  }
  function cricket() {
    const pan = Math.random() * 1.6 - 0.8, f = 4200 + Math.random() * 500, n = 3 + Math.floor(Math.random() * 4);
    for (let k = 0; k < n; k++) {
      const t = ctx.currentTime + k * 0.05;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
      o.connect(g); out(g, pan, amb); o.start(t); o.stop(t + 0.04);
    }
  }

  /* ---- UI wiring: the mute sign, the M shortcut, and a click on every button or link ---- */
  const ICON_ON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>';
  const ICON_OFF = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';
  function syncToggle() {
    const b = document.getElementById("sound-toggle"); if (!b) return;
    b.setAttribute("aria-pressed", String(!muted));
    b.setAttribute("aria-label", muted ? "Sound off. Turn sound on" : "Sound on. Turn sound off");
    b.title = (muted ? "Sound off" : "Sound on") + " (M)";
    b.querySelector("span").innerHTML = muted ? ICON_OFF : ICON_ON;
  }
  const toggleBtn = document.getElementById("sound-toggle");
  if (toggleBtn) { toggleBtn.addEventListener("click", () => sfx.toggle()); syncToggle(); }
  addEventListener("keydown", e => {
    if (e.key !== "m" && e.key !== "M") return;
    if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest("input, textarea, select, [contenteditable]")) return;
    sfx.toggle();
  });
  document.addEventListener("click", e => {
    const el = e.target.closest("a, button");
    if (el && el.id !== "sound-toggle") sfx.tick();
  }, true);
})();
