// かな入力(フリック)の判定。iPhone のフリック入力と同じく、
// 「か」を打ってから「゛゜小」を押すと「が」になる。濁点待ちの字は「打ちかけ」として正解扱い。
(function (global) {
  // 「゛゜小」を押したときの変わり方
  const CYCLES = ["かが", "きぎ", "くぐ", "けげ", "こご", "さざ", "しじ", "すず", "せぜ", "そぞ", "ただ", "ちぢ", "つっづ", "てで", "とど",
    "はばぱ", "ひびぴ", "ふぶぷ", "へべぺ", "ほぼぽ", "やゃ", "ゆゅ", "よょ", "あぁ", "いぃ", "うぅゔ", "えぇ", "おぉ", "わゎ"];
  const NEXT = {}, BASE = {};
  CYCLES.forEach(c => [...c].forEach((ch, i) => { NEXT[ch] = c[(i + 1) % c.length]; BASE[ch] = c[0]; }));
  const baseOf = ch => BASE[ch] || ch;
  // キーごとの字(真ん中・左・上・右・下)。iPhone の並びと同じ
  const KEYS = [
    ["あ", ["あ", "い", "う", "え", "お"]], ["か", ["か", "き", "く", "け", "こ"]], ["さ", ["さ", "し", "す", "せ", "そ"]],
    ["た", ["た", "ち", "つ", "て", "と"]], ["な", ["な", "に", "ぬ", "ね", "の"]], ["は", ["は", "ひ", "ふ", "へ", "ほ"]],
    ["ま", ["ま", "み", "む", "め", "も"]], ["や", ["や", "", "ゆ", "", "よ"]], ["ら", ["ら", "り", "る", "れ", "ろ"]],
    ["MOD", ["゛゜小", "", "", "", ""]], ["わ", ["わ", "を", "ん", "ー", ""]], ["、", ["、", "。", "？", "！", ""]],
  ];
  // 字 → どのキーをどの向きに
  const WHERE = {};
  KEYS.forEach(([k, a]) => a.forEach((ch, d) => { if (ch && k !== "MOD") WHERE[ch] = { k, d }; }));
  function steps(from, to) {   // 「゛゜小」を何回押せば from → to になるか(なれなければ -1)
    let c = from;
    for (let i = 1; i <= 3; i++) { c = NEXT[c]; if (!c || c === from) return -1; if (c === to) return i; }
    return -1;
  }

  function Typer(kana) { this.kana = global.Romaji.toHira(kana); this.pos = 0; this.pend = ""; }
  Typer.prototype.done = function () { return this.pos >= this.kana.length; };
  // ch は かな1字か "MOD"(゛゜小)。true=正解 / false=ミス / null=何も起きない
  Typer.prototype.key = function (ch) {
    if (this.done()) return null;
    const t = this.kana[this.pos];
    if (ch === "MOD") {
      if (!this.pend) return null;
      this.pend = NEXT[this.pend] || this.pend;
      if (this.pend === t) { this.pos++; this.pend = ""; }
      return true;
    }
    if (ch === t) { this.pos++; this.pend = ""; return true; }
    if (steps(ch, t) > 0) { this.pend = ch; return true; }
    return false;   // 間違えた字は入れない。濁点待ちの字はそのまま残す(あとから ^^ を押せば効く)
  };
  Typer.prototype.guide = function () {
    return { typed: this.kana.slice(0, this.pos), pend: this.pend, rest: this.kana.slice(this.pos + (this.pend ? 1 : 0)) };
  };
  // 次に押すキー: { k, d } か { k: "MOD" }
  Typer.prototype.hint = function () {
    if (this.done()) return null;
    if (this.pend) return { k: "MOD", d: 0 };
    return WHERE[baseOf(this.kana[this.pos])] || null;
  };
  // 1字をどう打つか(動作確認で使う): [{k, d}, ...]
  function plan(kana) {
    const out = [];
    for (const ch of global.Romaji.toHira(kana)) {
      const b = baseOf(ch), w = WHERE[b];
      if (!w) return null;
      out.push(w);
      const n = b === ch ? 0 : steps(b, ch);
      if (n < 0) return null;
      for (let i = 0; i < n; i++) out.push({ k: "MOD", d: 0 });
    }
    return out;
  }
  // スマホのキーボード(OS の日本語入力)用。入力欄に入っている文字の並び(変換前のひらがな)をお題と比べる
  function NativeTyper(kana) { this.kana = global.Romaji.toHira(kana); this.m = 0; this.pend = ""; this.wrong = ""; }
  NativeTyper.prototype.update = function (seg) {
    const t = this.kana; let m = 0;
    while (m < seg.length && m < t.length && seg[m] === t[m]) m++;
    let pend = "", wrong = "";
    if (m < seg.length) {
      if (m < t.length && seg.length === m + 1 && steps(seg[m], t[m]) > 0) pend = seg[m];   // 濁点・小さい字の待ち
      else wrong = seg.slice(m);
    }
    this.m = m; this.pend = pend; this.wrong = wrong;
  };
  NativeTyper.prototype.done = function () { return this.m >= this.kana.length; };
  NativeTyper.prototype.guide = function () {
    return { typed: this.kana.slice(0, this.m), pend: this.pend, rest: this.kana.slice(this.m + (this.pend ? 1 : 0)), wrong: this.wrong };
  };
  global.Kana = { Typer, NativeTyper, KEYS, plan, baseOf };
})(window);
