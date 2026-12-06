// DOPA打☆ 本体。流れてくる皿のお題を打つと、フタが開いて皿の色(=当たり)が出る。
(function () {
  let W = 1280, H = 720, TALL = false;   // TALL=スマホ縦向きの並び
  let INPUT = "roma", KANA = false, NATIVE = false;   // INPUT=選んだ入力(kana/native/roma)。KANA=画面のかなキーボード、NATIVE=スマホのキーボード(縦向きのときだけ)
  const TOUCH = matchMedia("(pointer: coarse)").matches;
  // ページが画面のいちばん下まであるか(Claudeアプリの中・ホーム画面から全画面で開いたとき)。
  // ブラウザのタブで開いたときは、下にブラウザのバーがあるので、キーボードの下を空けない
  const FULL_BLEED = (() => { try { return window.self !== window.top; } catch (e) { return true; } })()
    || navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  const $ = id => document.getElementById(id);
  const stage = $("stage"), game = $("game"), lane = $("lane"), belt = $("belt");
  const fx = Fx.createFx($("fx"), W, H);

  /* ---------- 決まりごと ---------- */
  const TIERS = [
    { name: "白", price: 100 }, { name: "青", price: 300 }, { name: "赤", price: 500 }, { name: "金", price: 1500 }, { name: "虹", price: 5000 },
  ];
  const TIER_COLORS = ["#ffffff", "#7cc0ff", "#ff6b7d", "#ffe066", "#ffffff"];
  const GAME_SEC = 90, PLATE_W = 150;
  let GAP = 300;
  const SETTEI_W = [30, 25, 20, 12, 8, 5];                  // 設定1〜6の出やすさ
  const SETTEI_MUL = [1, 1.12, 1.25, 1.45, 1.7, 2.1];       // 金・虹の出やすさ(設定ごと)
  const FREEZE_P = [1 / 500, 1 / 420, 1 / 350, 1 / 300, 1 / 240, 1 / 160];   // 1皿ごとのフリーズの確率
  const REVIVE_P = 1 / 3;                                   // 虹のうち、いったん白に見せてから化ける割合
  const RUSH_ENTRY = 8, RUSH_SET = 5, RUSH_KEEP = 0.6;      // ノーミス8皿で突入・5皿ごとに60%で継続
  const FULL_N = 5, FULL_BONUS = 3000;                      // 5皿つづけて赤以上で満腹コンボ
  const CUT_LINES = { 2: ["お、それいくかい", "へい、まいど"], 3: ["いいのが入ってるよ", "目利きだねぇ"], 4: ["……今日いちばんのネタだ", "これは、出るぞ"] };
  const IS_LOCAL = location.protocol === "file:" || ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  const DEMO = IS_LOCAL && new URLSearchParams(location.search).has("demo");   // 公開したページでは当たりを仕込めないようにする
  // シェアするときに貼る、このゲームのURL(公開先が決まったらここに入れる。空なら開いているページのURL)
  const SHARE_URL = "https://ikurukondo.github.io/sushi-dadada/";
  const LOG = [];
  const log = (ev, o = {}) => { if (DEMO) LOG.push({ t: Math.round(performance.now()), ev, ...o }); };

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const pick = a => a[(Math.random() * a.length) | 0];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pickW = w => { const s = w.reduce((a, b) => a + b, 0); let r = Math.random() * s; for (let i = 0; i < w.length; i++) { r -= w[i]; if (r < 0) return i; } return w.length - 1; };
  const yen = n => "¥" + Math.round(n).toLocaleString("ja-JP");
  const retrigger = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

  /* ---------- 画面の大きさ合わせ ---------- */
  let scale = 1;
  // 横長(パソコン)は 1280×720、縦長(スマホ)は幅720で高さを画面に合わせる
  function layout() {
    TALL = innerHeight > innerWidth * 1.15;
    W = TALL ? 720 : 1280;
    H = TALL ? Math.max(1280, Math.round(720 * innerHeight / innerWidth)) : 720;
    GAP = TALL ? 240 : 300;
    stage.classList.toggle("tall", TALL);
    KANA = TALL && INPUT === "kana"; stage.classList.toggle("mode-kana", KANA);
    NATIVE = TALL && INPUT === "native"; stage.classList.toggle("mode-native", NATIVE);
    stage.style.width = W + "px"; stage.style.height = H + "px";
    // スマホのキーボードは画面の下を覆うので、その分を空けてゲームを上に詰める(高さが分かればそれ、分からなければ画面の45%)
    let kb = !TALL ? 0 : KANA ? (FULL_BLEED ? 520 : 402) : Math.round(Math.min(540, Math.max(420, H * 0.34)));   // かな: キー4段(390)＋下の空き(全画面130・タブ12)
    if (NATIVE) {
      const vv = window.visualViewport, cover = vv ? innerHeight - vv.height : 0;
      kb = cover > 120 ? Math.round(cover * 720 / innerWidth) : Math.round(H * 0.45);
    }
    stage.style.setProperty("--kb", kb + "px");
    fx.resize(W, H);
    scale = Math.min(innerWidth / W, innerHeight / H);
    stage.style.transform = `scale(${scale})`;
    const tap = TALL || TOUCH;
    $("startText").textContent = tap ? "タップで開店" : "スペースキーで開店";
    $("rKeysText").textContent = tap ? "タップでもう一度" : "スペースでもう一度　・　Esc でタイトルへ";
    $("rotate").hidden = !(TOUCH && !TALL);
  }
  addEventListener("resize", layout); layout();
  if (window.visualViewport) visualViewport.addEventListener("resize", () => { if (NATIVE) layout(); });
  function at(el) {
    const s = stage.getBoundingClientRect(), r = el.getBoundingClientRect();
    return { x: (r.left + r.width / 2 - s.left) / scale, y: (r.top + r.height / 2 - s.top) / scale, r: (r.right - s.left) / scale };
  }

  /* ---------- 状態 ---------- */
  let G, runId = 0;
  function newState() {
    return {
      state: "title", timeLeft: GAME_SEC, elapsed: 0, beltX: 0,
      plates: [], active: null, typer: null,
      money: 0, moneyShown: 0,
      combo: 0, maxCombo: 0, keys: 0, misses: 0, typeTime: 0,
      noMiss: 0, redStreak: 0, rush: 0, rushLeft: 0, rushPending: false,
      settei: 1, skillKps: 3, skillAcc: 0.9,
      counts: { t: [0, 0, 0, 0, 0], revive: 0, freeze: 0, rushSets: 0, full: 0, flowed: 0, plates: 0 },
      block: 0, chain: Promise.resolve(), forceNext: [], forceFreeze: false, forcedRainbow: 0, resultReady: false,
    };
  }
  G = newState();

  /* ---------- 抽選 ---------- */
  function weights() {
    const w = [52, 28, 13, 5.5, 1.5];
    // 速く正確に打てているほど、赤・金・虹が出やすい
    const s = clamp((G.skillKps - 2.5) / 4.5, 0, 1) * (0.4 + 0.6 * clamp((G.skillAcc - 0.8) / 0.2, 0, 1));
    for (let t = 2; t <= 4; t++) w[t] *= 1 + s * 1.2;
    const m = SETTEI_MUL[G.settei - 1]; w[3] *= m; w[4] *= m;
    if (G.rush) { w[0] *= 0.35; for (let t = 2; t <= 4; t++) w[t] *= 2; }
    return w;
  }
  // 予告の強さ(0なし 1青 2赤 3金 4虹)。白でも赤く光ることがある(外れ)
  function yokokuLevel(shown) {
    const r = Math.random();
    if (shown === 4) return 4;
    if (shown === 3) return r < .7 ? 3 : r < .85 ? 2 : 0;
    if (shown === 2) return r < .45 ? 2 : r < .65 ? 1 : 0;
    if (shown === 1) return r < .25 ? 1 : 0;
    return r < .05 ? 2 : r < .12 ? 1 : 0;
  }
  function roll(p, force) {
    if (!force && G.forcedRainbow > 0) { G.forcedRainbow--; force = "rainbowQuiet"; }
    let tier, revive = false;
    if (force === "red") tier = 2;
    else if (force === "gold") tier = 3;
    else if (force === "rainbow" || force === "rainbowQuiet") tier = 4;
    else if (force === "revive") { tier = 4; revive = true; }
    else { tier = pickW(weights()); revive = tier === 4 && Math.random() < REVIVE_P; }
    p.tier = tier; p.revive = revive; p.shown = revive ? 0 : tier;
    p.yk = force === "red" ? 2 : force === "gold" ? 3 : yokokuLevel(p.shown);
    p.noCut = force === "rainbowQuiet";
    p.locked = !!force;
    if (force) log("roll", { tier, revive, yk: p.yk, force });
  }

  /* ---------- 皿 ---------- */
  function spawn(x) {
    const w = Words.next(G.elapsed, G.rush > 0);
    const el = document.createElement("div");
    el.className = "plate";
    el.innerHTML = `<div class="body"><div class="dish"></div><div class="neta"></div><div class="lid"></div><div class="tag"></div></div>`;
    el.querySelector(".neta").textContent = w.e;
    el.querySelector(".tag").textContent = w.d;
    lane.appendChild(el);
    const p = { w, el, x, done: false, keys: 0, miss: 0, t0: 0 };
    roll(p, G.forceNext.shift());
    G.plates.push(p);
    place(p);
    return p;
  }
  const place = p => { p.el.style.transform = `translateX(${p.x.toFixed(1)}px)`; };
  function removePlate(p) { p.el.remove(); G.plates = G.plates.filter(q => q !== p); }
  function setTier(p, t) { p.el.classList.remove("t0", "t1", "t2", "t3", "t4"); p.el.classList.add("t" + t); }
  function openLid(p, t) { p.el.classList.add("open"); setTier(p, t); }
  const dishAt = p => at(p.el.querySelector(".dish"));

  /* ---------- 毎フレーム ---------- */
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (G.state === "play") step(dt);   // 演出の間も時間と皿は止めない(打ち続けられる)
    if (G.moneyShown !== G.money) {
      const d = G.money - G.moneyShown;
      G.moneyShown += Math.abs(d) < 5 ? d : d * Math.min(1, dt * 9);
      $("money").textContent = yen(G.moneyShown);
    }
    requestAnimationFrame(loop);
  }
  function step(dt) {
    G.timeLeft = Math.max(0, G.timeLeft - dt); G.elapsed += dt;
    const live = G.plates.filter(p => !p.done);
    let speed = (105 + 35 * Math.min(1, G.elapsed / GAME_SEC)) * (TALL ? 0.62 : 1);   // スマホは親指なのでゆっくり
    if (G.active && G.active.x > W - PLATE_W - 20) speed *= 5;   // お題の皿がまだ画面に入りきっていなければ早送り
    else if (!live.some(p => p.x < W - PLATE_W)) speed *= 3;
    G.beltX += speed * dt; belt.style.backgroundPositionX = `${(-G.beltX).toFixed(1)}px`;
    for (const p of live) { p.x -= speed * dt; place(p); }
    const right = live.length ? Math.max(...live.map(p => p.x)) : -Infinity;
    if (right < W + 40 - GAP) spawn(live.length ? right + GAP : W + 20);

    if (G.active && G.active.x < -PLATE_W + 10) flow(G.active);
    if (!G.active) {
      const cand = G.plates.filter(p => !p.done).sort((a, b) => a.x - b.x)[0];
      if (cand) activate(cand);   // 画面の外でも、お題はすぐ出す
    }
    $("timerFill").style.transform = `scaleX(${Math.min(1, G.timeLeft / GAME_SEC)})`;
    $("timerNum").textContent = Math.ceil(G.timeLeft);
    document.querySelector(".timer").classList.toggle("low", G.timeLeft <= 10);
    if (G.timeLeft <= 0) endGame();
  }

  function activate(p) {
    log("activate", { word: p.w.d, tier: p.tier, revive: p.revive, yk: p.yk });
    G.active = p; p.el.classList.add("active");
    G.typer = NATIVE ? new Kana.NativeTyper(p.w.k) : KANA ? new Kana.Typer(p.w.k) : new Romaji.Typer(p.w.k); p.keys = 0; p.miss = 0; p.t0 = 0;
    if (NATIVE) { nLast = null; setTimeout(nativeEval, 0); }   // 前のお題の続きで先に打っていた字も読む
    renderPrompt();
    if (p.yk) yokoku(p);
  }
  function yokoku(p) {
    const lv = p.yk;
    p.el.querySelector(".lid").dataset.yk = lv;
    Sound.yokoku(lv);
    if (lv >= 3) edge(lv === 4 ? "rainbow" : "gold"); else if (lv === 2) edge("red");
    const cut = !p.noCut && (lv === 4 || (lv === 3 && Math.random() < .5) || (lv === 2 && Math.random() < .15));
    if (cut) cutIn(lv);
  }

  /* ---------- 打鍵 ---------- */
  function handleChar(ch) {
    const p = G.active; if (!p) return;
    const ok = G.typer.key(ch);
    if (ok === null) return;
    if (!p.t0) p.t0 = performance.now();
    if (ok) {
      G.combo++; G.keys++; p.keys++;
      if (G.combo > G.maxCombo) G.maxCombo = G.combo;
      Sound.key(G.combo);
      renderPrompt(); renderCombo(); setHeat();
      const c = at($("pTyped")), heat = +game.dataset.heat || 0;
      fx.burst(c.r, c.y, { n: 3 + heat * 2, colors: [["#ffe066", "#fff"], Fx.RED, Fx.GOLD, Fx.RAINBOW][heat], spd: 170, life: .35, size: 2.2, gravity: 300 });
      if (G.typer.done()) completePlate(p);
    } else {
      G.misses++; p.miss++; G.combo = 0;
      Sound.click(); Sound.miss(); renderCombo(); setHeat();
      if (KANA && ch !== "MOD") { const m = $("missChar"); m.textContent = ch; retrigger(m, "go"); }
      retrigger($("prompt"), "miss");
    }
  }

  function completePlate(p) {
    p.done = true; p.el.classList.remove("active"); p.el.classList.add("done");
    const dur = Math.max(0.3, (performance.now() - p.t0) / 1000);
    G.typeTime += dur;
    G.skillKps = G.skillKps * .7 + (p.keys * (G.kana ? 2 : 1) / dur) * .3;
    G.skillAcc = G.skillAcc * .7 + (p.keys / (p.keys + p.miss)) * .3;
    G.noMiss = p.miss ? 0 : G.noMiss + 1;
    G.counts.plates++;
    G.active = null; G.typer = null; renderPrompt();
    Sound.plateDone();
    const c = dishAt(p); fx.burst(c.x, c.y - 40, { n: 10, colors: ["#fff", "#ffe066"], spd: 240, life: .4 });
    const freeze = G.forceFreeze || Math.random() < FREEZE_P[G.settei - 1];
    G.forceFreeze = false;
    if (freeze) queueFx(() => freezeSeq(p));
    else if (p.revive) queueFx(() => reviveSeq(p));
    else if (p.tier === 4) queueFx(() => rainbowSeq(p));
    else if (p.tier === 3) goldSeq(p);
    else { openLid(p, p.tier); revealFx(p, p.tier); afterReveal(p, p.tier); }
    if (!G.rush) normalMarquee();
  }

  function flow(p) {
    p.done = true; p.el.classList.remove("active"); p.el.classList.add("flowed");
    setTimeout(() => removePlate(p), 400);
    G.active = null; G.typer = null; renderPrompt();
    if (NATIVE) nativeSkip();   // 流れたお題に打っていた字は捨てる
    G.combo = 0; G.noMiss = 0; G.redStreak = 0; G.counts.flowed++;
    renderCombo(); setHeat(); Sound.flow();
    fx.text(TALL ? 90 : 110, at(lane).y + 105, "流れた…", "#9a9a9a", 30);
    if (!G.rush) normalMarquee();
  }

  /* ---------- 皿の色が出たとき ---------- */
  function revealFx(p, tier, silent) {
    const c = dishAt(p);
    if (!silent) Sound.reveal(tier);
    if (tier === 0) fx.burst(c.x, c.y, { n: 8, colors: ["#fff"], spd: 180, life: .4 });
    if (tier === 1) { fx.burst(c.x, c.y, { n: 18, colors: Fx.BLUE, spd: 260, life: .5 }); fx.ring(c.x, c.y, "#5ab4ff", 90, 6); }
    if (tier === 2) { fx.burst(c.x, c.y, { n: 34, colors: Fx.RED, spd: 420, life: .7 }); fx.ring(c.x, c.y, "#ff3b55", 120, 8); shake(); }
    if (tier === 3) {
      fx.burst(c.x, c.y, { n: 90, colors: Fx.GOLD, spd: 640, life: 1, size: 3.6 });
      fx.burst(c.x, c.y, { n: 16, colors: Fx.GOLD, spd: 300, life: .9, kind: "star", size: 9, gravity: 200 });
      fx.ring(c.x, c.y, "#ffc93c", 240, 12); flash("gold"); shake(); glow("fx-gold", 2200);
    }
    if (tier === 4) {
      fx.burst(c.x, c.y, { n: 150, colors: Fx.RAINBOW, spd: 820, life: 1.3, size: 4 });
      fx.burst(c.x, c.y, { n: 30, colors: Fx.RAINBOW, spd: 360, life: 1.2, kind: "star", size: 12, gravity: 160 });
      fx.ring(c.x, c.y, "#fff", 340, 16); fx.ring(c.x, c.y, "#a07bff", 220, 10);
      flash("rainbow"); shake("l"); glow("fx-rainbow", 3200); fx.rain(Fx.RAINBOW, 110);
    }
  }

  function afterReveal(p, tier) {
    const price = TIERS[tier].price;
    G.money += price; retrigger($("money"), "bump");
    G.counts.t[tier]++; renderStack(tier);
    const c = dishAt(p);
    fx.text(c.x, c.y - 70, "+" + yen(price), TIER_COLORS[tier], tier >= 3 ? 46 : 32);
    setTimeout(() => { p.el.classList.add("eaten"); setTimeout(() => removePlate(p), 650); }, tier >= 3 ? 900 : 450);

    if (tier >= 2) {
      if (++G.redStreak >= FULL_N) {
        G.redStreak = 0; G.money += FULL_BONUS; G.counts.full++;
        banner("満腹コンボ", `${FULL_N}皿つづけて赤以上　+${yen(FULL_BONUS)}`, "gold"); fx.rain(Fx.GOLD, 80); Sound.rushKeep();
      }
    } else G.redStreak = 0;

    if (G.state !== "play") return;
    if (G.rush) {
      if (--G.rushLeft <= 0) {
        if (Math.random() < RUSH_KEEP) {
          G.rush++; G.rushLeft = RUSH_SET; G.counts.rushSets++;
          banner("継続", `特上RUSH ${G.rush}セット目`, "rainbow"); Sound.rushKeep(); flash("rainbow"); fx.rain(Fx.RAINBOW, 60);
        } else { endRush(); return; }
      }
      rushMarquee();
    } else if (!G.rushPending && (G.noMiss >= RUSH_ENTRY || (tier === 3 && Math.random() < .2) || (tier === 4 && Math.random() < .5))) {
      G.rushPending = true; queueFx(rushIn);
    }
  }

  // 大きな演出を順番に1つずつ流す。演出の間も打つ手・時間・皿は止めない
  function queueFx(fn) {
    const id = runId, st = G;
    st.chain = st.chain.then(() => (id === runId ? fn() : null)).catch(e => console.error(e));
  }

  // 金: フタが震えてから開く(打つ手は止めない)
  function goldSeq(p) {
    const id = runId;
    p.el.classList.add("reach"); Sound.reachStart(false);
    setTimeout(() => {
      if (id !== runId) return;
      p.el.classList.remove("reach"); openLid(p, 3); revealFx(p, 3); afterReveal(p, 3);
    }, 650);
  }
  // 虹: 画面を止めて、ためてから開く
  async function rainbowSeq(p) {
    const id = runId, quick = p.noCut; log("rainbow", { quick });
    p.el.classList.add("reach"); Sound.reachStart(true); edge("rainbow");
    await sleep(quick ? 450 : 1000); if (id !== runId) return;
    p.el.classList.remove("reach"); openLid(p, 4); revealFx(p, 4);
    if (!quick) word("極上", `虹皿　+${yen(TIERS[4].price)}`, "rainbow");
    afterReveal(p, 4);
    await sleep(quick ? 650 : 1600);
  }
  // 復活: 白皿 → 皿がちらつく → プツンと画面が切れる → 無音 → 大爆発で虹に化ける
  async function reviveSeq(p) {
    const id = runId; log("revive");
    openLid(p, 0); revealFx(p, 0);
    await sleep(520); if (id !== runId) return;
    p.el.classList.add("dying"); Sound.yokoku(2);
    await sleep(560); if (id !== runId) return;
    Sound.cut(); lane.classList.add("crt"); setTimeout(() => { if (id === runId) $("ovBlack").classList.add("on"); }, 300);
    await sleep(1350); if (id !== runId) return;
    lane.classList.remove("crt"); $("ovBlack").classList.remove("on"); p.el.classList.remove("dying");
    const f = $("ovFlash"); f.className = "ov-flash long rainbow"; retrigger(f, "go");
    Sound.boom(); shake("xl"); edge("rainbow"); glow("fx-rainbow", 4200);
    setTier(p, 4);
    const c = dishAt(p);
    fx.burst(c.x, c.y, { n: 240, colors: Fx.RAINBOW, spd: 1150, life: 1.5, size: 4.4, gravity: 520 });
    fx.burst(c.x, c.y, { n: 60, colors: ["#fff", "#fff7c9"], spd: 1500, life: .7, size: 3, gravity: 0 });
    fx.burst(c.x, c.y, { n: 40, colors: Fx.RAINBOW, spd: 420, life: 1.4, kind: "star", size: 12, gravity: 140 });
    fx.ring(c.x, c.y, "#fff", 520, 22);
    setTimeout(() => fx.ring(c.x, c.y, "#ff4d7a", 420, 16), 110);
    setTimeout(() => fx.ring(c.x, c.y, "#ffa040", 320, 12), 230);
    fx.rain(Fx.RAINBOW, 150);
    word("化けた！", `白皿 → 虹皿　+${yen(TIERS[4].price)}`, "rainbow", true);
    G.counts.revive++;
    afterReveal(p, 4);
    await sleep(2300);
  }
  // フリーズ: 真っ暗で全部止まる → 流れている皿がぜんぶ虹になる
  async function freezeSeq(p) {
    const id = runId; log("freeze");
    await sleep(250); if (id !== runId) return;
    Sound.cut(); $("ovBlack").classList.add("on");
    await sleep(1400); if (id !== runId) return;
    $("ovBlack").classList.remove("on");
    flash("rainbow"); Sound.boom(); shake("xl"); glow("fx-rainbow", 4500); fx.rain(Fx.RAINBOW, 170);
    word("大将の\n気まぐれ", "流れている皿が、ぜんぶ虹に", "rainbow", true);
    G.counts.freeze++;
    G.plates.filter(q => !q.done).forEach(q => {
      q.tier = 4; q.shown = 4; q.revive = false; q.yk = 4; q.noCut = true; q.locked = true;
      q.el.querySelector(".lid").dataset.yk = 4;
    });
    G.forcedRainbow += 2;
    openLid(p, 4); revealFx(p, 4, true); afterReveal(p, 4);
    await sleep(2600);
  }
  async function rushIn() {
    log("rushIn");
    if (G.state !== "play") { G.rushPending = false; return; }
    G.rush = 1; G.rushLeft = RUSH_SET; G.counts.rushSets++; G.noMiss = 0; G.rushPending = false;
    game.classList.add("is-rush"); rushMarquee();
    flash("rainbow"); shake("l"); fx.rain(Fx.RAINBOW, 120); Sound.rushIn(); Sound.bgm("rush");
    word("特上\nRUSH", `金と虹が出やすい　・　${RUSH_SET}皿ごとに継続 ${Math.round(RUSH_KEEP * 100)}%`, "rainbow", true);
    G.plates.filter(p => !p.done && p !== G.active && !p.locked).forEach(p => roll(p));   // 待っている皿も引き直す
    await sleep(1700);
  }
  function endRush() {
    G.rush = 0; G.rushLeft = 0; game.classList.remove("is-rush");
    banner("RUSH終了", "", "gray"); Sound.rushEnd(); Sound.bgm("normal"); normalMarquee();
  }

  /* ---------- 表示 ---------- */
  function renderPrompt() {
    const p = G.active;
    document.querySelectorAll(".next, .hint").forEach(b => b.classList.remove("next", "hint"));
    if (!p || !G.typer) { ["pDisp", "pKana", "pTyped", "pPend", "pWrong", "pRest"].forEach(id => { $(id).textContent = ""; }); return; }
    $("pDisp").textContent = p.w.d; $("pKana").textContent = p.w.k;
    const g = G.typer.guide(); $("pTyped").textContent = g.typed; $("pPend").textContent = g.pend || ""; $("pWrong").textContent = g.wrong || ""; $("pRest").textContent = g.rest;
    fitText($("pDisp"), TALL ? 62 : 64); fitText($("pRoma"), KANA || NATIVE ? 56 : 40);
  }
  // ミスの揺れが終わったら赤い色も戻す
  $("prompt").addEventListener("animationend", () => $("prompt").classList.remove("miss"));
  // はみ出す長いお題は字を小さくする
  function fitText(el, base) {
    el.style.fontSize = base + "px";
    const over = el.scrollWidth / el.clientWidth;
    if (over > 1) el.style.fontSize = Math.floor(base / over) + "px";
  }
  const MILESTONES = [30, 80, 150];
  function renderCombo() {
    const el = $("combo"); el.textContent = G.combo;
    if (G.combo) retrigger(el, "pop");
    if (MILESTONES.includes(G.combo) || (G.combo > 150 && G.combo % 100 === 0)) {
      banner(`${G.combo}コンボ`, "", G.combo >= 150 ? "rainbow" : "gold"); Sound.rushKeep();
    }
  }
  function setHeat() { game.dataset.heat = G.combo >= 150 ? 3 : G.combo >= 80 ? 2 : G.combo >= 30 ? 1 : 0; }
  function renderStack(bump) {
    $("stack").innerHTML = TIERS.map((t, i) => `<div class="chip${i === bump ? " bump" : ""}"><span class="d t${i}"></span>×${G.counts.t[i]}</div>`).join("");
  }
  function marquee(text, mode = "") { const m = $("marquee"); m.className = "marquee " + mode; $("marqueeText").textContent = text; }
  const normalMarquee = () => marquee(`ノーミス ${Math.min(G.noMiss, RUSH_ENTRY)} / ${RUSH_ENTRY} 皿で　特上RUSH`);
  const rushMarquee = () => marquee(`特上RUSH ${G.rush}セット目　のこり ${G.rushLeft} 皿　継続率 ${Math.round(RUSH_KEEP * 100)}%`, "rush");

  function flash(kind) { const el = $("ovFlash"); el.className = "ov-flash " + kind; retrigger(el, "go"); }
  function edge(c) { const el = $("ovEdge"); el.dataset.c = c; retrigger(el, "go"); }
  let glowTimer = 0;
  function glow(cls, ms) { game.classList.remove("fx-gold", "fx-rainbow"); game.classList.add(cls); clearTimeout(glowTimer); glowTimer = setTimeout(() => game.classList.remove(cls), ms); }
  function shake(kind) { game.classList.remove("shake", "shake-l", "shake-xl"); retrigger(game, kind === "xl" ? "shake-xl" : kind === "l" ? "shake-l" : "shake"); }
  function word(text, sub = "", c = "gold", long = false) {
    const el = $("ovWord"), len = Math.max(...text.split("\n").map(l => l.length));
    el.dataset.c = c;
    $("ovWordBack").textContent = text; $("ovWordFront").textContent = text;
    const lines = text.split("\n").length, base = len <= 2 ? 170 : len === 3 ? 150 : len === 4 ? 130 : len === 5 ? 115 : 100;
    el.style.setProperty("--fs", Math.round(base * (lines > 1 ? 0.72 : 1) * (TALL ? 0.9 : 1)) + "px");
    $("ovWordSub").textContent = sub; $("ovWordSub").style.display = sub ? "" : "none";
    el.classList.toggle("long", long); retrigger(el, "go");
  }
  function banner(text, sub = "", c = "gold") {
    const el = $("ovBanner"); el.dataset.c = c;
    $("ovBannerText").textContent = text; $("ovBannerSub").textContent = sub; $("ovBannerSub").style.display = sub ? "" : "none";
    retrigger(el, "go");
  }
  function cutIn(lv) { Sound.cutIn(); const el = $("ovCut"); el.dataset.c = lv; $("ovCutText").textContent = pick(CUT_LINES[lv]); retrigger(el, "go"); }
  let toastTimer = 0;
  function toast(t) { const el = $("toast"); el.textContent = t; el.classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("on"), 1800); }
  function show(id) { ["scrTitle", "scrCount", "scrResult"].forEach(k => $(k).classList.toggle("on", k === id)); stage.classList.toggle("playing", !id); }
  function clearOverlays() {
    ["ovWord", "ovFlash", "ovEdge", "ovCut", "ovBanner"].forEach(id => $(id).classList.remove("go"));
    $("ovBlack").classList.remove("on");
    game.classList.remove("crt", "is-rush", "fx-gold", "fx-rainbow", "shake", "shake-l", "shake-xl");
    fx.clear();
  }

  /* ---------- 流れ(はじめ → カウント → 遊ぶ → 結果) ---------- */
  function reset() {
    runId++;
    G = newState();
    const v = DEMO ? +$("demoSettei").value : 0;
    G.settei = v || pickW(SETTEI_W) + 1;
    G.kana = KANA || NATIVE;
    $("prompt").classList.toggle("kana", KANA || NATIVE);
    nativeReset();
    lane.querySelectorAll(".plate").forEach(el => el.remove());
    clearOverlays();
    game.dataset.heat = 0;
    for (let x = W * 0.5; x < W + GAP; x += GAP) spawn(x);
    $("money").textContent = yen(0); $("combo").textContent = "0";
    $("timerFill").style.transform = "scaleX(1)"; $("timerNum").textContent = GAME_SEC;
    document.querySelector(".timer").classList.remove("low");
    renderPrompt(); renderStack(-1); marquee("いらっしゃい");
  }
  async function startCount() {
    reset();
    const id = runId, el = $("countNum");
    G.state = "count"; show("scrCount");
    for (const n of [3, 2, 1]) {
      el.className = ""; el.textContent = n; retrigger(el, "go"); Sound.count(n);
      await sleep(650); if (id !== runId) return;
    }
    el.className = "word"; el.textContent = "へい、らっしゃい！"; retrigger(el, "go"); Sound.count(0);
    await sleep(700); if (id !== runId) return;
    show(null); G.state = "play"; Sound.bgm("normal"); normalMarquee();
  }
  async function endGame() {
    const id = runId;
    G.state = "end"; G.active = null; G.typer = null; renderPrompt();
    Sound.bgm(null); Sound.count(0);
    word("おあいそ！", "時間です", "gold");
    await Promise.race([G.chain, sleep(4000)]); if (id !== runId) return;
    await sleep(1500); if (id !== runId) return;
    showResult();
  }
  function toTitle() {
    runId++; Sound.bgm(null);
    G = newState();
    lane.querySelectorAll(".plate").forEach(el => el.remove());
    clearOverlays(); renderPrompt();
    show("scrTitle");
  }

  function titleOf(acc, kps) {
    const c = G.counts;
    const list = [
      ["ur", "大将のお気に入り", c.freeze > 0],
      ["ur", "虹を食べ尽くした人", c.t[4] >= 5],
      ["ssr", "化けネタの申し子", c.revive >= 2],
      ["ssr", "特上RUSHの覇者", c.rushSets >= 4],
      ["ssr", "回転レーンの支配者", G.money >= 40000],
      ["sr", "金皿ハンター", c.t[3] >= 5],
      ["sr", "満腹コンボの使い手", c.full >= 1],
      ["sr", "指が止まらない", kps >= 6],
      ["r", "常連さん", G.money >= 15000],
      ["r", "ノーミス職人", acc >= 0.98 && c.plates >= 10],
      ["r", "虹を見た", c.t[4] >= 1],
      ["n", "まぐろ一筋", c.plates >= 10 && c.t[0] / c.plates >= 0.6],
      ["n", "ふらっと一見さん", true],
    ];
    return list.find(x => x[2]);
  }

  async function showResult() {
    const id = runId;
    G.state = "result"; G.resultReady = false;
    clearOverlays(); show("scrResult");
    const acc = G.keys + G.misses ? G.keys / (G.keys + G.misses) : 0;
    const kpsRaw = G.typeTime ? G.keys / G.typeTime : 0, kps = kpsRaw * (G.kana ? 2 : 1);
    $("rMoney").textContent = yen(0); $("rSettei").textContent = "？"; $("rSettei").className = "";
    $("rTitle").classList.remove("go"); $("rKeys").classList.remove("on");
    $("rPlates").innerHTML = TIERS.map((t, i) => `<div class="chip"><span class="d t${i}"></span>×${G.counts.t[i]}</div>`).join("");
    $("rStats").innerHTML = [["食べた皿", G.counts.plates], ["流れた皿", G.counts.flowed], ["最大コンボ", G.maxCombo], ["正確さ", Math.round(acc * 100) + "%"], ["1秒あたり", kpsRaw.toFixed(1) + (G.kana ? "字" : "打")]]
      .map(([k, v]) => `<span>${k}<b>${v}</b></span>`).join("");

    // 合計金額を数え上げる
    const total = G.money, t0 = performance.now(), dur = 1600;
    await new Promise(res => {
      (function f(now) {
        if (id !== runId) return res();
        const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        $("rMoney").textContent = yen(total * e);
        if (Math.random() < .5) Sound.tick();
        if (k < 1) requestAnimationFrame(f); else res();
      })(t0);
    });
    if (id !== runId) return;
    Sound.hit(false);
    await sleep(600); if (id !== runId) return;

    // 本日の設定を発表
    const el = $("rSettei");
    Sound.drumroll(1.3);
    for (let i = 0; i < 13; i++) { el.textContent = (i % 6) + 1; await sleep(100); if (id !== runId) return; }
    const s = G.settei;
    el.textContent = s; el.className = s >= 6 ? "s6" : s >= 5 ? "s5" : ""; retrigger(el, "go");
    const c = at(el);
    if (s >= 6) { Sound.hit(true); fx.rain(Fx.RAINBOW, 160); fx.burst(c.x, c.y, { n: 120, colors: Fx.RAINBOW, spd: 700, life: 1.2 }); flash("rainbow"); }
    else if (s >= 5) { Sound.hit(false); fx.rain(Fx.GOLD, 90); fx.burst(c.x, c.y, { n: 70, colors: Fx.GOLD, spd: 560 }); }
    else Sound.hit(false);
    await sleep(800); if (id !== runId) return;

    // 称号
    const [rar, name] = titleOf(acc, kps);
    $("rRar").textContent = rar.toUpperCase(); $("rRar").className = rar; $("rName").textContent = name;
    retrigger($("rTitle"), "go");
    const tc = at($("rTitle"));
    if (rar === "ur") { Sound.hit(true); fx.burst(tc.x, tc.y, { n: 140, colors: Fx.RAINBOW, spd: 760, life: 1.2 }); fx.rain(Fx.RAINBOW, 120); }
    else if (rar === "ssr") { Sound.reveal(3); fx.burst(tc.x, tc.y, { n: 80, colors: Fx.GOLD, spd: 600 }); }
    else Sound.reveal(rar === "sr" ? 2 : 1);
    await sleep(500); if (id !== runId) return;
    const url = SHARE_URL || (location.origin + location.pathname);
    const text = `DOPA打☆で ${yen(G.money)} 食べた🍣\n称号【${rar.toUpperCase()} ${name}】・本日の設定 ${G.settei}\n`;
    $("shareBtn").href = "https://x.com/intent/post?text=" + encodeURIComponent(text) + "&url=" + encodeURIComponent(url) + "&hashtags=" + encodeURIComponent("DOPA打");
    $("rKeys").classList.add("on"); G.resultReady = true;
  }

  /* ---------- スマホのキーボード(OS の日本語入力)で打つ ---------- */
  // 見えない入力欄にキーボードを出し、入っている文字の並び(変換前のひらがな)を読む。
  // 打ち終えたお題の分は nBase で読み飛ばす。変換中(下線つきの字がある間)は欄に触らず、確定されたときに空にする
  const nIn = $("nativeIn");
  let nBase = 0, nLast = null, nComposing = false;
  function nativeFocus() { if (NATIVE) { try { nIn.focus({ preventScroll: true }); } catch (err) { nIn.focus(); } } }
  const nativeText = () => Romaji.toHira(nIn.value);
  function nativeReset() { nIn.value = ""; nBase = 0; nLast = null; }
  function nativeSkip() { nBase = nativeText().length; nLast = null; }
  function nativeClear() {   // 確定されていて、打ち終えた分だけなら欄を空にする(長くなりすぎないように)
    if (nComposing || nBase < nativeText().length) return;
    nIn.value = ""; nBase = 0; nLast = null;
  }
  function nativeEval() {
    if (!NATIVE) return;
    const v = nativeText();
    if (v.length < nBase) nBase = v.length;
    const seg = v.slice(nBase);
    if (G.state !== "play" || !G.active || !G.typer || !G.typer.update) return;
    if (/[a-zA-Z]/.test(seg)) toast("日本語のキーボード（かな）にしてください");
    else if (/[\u4e00-\u9fff]/.test(seg)) toast("変換せず、ひらがなのまま打ってください（ライブ変換はオフに）");
    const p = G.active, ty = G.typer, prev = nLast || { m: 0, pend: "", wrong: "", len: 0 };
    ty.update(seg);
    if (seg.length && !p.t0) p.t0 = performance.now();
    const ahead = ty.m > prev.m || (ty.pend && ty.pend !== prev.pend && ty.m >= prev.m);
    const newWrong = ty.wrong && ty.wrong.length > prev.wrong.length && seg.length > prev.len;
    if (newWrong) {
      G.misses++; p.miss++; G.combo = 0;
      Sound.click(); Sound.miss(); retrigger($("prompt"), "miss");
      const m = $("missChar"); m.textContent = ty.wrong.slice(-1); retrigger(m, "go");
    } else if (ahead) {
      const n = Math.max(1, ty.m - prev.m);
      G.combo += n; G.keys += n; p.keys += n;
      if (G.combo > G.maxCombo) G.maxCombo = G.combo;
      Sound.key(G.combo);
      const c = at($("pTyped")), heat = +game.dataset.heat || 0;
      fx.burst(c.r, c.y, { n: 3 + heat * 2, colors: [["#ffe066", "#fff"], Fx.RED, Fx.GOLD, Fx.RAINBOW][heat], spd: 170, life: .35, size: 2.2, gravity: 300 });
    }
    nLast = { m: ty.m, pend: ty.pend, wrong: ty.wrong, len: seg.length };
    renderPrompt(); renderCombo(); setHeat();
    if (ty.done()) { nBase += ty.kana.length; nLast = null; completePlate(p); nativeClear(); }
  }
  nIn.addEventListener("input", nativeEval);
  nIn.addEventListener("compositionstart", () => { nComposing = true; });
  nIn.addEventListener("compositionend", () => { nComposing = false; setTimeout(() => { nativeEval(); nativeClear(); }, 0); });
  nIn.addEventListener("focus", () => stage.classList.remove("kb-off"));
  nIn.addEventListener("blur", () => stage.classList.add("kb-off"));
  stage.classList.add("kb-off");
  setInterval(() => { if (NATIVE && G.state === "play" && G.typer && G.typer.update) nativeEval(); }, 250);   // 取りこぼし防止に、ときどき読み直す

  /* ---------- キー入力 ---------- */
  // キーボード・画面のキー・タップを、ここに集める(k は1文字か " " "Enter" "Escape" "tap")
  function press(k) {
    Sound.init();
    if (G.state === "title") { if (k === " " || k === "Enter" || k === "tap") startCount(); return; }
    if (k === "Escape") { toTitle(); return; }
    if (G.state === "result") { if (G.resultReady && (k === " " || k === "Enter" || k === "tap")) startCount(); return; }
    if (k === "BS") { if (G.state === "play" && G.typer && G.typer.pend) { G.typer.pend = ""; Sound.click(); renderPrompt(); } return; }
    if (G.state !== "play" || (k.length !== 1 && k !== "MOD") || k === " ") return;
    if (!G.typer) return;
    handleChar(KANA ? k : k.toLowerCase());
  }
  function toggleMute() { Sound.init(); const m = Sound.toggleMute(); $("muteState").textContent = m ? "オフ" : "オン"; }
  addEventListener("keydown", e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target === nIn) { if (e.key === "Escape") press("Escape"); return; }   // スマホのキーボードの入力は nativeEval で読む
    if (e.key === "Process" || e.isComposing || e.keyCode === 229) { toast("入力を英数（半角）に切り替えてください"); return; }
    if (G.state === "title" && (e.key === "m" || e.key === "M")) { toggleMute(); return; }
    if (e.key.length === 1) e.preventDefault();
    if (KANA && G.state === "play" && /^[a-z0-9-]$/i.test(e.key)) return;   // かなモードでは英字キーは使わない
    press(e.key);
  });

  // スマホ用の画面のキーボード
  const KB_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm-"];
  $("kb").innerHTML = KB_ROWS.map(r => `<div class="kr">${[...r].map(c => `<div class="key" role="button" data-k="${c}">${c === "-" ? "ー" : c}</div>`).join("")}</div>`).join("");
  $("kb").addEventListener("pointerdown", e => {
    const b = e.target.closest(".key"); if (!b) return;
    e.preventDefault(); retrigger(b, "hit"); press(b.dataset.k);
  });
  // スマホ用のかなキーボード(フリック)。押したまま指を動かした向きの字が入る
  // iPhone の日本語キーボード(かな)と同じ 5列×4段。左右の列は位置合わせのため(⌫だけ「打ちかけの字を消す」)
  const fkey = k => { const a = Kana.KEYS.find(x => x[0] === k)[1], label = k === "MOD" ? "^^" : k === "、" ? "、。?!" : a[0];
    return `<div class="fk${k === "MOD" ? " mod" : ""}${k === "、" ? " punct" : ""}" role="button" data-k="${k}"><b>${label}</b><span class="pop">${a.map((c, i) => c && k !== "MOD" ? `<em data-d="${i}">${c}</em>` : "").join("")}</span></div>`; };
  const fn = (label, cls = "", f = "") => `<div class="fn ${cls}" role="button"${f ? ` data-fn="${f}"` : ""}>${label}</div>`;
  $("kbk").innerHTML = [fn("☆123"), fkey("あ"), fkey("か"), fkey("さ"), fn("⌫", "bs", "bs"),
    fn("ABC"), fkey("た"), fkey("な"), fkey("は"), fn("空白"),
    fn("あいう"), fkey("ま"), fkey("や"), fkey("ら"), fn("⏎", "ret"),
    fn("☺︎", "emo"), fkey("MOD"), fkey("わ"), fkey("、")].join("");
  const flicks = new Map();
  // これより短い動きは「タップ(真ん中の字)」。タイトルで やわらかめ/ふつう/かため を選べる
  const FLICK = { soft: ["やわらかめ", 15], normal: ["ふつう", 22], hard: ["かため", 30] };
  let flickLv = "normal";
  try { flickLv = FLICK[localStorage.getItem("nigiri_flick")] ? localStorage.getItem("nigiri_flick") : "normal"; } catch (err) { /* 保存できなくても動く */ }
  const dirOf = (dx, dy) => Math.hypot(dx, dy) < FLICK[flickLv][1] ? 0 : Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 3) : (dy < 0 ? 2 : 4);
  // その向きに字がないキー(や の左右、わ の下など)は、もう一方の向きで読む
  function dirFor(k, dx, dy) {
    const a = Kana.KEYS.find(x => x[0] === k)[1];
    let d = dirOf(dx, dy);
    if (d && !a[d]) {
      if (d === 1 || d === 3) d = Math.abs(dy) >= 6 ? (dy < 0 ? 2 : 4) : 0;
      else d = Math.abs(dx) >= 6 ? (dx < 0 ? 1 : 3) : 0;
      if (!a[d]) d = 0;
    }
    return d;
  }
  function popAt(b, d) { b.querySelectorAll(".pop em").forEach(e => e.classList.toggle("on", +e.dataset.d === d)); }
  function commitFlick(id) {
    const f = flicks.get(id); if (!f) return;
    flicks.delete(id); clearTimeout(f.timer); f.b.classList.remove("press", "guide", "flick");
    const ch = Kana.KEYS.find(x => x[0] === f.b.dataset.k)[1][f.d];
    if (ch) press(ch);
  }
  // キーとキーの間を押しても、いちばん近いキーにする(iPhone と同じ)
  function keyAt(x, y) {
    let best = null, bd = Infinity;
    $("kbk").querySelectorAll(".fk, .fn").forEach(k => {
      const r = k.getBoundingClientRect(), dx = Math.max(r.left - x, 0, x - r.right), dy = Math.max(r.top - y, 0, y - r.bottom), d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = k; }
    });
    return best;
  }
  $("kbk").addEventListener("pointerdown", e => {
    const key = e.target.closest(".fk, .fn") || keyAt(e.clientX, e.clientY);
    if (!key) return;
    e.preventDefault();
    [...flicks.keys()].forEach(id => { if (id !== e.pointerId) commitFlick(id); });   // 前の指の字を先に入れる
    if (key.classList.contains("fn")) { retrigger(key, "hit"); if (key.dataset.fn === "bs") press("BS"); return; }
    if (key.dataset.k === "MOD") { retrigger(key, "hit"); press("MOD"); return; }      // ^^ は押した瞬間に効かせる
    try { key.setPointerCapture(e.pointerId); } catch (err) { /* 動作確認の疑似タッチでは取れない */ }
    const f = { b: key, x: e.clientX, y: e.clientY, d: 0, max: 0, mx: 0, my: 0 };
    // 押した瞬間はキーが明るくなるだけ。動かさずに長押ししたときだけ、十字の案内を出す(iPhone と同じ)
    f.timer = setTimeout(() => { if (flicks.get(e.pointerId) === f && !f.d) { key.classList.add("guide"); popAt(key, 0); } }, 400);
    flicks.set(e.pointerId, f);
    key.classList.add("press");
  });
  $("kbk").addEventListener("pointermove", e => {
    const f = flicks.get(e.pointerId); if (!f) return;
    // いちばん遠くまで動いた所で向きを決める(弾いた指が少し戻っても、向きは変わらない)
    const dx = e.clientX - f.x, dy = e.clientY - f.y, dist = Math.hypot(dx, dy);
    if (dist > f.max) { f.max = dist; f.mx = dx; f.my = dy; }
    const d = dirFor(f.b.dataset.k, f.mx, f.my);
    if (d !== f.d) { f.d = d; popAt(f.b, d); f.b.classList.toggle("flick", d > 0); }   // 弾いた向きの字だけを吹き出しで出す
  });
  // 指を離したら確定。システムに取り消された場合も、そこまでの向きで確定する
  $("kbk").addEventListener("pointerup", e => commitFlick(e.pointerId));
  $("kbk").addEventListener("pointercancel", e => commitFlick(e.pointerId));
  // 入力のしかたの切り替え(タイトル画面・スマホ縦向きのとき)
  try { INPUT = localStorage.getItem("nigiri_input") || (TOUCH ? "kana" : "roma"); } catch (err) { INPUT = TOUCH ? "kana" : "roma"; }
  function paintInput() {
    $("modeState").textContent = INPUT === "kana" ? "かな" : INPUT === "native" ? "スマホのキーボード" : "ローマ字";
    $("flickBtn").hidden = INPUT !== "kana"; $("flickState").textContent = FLICK[flickLv][0];
  }
  $("flickBtn").addEventListener("pointerup", e => {
    e.stopPropagation();
    const order = ["soft", "normal", "hard"]; flickLv = order[(order.indexOf(flickLv) + 1) % 3];
    try { localStorage.setItem("nigiri_flick", flickLv); } catch (err) { /* 保存できなくても動く */ }
    paintInput();
  });
  $("modeBtn").addEventListener("pointerup", e => {
    e.stopPropagation();
    const order = TALL ? ["kana", "native", "roma"] : ["roma", "kana"]; INPUT = order[(order.indexOf(INPUT) + 1) % order.length];
    try { localStorage.setItem("nigiri_input", INPUT); } catch (err) { /* 保存できなくても動く */ }
    paintInput(); layout();
  });
  paintInput(); layout();

  // 画面をタップして始める・もう一度(音を鳴らせるようにするのも、このタップで行う)
  $("scrTitle").addEventListener("pointerup", e => { if (e.target.closest("#muteBtn, #modeBtn, #flickBtn")) return; nativeFocus(); press("tap"); });
  $("muteBtn").addEventListener("pointerup", e => { e.stopPropagation(); toggleMute(); });
  $("scrResult").addEventListener("pointerup", e => { if (e.target.closest("#toTitleBtn")) return; if (G.resultReady) nativeFocus(); press("tap"); });
  game.addEventListener("pointerup", e => { if (NATIVE && G.state !== "title" && !e.target.closest("#quitBtn")) nativeFocus(); });
  // タップのあとにブラウザが送る「マウスを押した」扱いの動きで入力欄から外れないよう、タップの最後(click)でも戻す
  ["scrTitle", "scrResult", "scrCount", "game"].forEach(id => $(id).addEventListener("click", e => {
    if (!NATIVE || e.target.closest("#muteBtn, #modeBtn, #flickBtn, #toTitleBtn, #quitBtn, #shareBtn")) return;
    if (id === "scrTitle" || G.state !== "title") nativeFocus();
  }));
  $("toTitleBtn").addEventListener("pointerup", e => { e.stopPropagation(); press("Escape"); });
  ["pointerup", "click"].forEach(ev => $("shareBtn").addEventListener(ev, e => e.stopPropagation()));   // シェアを押してもう一度が始まらないように
  $("quitBtn").addEventListener("pointerup", () => press("Escape"));
  ["touchmove", "gesturestart", "dblclick"].forEach(ev => document.addEventListener(ev, e => e.preventDefault(), { passive: false }));
  // 画面を離れたら音を止めて休ませる(iPhone の上に「再生中」の表示が残らないように)。戻ってきて遊んでいる途中なら鳴らし直す
  document.addEventListener("visibilitychange", () => { if (document.hidden) Sound.sleep(); else if (G.state === "play" || G.state === "count") Sound.wake(); });
  addEventListener("pagehide", () => Sound.close());
  addEventListener("pageshow", e => { if (e.persisted && G.state !== "title") toTitle(); });   // 戻る操作で途中から戻ったときはタイトルからやり直す

  /* ---------- 確認用メニュー(?demo を付けて開いたときだけ) ---------- */
  if (DEMO) {
    $("demo").hidden = false;
    $("demo").addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return;
      b.blur();
      const f = b.dataset.f;
      if (f === "time") { G.timeLeft += 30; return; }
      if (G.state !== "play") { toast("遊んでいる間に押してください"); return; }
      if (f === "freeze") { G.forceFreeze = true; toast("次に打ち切った皿でフリーズ"); return; }
      if (f === "rush") { if (!G.rush && !G.rushPending) { G.rushPending = true; queueFx(rushIn); } return; }
      const cand = G.plates.filter(p => !p.done && p !== G.active).sort((a, b) => a.x - b.x)[0];
      if (cand) { roll(cand, f); toast("次の皿にセットしました"); } else G.forceNext.push(f);
    });
    $("demoSettei").addEventListener("change", e => e.target.blur());
  }

  // タイトルのロゴのまわりに、星のきらめきを出す
  setInterval(() => {
    if (G.state !== "title" || document.hidden) return;
    const logo = document.querySelector(".logo"); if (!logo) return;
    const st = stage.getBoundingClientRect(), r = logo.getBoundingClientRect();
    const x = (r.left - st.left + Math.random() * r.width) / scale, y = (r.top - st.top + Math.random() * r.height) / scale;
    fx.burst(x, y, { n: 1 + (Math.random() * 2 | 0), colors: ["#ffffff", "#fff3a0", "#ffe066", "#bfe9ff"], spd: 40, life: .8, size: 7 + Math.random() * 7, gravity: 0, kind: "star" });
  }, 140);

  // はじめの画面の皿の見本
  $("legend").innerHTML = TIERS.map((t, i) => `<div class="chip"><span class="d t${i}"></span>${yen(t.price)}<em>${t.name}皿</em></div>`).join("");
  renderStack(-1);
  requestAnimationFrame(loop);

  // 動作確認用に状態を外から見られるようにしておく
  window.__nigiri = { get G() { return G; }, startCount, showResult, LOG };
  if (DEMO) window.__nigiri.sample = (n, settei = 1, rush = 0, kps = 3, acc = 0.9) => {
    const keep = { settei: G.settei, rush: G.rush, k: G.skillKps, a: G.skillAcc, f: G.forcedRainbow };
    Object.assign(G, { settei, rush, skillKps: kps, skillAcc: acc, forcedRainbow: 0 });
    const c = [0, 0, 0, 0, 0], q = {}; let rv = 0, yk2white = 0;
    for (let i = 0; i < n; i++) { roll(q); c[q.tier]++; if (q.revive) rv++; if (q.shown === 0 && q.yk === 2) yk2white++; }
    Object.assign(G, { settei: keep.settei, rush: keep.rush, skillKps: keep.k, skillAcc: keep.a, forcedRainbow: keep.f });
    return { pct: c.map(x => +(x / n * 100).toFixed(2)), revivePct: +(rv / n * 100).toFixed(2), whiteRedYokokuPct: +(yk2white / n * 100).toFixed(2) };
  };
})();
