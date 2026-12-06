// 音。すべてその場の電子音で鳴らしている(打鍵=青軸風、当たり=パチスロのキュイン風)。
// 録音した効果音に差し替えるときは、この中の各関数の中身だけを入れ替える(呼ぶ側は変えなくてよい)。
(function (global) {
  let ctx = null, master = null, sfx = null, bgmBus = null, keyBus = null, comp = null, jp = null, muted = false;
  // 歪み(大きい音ほど潰れる)
  function distCurve(k) { const n = 2048, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; c[i] = (1 + k) * x / (1 + k * Math.abs(x)); } return c; }
  // 残響(パチンコホールのような広がり)
  function hallIR(sec) {
    const len = Math.round(ctx.sampleRate * sec), b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    return b;
  }
  let bgmTimer = 0, bgmMode = null, bgmStep = 0, bgmNext = 0, reachNodes = [];
  let soundUntil = 0, capturing = false;   // 鳴らした音が鳴り終わる時刻(音の仕組みを休ませてよいかの判断)
  const PENTA = [0, 2, 4, 7, 9];

  // iPhone のマナーモードでも鳴るよう、鳴らしている間だけ「音楽アプリと同じ扱い」にする。休むときは戻す
  function session(type) { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch (e) { /* 対応していないブラウザ */ } }
  function init() {
    session("playback");
    if (ctx && ctx.state === "closed") ctx = null;
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
    ctx = new (global.AudioContext || global.webkitAudioContext)();
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8;
    sfx = ctx.createGain(); sfx.gain.value = 0.9;
    bgmBus = ctx.createGain(); bgmBus.gain.value = 0.22;
    keyBus = ctx.createGain(); keyBus.gain.value = 0.9;   // 打鍵・ミスの音(暗転の無音でも鳴らす)
    sfx.connect(master); bgmBus.connect(master); keyBus.connect(master); master.connect(comp); comp.connect(ctx.destination);
    jp = ctx.createGain(); jp.gain.value = 1;
    const shaper = ctx.createWaveShaper(); shaper.curve = distCurve(6); shaper.oversample = "4x";
    const tame = ctx.createBiquadFilter(); tame.type = "lowpass"; tame.frequency.value = 7500;
    const jpOut = ctx.createGain(); jpOut.gain.value = 0.42;
    const rvb = ctx.createConvolver(); rvb.buffer = hallIR(1.8);
    const rvbGain = ctx.createGain(); rvbGain.gain.value = 0.35;
    jp.connect(shaper); shaper.connect(tame); tame.connect(jpOut); jpOut.connect(sfx); jpOut.connect(rvb); rvb.connect(rvbGain); rvbGain.connect(sfx);
  }
  // 音を鳴らそうとしたときに休んでいたら起こす(画面が見えているときだけ)
  function rouse() { if (ctx && ctx.state !== "running" && ctx.state !== "closed" && !document.hidden) { session("playback"); ctx.resume(); } }
  const now = () => ctx.currentTime;
  const hz = semi => 440 * Math.pow(2, (semi - 9) / 12);   // 0 = ド(C4)

  function tone(freq, t0, dur, o = {}) {
    if (!ctx) return;
    rouse();
    soundUntil = Math.max(soundUntil, t0 + dur);
    const { type = "sine", gain = 0.3, attack = 0.005, slideTo = 0, bus = sfx, lp = 0 } = o;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let node = osc;
    if (lp) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = lp; osc.connect(f); node = f; }
    node.connect(g); g.connect(bus);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
    return osc;
  }
  let noiseBuf = null;
  function noise(t0, dur, o = {}) {
    if (!ctx) return;
    rouse();
    soundUntil = Math.max(soundUntil, t0 + dur);
    const { gain = 0.3, type = "bandpass", f0 = 2000, f1 = 0, q = 1, bus = sfx } = o;
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t0);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(bus);
    src.start(t0); src.stop(t0 + dur + 0.05);
  }
  const arp = (notes, t0, step, o) => notes.forEach((n, i) => tone(hz(n), t0 + i * step, o.dur || 0.25, o));

  /* ---------- 当たりの音の部品(パチスロ風) ---------- */
  // キュイン: 一気に駆け上がって、高いところで細かく揺れる。ずらした音を何本も重ねて、うなりと歪みを出す
  function kyuin(t0, o = {}) {
    if (!ctx) return;
    const { from = 320, to = 2400, rise = 0.14, hold = 0.3, gain = 0.14, vib = 22, depth = 0.03 } = o;
    const end = t0 + rise + hold;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
    env.gain.setValueAtTime(gain, t0 + rise + hold * 0.6);
    env.gain.exponentialRampToValueAtTime(0.0001, end + 0.06);
    // 震え(音量を細かく揺らす)
    const trem = ctx.createGain(); trem.gain.value = 0.75;
    const tl = ctx.createOscillator(), tg = ctx.createGain(); tl.frequency.value = 31; tg.gain.value = 0.25; tl.connect(tg); tg.connect(trem.gain);
    // ビブラート(高さを細かく揺らす。駆け上がってから効かせる)
    const lfo = ctx.createOscillator(); lfo.frequency.value = vib;
    const voices = [["sawtooth", -16], ["square", -7], ["sawtooth", 0], ["square", 8], ["sawtooth", 17], ["square", 1200 + 5]];
    voices.forEach(([type, det]) => {
      const osc = ctx.createOscillator(); osc.type = type; osc.detune.value = det;
      osc.frequency.setValueAtTime(from, t0);
      osc.frequency.exponentialRampToValueAtTime(to, t0 + rise);
      osc.frequency.exponentialRampToValueAtTime(to * 0.96, end);
      const lg = ctx.createGain(); lg.gain.setValueAtTime(0, t0); lg.gain.linearRampToValueAtTime(to * depth, t0 + rise + 0.03);
      lfo.connect(lg); lg.connect(osc.frequency);
      osc.connect(env); osc.start(t0); osc.stop(end + 0.1);
    });
    env.connect(trem); trem.connect(jp);
    [lfo, tl].forEach(x => { x.start(t0); x.stop(end + 0.1); });
  }
  // ペカッ: ランプが光る瞬間の、明るく短い音
  function peka(t0, g = 1) {
    tone(2093, t0, 0.22, { type: "sine", gain: 0.16 * g });
    tone(3136, t0, 0.18, { type: "sine", gain: 0.1 * g });
    tone(4186, t0 + 0.01, 0.12, { type: "triangle", gain: 0.05 * g });
    noise(t0, 0.03, { gain: 0.25 * g, type: "highpass", f0: 6000 });
  }
  // 歪んだ和音(ゆっくり立ち上がる)
  function chord(t0, notes, dur, gain) {
    notes.forEach((n, i) => [-9, 9].forEach(det => {
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = "sawtooth"; osc.frequency.value = hz(n); osc.detune.value = det;
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain, t0 + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(jp); osc.start(t0); osc.stop(t0 + dur + 0.05);
    }));
  }
  // 低い震え(台が揺れるような音)
  function rumble(t0, dur, gain) {
    const osc = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(), am = ctx.createOscillator(), amg = ctx.createGain();
    osc.type = "square"; osc.frequency.setValueAtTime(62, t0); osc.frequency.exponentialRampToValueAtTime(44, t0 + dur);
    f.type = "lowpass"; f.frequency.value = 260;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain, t0 + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    am.frequency.value = 14; amg.gain.value = gain * 0.6; am.connect(amg); amg.connect(g.gain);
    osc.connect(f); f.connect(g); g.connect(jp);
    [osc, am].forEach(x => { x.start(t0); x.stop(t0 + dur + 0.05); });
  }

  const S = {
    init,
    // 鳴っている音をそのまま録るための出口(録画用)
    capture() { init(); capturing = true; const dest = ctx.createMediaStreamDestination(); comp.connect(dest); return dest.stream; },
    // 音を止めて、音の仕組みを休ませる(画面を離れたとき)。打てばまた init で戻る
    sleep() { if (ctx && ctx.state === "running" && !capturing) ctx.suspend(); session("auto"); },
    // ページを閉じるときは片付ける
    close() { clearInterval(bgmTimer); bgmTimer = 0; bgmMode = null; if (ctx && ctx.state !== "closed" && !capturing) { ctx.close(); ctx = null; noiseBuf = null; } session("auto"); },
    wake() { if (ctx && ctx.state !== "running" && ctx.state !== "closed") { session("playback"); ctx.resume(); } },
    get state() { return ctx ? ctx.state : "none"; },
    get muted() { return muted; },
    toggleMute() { muted = !muted; if (master) master.gain.setTargetAtTime(muted ? 0 : 0.8, now(), 0.02); return muted; },

    // 1打鍵。青軸キーボードの「カチッ・コッ・チャッ」＋連打で少しずつ上がる薄い音
    key(combo) {
      if (!ctx) return;
      S.click();
      const step = Math.min(14, Math.floor(combo / 4)), oct = Math.floor(step / 5), n = 24 + PENTA[step % 5] + oct * 12;
      tone(hz(n), now() + 0.002, 0.05, { type: "triangle", gain: 0.035, bus: keyBus });
    },
    // 青軸の音だけ(ミスのときも鳴らす)
    click() {
      if (!ctx) return;
      const t = now(), v = 0.92 + Math.random() * 0.16;
      noise(t, 0.011, { gain: 0.55 * v, type: "bandpass", f0: 4300 * v, q: 2.8, bus: keyBus });          // カチッ(押した瞬間)
      tone(2900 * v, t, 0.016, { type: "square", gain: 0.05, lp: 7000, bus: keyBus });
      noise(t + 0.006, 0.028, { gain: 0.28, type: "lowpass", f0: 1100, bus: keyBus });                  // コッ(底に当たる)
      tone(175 * v, t + 0.006, 0.035, { type: "sine", gain: 0.2, bus: keyBus });
      noise(t + 0.058 + Math.random() * 0.012, 0.008, { gain: 0.2 * v, type: "bandpass", f0: 3500, q: 2.2, bus: keyBus });   // チャッ(戻る)
    },
    miss() { if (!ctx) return; const t = now(); tone(140, t, 0.12, { type: "square", gain: 0.08, slideTo: 90, lp: 900, bus: keyBus }); },
    // 皿を打ち切った
    plateDone() { if (!ctx) return; const t = now(); tone(hz(24), t, 0.08, { type: "triangle", gain: 0.18 }); tone(hz(31), t + 0.05, 0.12, { type: "triangle", gain: 0.18 }); },
    // 皿の色が出た(0白 1青 2赤 3金 4虹)。赤から上はパチスロの「キュイン」
    reveal(tier) {
      if (!ctx) return;
      const t = now();
      if (tier === 0) { tone(hz(19), t, 0.12, { type: "sine", gain: 0.12 }); return; }
      if (tier === 1) { arp([19, 24], t, 0.06, { type: "triangle", gain: 0.16, dur: 0.18 }); return; }
      if (tier === 2) {
        peka(t, 0.5);
        kyuin(t + 0.02, { from: 380, to: 1900, rise: 0.11, hold: 0.2, gain: 0.11 });
        return;
      }
      if (tier === 3) {
        peka(t, 0.8);
        kyuin(t + 0.02, { from: 300, to: 2300, rise: 0.14, hold: 0.24, gain: 0.13 });
        kyuin(t + 0.34, { from: 300, to: 2300, rise: 0.14, hold: 0.36, gain: 0.14 });
        for (let i = 0; i < 10; i++) tone(hz(60 + PENTA[i % 5]), t + 0.75 + i * 0.05, 0.12, { type: "sine", gain: 0.035 });
        return;
      }
      // 虹: キュイン3連(だんだん高く)＋歪んだ和音＋低い震え
      peka(t, 1);
      kyuin(t + 0.02, { from: 260, to: 2100, rise: 0.13, hold: 0.2, gain: 0.13 });
      kyuin(t + 0.3, { from: 300, to: 2600, rise: 0.13, hold: 0.2, gain: 0.14 });
      kyuin(t + 0.58, { from: 340, to: 3100, rise: 0.15, hold: 0.7, gain: 0.15, vib: 26 });
      chord(t + 0.58, [36, 40, 43, 48, 52], 1.6, 0.05);
      rumble(t, 1.6, 0.5);
      noise(t, 1.0, { gain: 0.16, f0: 300, f1: 9000, q: 0.6 });
      tone(70, t, 0.6, { type: "sine", gain: 0.35, slideTo: 40 });
    },
    // 予告(1青 2赤 3金 4虹)。段階が上がるほど音が増える
    yokoku(lv) {
      if (!ctx) return;
      const t = now();
      if (lv >= 4) { tone(400, t, 0.5, { type: "sawtooth", gain: 0.1, slideTo: 2400, lp: 6000 }); tone(800, t + 0.1, 0.45, { type: "square", gain: 0.05, slideTo: 3200, lp: 6000 }); noise(t, 0.5, { gain: 0.12, f0: 1000, f1: 9000 }); return; }
      const notes = [[31, 36], [28, 33, 40], [31, 36, 43, 48]][lv - 1];
      arp(notes, t, 0.07, { type: "sine", gain: 0.14, dur: 0.3 });
      if (lv === 3) tone(hz(55), t + 0.3, 0.6, { type: "triangle", gain: 0.08 });
    },
    // 大将の割り込み画面
    cutIn() { if (!ctx) return; const t = now(); noise(t, 0.35, { gain: 0.25, f0: 600, f1: 7000, q: 0.8 }); tone(90, t + 0.12, 0.3, { type: "sine", gain: 0.35, slideTo: 45 }); },
    // 金・虹のため(蓋が震えている間)
    reachStart(rainbow) {
      if (!ctx) return;
      const t = now(), dur = rainbow ? 1.0 : 0.65;
      reachNodes.push(tone(220, t, dur, { type: "sawtooth", gain: 0.06, slideTo: rainbow ? 1760 : 880, lp: 3000, attack: 0.05 }));
      for (let i = 0; i < (rainbow ? 12 : 7); i++) tone(hz(36 + i), t + i * (dur / (rainbow ? 12 : 7)), 0.06, { type: "square", gain: 0.04, lp: 4000 });
    },
    reachStop() { reachNodes = []; },
    // プツン(この後は無音)
    cut() {
      if (!ctx) return;
      const t = now(); tone(1800, t, 0.03, { type: "square", gain: 0.2 });
      bgmBus.gain.setValueAtTime(0, t + 0.03); sfx.gain.setValueAtTime(0, t + 0.04);
    },
    // 無音のあとの大爆発
    boom() {
      if (!ctx) return;
      const t = now(); sfx.gain.cancelScheduledValues(t); sfx.gain.setValueAtTime(0.9, t); bgmBus.gain.setValueAtTime(0.22, t + 1.2);
      noise(t, 1.4, { gain: 0.5, type: "lowpass", f0: 4000, f1: 120, q: 0.3 });
      tone(120, t, 1.0, { type: "sine", gain: 0.6, slideTo: 32 });
      S.reveal(4);
    },
    rushIn() { if (!ctx) return; const t = now(); kyuin(t, { from: 300, to: 2400, rise: 0.14, hold: 0.3, gain: 0.13 }); kyuin(t + 0.32, { from: 300, to: 2800, rise: 0.14, hold: 0.4, gain: 0.14 }); rumble(t, 1.0, 0.35); arp([24, 28, 31, 36, 31, 36, 40, 43, 48], t, 0.07, { type: "square", gain: 0.08, dur: 0.18, lp: 5000 }); [36, 40, 43, 48].forEach(n => tone(hz(n), t + 0.63, 0.9, { type: "sawtooth", gain: 0.04, lp: 5000 })); noise(t + 0.6, 0.6, { gain: 0.15, f0: 8000, q: 0.4 }); },
    rushKeep() { if (!ctx) return; arp([31, 36, 40, 43], now(), 0.06, { type: "square", gain: 0.07, dur: 0.2, lp: 5000 }); },
    rushEnd() { if (!ctx) return; arp([31, 28, 24, 19], now(), 0.12, { type: "triangle", gain: 0.12, dur: 0.3 }); },
    // 皿が流れてしまった
    flow() { if (!ctx) return; const t = now(); tone(hz(7), t, 0.25, { type: "triangle", gain: 0.12, slideTo: hz(0) }); },
    count(n) { if (!ctx) return; tone(hz(n > 0 ? 24 : 36), now(), n > 0 ? 0.15 : 0.5, { type: "square", gain: 0.1, lp: 3000 }); },
    tick() { if (!ctx) return; tone(hz(48), now(), 0.03, { type: "square", gain: 0.04, lp: 5000 }); },
    // 結果の「本日の設定は…」のドラムロール
    drumroll(sec) { if (!ctx) return; const t = now(); for (let i = 0; i < sec * 24; i++) noise(t + i / 24, 0.05, { gain: 0.06 + 0.12 * (i / (sec * 24)), type: "bandpass", f0: 260, q: 1.2 }); },
    hit(big) { if (!ctx) return; const t = now(); noise(t, 0.6, { gain: 0.35, type: "lowpass", f0: 3000, f1: 200 }); tone(100, t, 0.4, { type: "sine", gain: 0.45, slideTo: 40 }); if (big) S.reveal(4); else S.reveal(2); },

    // BGM(normal / rush / null で止める)
    bgm(mode) {
      if (!ctx || mode === bgmMode) return;
      bgmMode = mode; clearInterval(bgmTimer); bgmTimer = 0;
      if (!mode) return;
      bgmStep = 0; bgmNext = now() + 0.05;
      bgmTimer = setInterval(schedule, 25);
    },
  };

  setInterval(() => {
    if (ctx && ctx.state === "running" && !bgmMode && !capturing && ctx.currentTime > soundUntil + 2) { ctx.suspend(); session("auto"); }
  }, 1000);

  // 16分音符で先読みして並べる
  const CHORDS = [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]];
  function schedule() {
    const rush = bgmMode === "rush", bpm = rush ? 152 : 124, sixteenth = 60 / bpm / 4;
    while (bgmNext < now() + 0.12) {
      const s = bgmStep % 64, bar = Math.floor(s / 16), b = s % 16, ch = CHORDS[bar], t = bgmNext;
      if (b % 4 === 0) tone(hz(ch[0] - 24), t, sixteenth * 3, { type: rush ? "sawtooth" : "triangle", gain: rush ? 0.16 : 0.2, lp: 600, bus: bgmBus });
      if (rush && b % 4 === 0) tone(110, t, 0.12, { type: "sine", gain: 0.5, slideTo: 40, bus: bgmBus });
      if (b % 2 === 1) noise(t, 0.04, { gain: rush ? 0.12 : 0.07, f0: 9000, q: 0.5, bus: bgmBus });
      if (rush || b % 2 === 0) {
        const n = ch[(b >> (rush ? 0 : 1)) % 3] + (b >= 8 ? 12 : 0);
        tone(hz(n + 12), t, sixteenth * 0.9, { type: "square", gain: rush ? 0.06 : 0.045, lp: rush ? 3500 : 2200, bus: bgmBus });
      }
      bgmNext += sixteenth; bgmStep++;
    }
  }

  global.Sound = S;
})(window);
