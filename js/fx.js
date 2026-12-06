// 粒の演出(火花・星・紙吹雪・光の輪)。動く粒が無くなったら描くのを止める。
(function (global) {
  const RAINBOW = ["#ff4d7a", "#ffa040", "#ffe45c", "#4dffa6", "#4dd2ff", "#a07bff", "#ffffff"];
  const GOLD = ["#fff6c4", "#ffe066", "#ffc93c", "#ffa31a", "#ffffff"];
  const RED = ["#ff3b55", "#ff8fa0", "#ffffff"];
  const BLUE = ["#5ab4ff", "#bfe3ff", "#ffffff"];

  function createFx(canvas, W, H) {
    const g = canvas.getContext("2d");
    const dpr = Math.min(2, global.devicePixelRatio || 1);
    canvas.width = W * dpr; canvas.height = H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const P = [];
    let raf = 0, last = 0, speed = 1;
    const pick = a => a[(Math.random() * a.length) | 0];

    function tick(now) {
      // 描き始めの時刻より前のコマが来ることがあるので、経過時間がマイナスにならないようにする
      const dt = Math.max(0, Math.min(0.033, (now - last) / 1000 || 0.016)) * speed; last = Math.max(last, now);
      g.clearRect(0, 0, W, H);
      for (let i = P.length - 1; i >= 0; i--) {
        const p = P[i]; p.t += dt;
        if (p.t >= p.life) { P.splice(i, 1); continue; }
        const k = p.t / p.life;
        if (p.kind === "ring") {
          g.globalCompositeOperation = "lighter";
          g.globalAlpha = (1 - k) * 0.9; g.strokeStyle = p.c; g.lineWidth = p.w * (1 - k) + 1;
          g.beginPath(); g.arc(p.x, p.y, Math.max(0, p.r0 + (p.r1 - p.r0) * (1 - Math.pow(1 - k, 3))), 0, 6.283); g.stroke();
          continue;
        }
        p.vy += p.gr * dt; p.vx *= p.dr; p.vy *= p.dr;
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        if (p.kind === "spark") {
          g.globalCompositeOperation = "lighter"; g.globalAlpha = 1 - k * k; g.fillStyle = p.c;
          const s = p.s * (1 - k * 0.6);
          g.beginPath(); g.arc(p.x, p.y, s, 0, 6.283); g.fill();
          g.globalAlpha *= 0.3; g.beginPath(); g.arc(p.x, p.y, s * 2.2, 0, 6.283); g.fill();
        } else if (p.kind === "star") {
          g.globalCompositeOperation = "lighter"; g.globalAlpha = Math.sin(Math.min(1, k * 1.2) * Math.PI); g.fillStyle = p.c;
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.beginPath();
          for (let a = 0; a < 4; a++) { g.lineTo(0, -p.s); g.rotate(Math.PI / 4); g.lineTo(0, -p.s * 0.22); g.rotate(Math.PI / 4); }
          g.fill(); g.restore();
        } else if (p.kind === "text") {
          g.globalCompositeOperation = "source-over"; g.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
          g.font = `900 ${p.s}px "Hiragino Sans", "Noto Sans JP", sans-serif`; g.textAlign = "center";
          g.lineWidth = 6; g.strokeStyle = "rgba(20,8,0,.85)"; g.strokeText(p.txt, p.x, p.y);
          g.fillStyle = p.c; g.fillText(p.txt, p.x, p.y);
        } else {
          g.globalCompositeOperation = "source-over"; g.globalAlpha = k > 0.8 ? (1 - k) * 5 : 1; g.fillStyle = p.c;
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.scale(1, Math.cos(p.t * p.flip));
          g.fillRect(-p.s, -p.s * 0.55, p.s * 2, p.s * 1.1); g.restore();
        }
      }
      g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
      raf = P.length ? requestAnimationFrame(tick) : 0;
    }
    function kick() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }

    return {
      burst(x, y, o = {}) {
        const { n = 24, colors = ["#fff"], spd = 420, life = 0.8, size = 3, gravity = 700, kind = "spark", spread = 6.283, dir = -1.57 } = o;
        for (let i = 0; i < n; i++) {
          const a = dir + (Math.random() - 0.5) * spread, v = spd * (0.35 + Math.random() * 0.75);
          P.push({ kind, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, gr: gravity, dr: 0.985, s: size * (0.6 + Math.random() * 0.9), c: pick(colors), t: 0, life: life * (0.6 + Math.random() * 0.7), rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10, flip: 6 + Math.random() * 10 });
        }
        kick();
      },
      ring(x, y, c = "#fff", r1 = 160, w = 10) { P.push({ kind: "ring", x, y, c, r0: 8, r1, w, t: 0, life: 0.55 }); kick(); },
      rain(colors, n = 90) {
        for (let i = 0; i < n; i++) P.push({ kind: "confetti", x: Math.random() * W, y: -20 - Math.random() * H * 0.5, vx: (Math.random() - 0.5) * 120, vy: 180 + Math.random() * 260, gr: 240, dr: 0.995, s: 3 + Math.random() * 4, c: pick(colors), t: 0, life: 2.4 + Math.random() * 1.4, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 9, flip: 5 + Math.random() * 9 });
        kick();
      },
      // 金額などの数字を浮かび上がらせる
      text(x, y, txt, c = "#fff", s = 34) { P.push({ kind: "text", x, y, txt, c, s, vx: 0, vy: -90, gr: 0, dr: 0.97, rot: 0, vr: 0, t: 0, life: 1.1 }); kick(); },
      clear() { P.length = 0; },
      resize(w, h) { W = w; H = h; canvas.width = W * dpr; canvas.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0); },
      set speed(v) { speed = v; },
    };
  }
  global.Fx = { createFx, RAINBOW, GOLD, RED, BLUE };
})(window);
