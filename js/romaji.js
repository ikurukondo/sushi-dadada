// ローマ字入力の判定。「し」を shi でも si でも、「ん」を n でも nn でも受け付ける。
// 先頭に書いた打ち方が、画面のお手本に出る。
(function (global) {
  const SINGLE = {
    "あ": ["a"], "い": ["i", "yi"], "う": ["u", "wu", "whu"], "え": ["e"], "お": ["o"],
    "か": ["ka", "ca"], "き": ["ki"], "く": ["ku", "cu", "qu"], "け": ["ke"], "こ": ["ko", "co"],
    "さ": ["sa"], "し": ["shi", "si", "ci"], "す": ["su"], "せ": ["se", "ce"], "そ": ["so"],
    "た": ["ta"], "ち": ["chi", "ti"], "つ": ["tsu", "tu"], "て": ["te"], "と": ["to"],
    "な": ["na"], "に": ["ni"], "ぬ": ["nu"], "ね": ["ne"], "の": ["no"],
    "は": ["ha"], "ひ": ["hi"], "ふ": ["fu", "hu"], "へ": ["he"], "ほ": ["ho"],
    "ま": ["ma"], "み": ["mi"], "む": ["mu"], "め": ["me"], "も": ["mo"],
    "や": ["ya"], "ゆ": ["yu"], "よ": ["yo"],
    "ら": ["ra"], "り": ["ri"], "る": ["ru"], "れ": ["re"], "ろ": ["ro"],
    "わ": ["wa"], "を": ["wo"],
    "が": ["ga"], "ぎ": ["gi"], "ぐ": ["gu"], "げ": ["ge"], "ご": ["go"],
    "ざ": ["za"], "じ": ["ji", "zi"], "ず": ["zu"], "ぜ": ["ze"], "ぞ": ["zo"],
    "だ": ["da"], "ぢ": ["di"], "づ": ["du"], "で": ["de"], "ど": ["do"],
    "ば": ["ba"], "び": ["bi"], "ぶ": ["bu"], "べ": ["be"], "ぼ": ["bo"],
    "ぱ": ["pa"], "ぴ": ["pi"], "ぷ": ["pu"], "ぺ": ["pe"], "ぽ": ["po"],
    "ぁ": ["la", "xa"], "ぃ": ["li", "xi", "lyi", "xyi"], "ぅ": ["lu", "xu"], "ぇ": ["le", "xe", "lye", "xye"], "ぉ": ["lo", "xo"],
    "ゃ": ["lya", "xya"], "ゅ": ["lyu", "xyu"], "ょ": ["lyo", "xyo"], "ゎ": ["lwa", "xwa"],
    "ゔ": ["vu"], "ー": ["-"], "、": [","], "。": ["."], "！": ["!"], "？": ["?"],
  };
  const YOON = {
    "きゃ": ["kya"], "きゅ": ["kyu"], "きょ": ["kyo"], "きぇ": ["kye"], "きぃ": ["kyi"],
    "しゃ": ["sha", "sya"], "しゅ": ["shu", "syu"], "しょ": ["sho", "syo"], "しぇ": ["she", "sye"],
    "ちゃ": ["cha", "tya", "cya"], "ちゅ": ["chu", "tyu", "cyu"], "ちょ": ["cho", "tyo", "cyo"], "ちぇ": ["che", "tye", "cye"],
    "にゃ": ["nya"], "にゅ": ["nyu"], "にょ": ["nyo"],
    "ひゃ": ["hya"], "ひゅ": ["hyu"], "ひょ": ["hyo"],
    "みゃ": ["mya"], "みゅ": ["myu"], "みょ": ["myo"],
    "りゃ": ["rya"], "りゅ": ["ryu"], "りょ": ["ryo"],
    "ぎゃ": ["gya"], "ぎゅ": ["gyu"], "ぎょ": ["gyo"],
    "じゃ": ["ja", "jya", "zya"], "じゅ": ["ju", "jyu", "zyu"], "じょ": ["jo", "jyo", "zyo"], "じぇ": ["je", "jye", "zye"],
    "ぢゃ": ["dya"], "ぢゅ": ["dyu"], "ぢょ": ["dyo"],
    "びゃ": ["bya"], "びゅ": ["byu"], "びょ": ["byo"],
    "ぴゃ": ["pya"], "ぴゅ": ["pyu"], "ぴょ": ["pyo"],
    "ふぁ": ["fa"], "ふぃ": ["fi"], "ふぇ": ["fe"], "ふぉ": ["fo"], "ふゅ": ["fyu"],
    "てぃ": ["thi"], "でぃ": ["dhi"], "でゅ": ["dhu"], "とぅ": ["twu"], "どぅ": ["dwu"],
    "うぃ": ["wi"], "うぇ": ["we"], "うぉ": ["who"],
    "ゔぁ": ["va"], "ゔぃ": ["vi"], "ゔぇ": ["ve"], "ゔぉ": ["vo"], "つぁ": ["tsa"],
  };
  const SMALL = "ゃゅょぁぃぅぇぉゎ";
  const NO_SINGLE_N_BEFORE = "あいうえおやゆよなにぬねのんゃゅょ";

  // カタカナはひらがなにそろえる(ーはそのまま)
  function toHira(s) {
    return s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
  }

  function baseOpts(k, i) {
    const res = [], c = k[i], n = k[i + 1];
    if (n && SMALL.includes(n) && YOON[c + n]) YOON[c + n].forEach(r => res.push({ len: 2, r }));
    if (SINGLE[c]) SINGLE[c].forEach(r => res.push({ len: 1, r }));
    else if (/[a-z0-9]/.test(c)) res.push({ len: 1, r: c });
    return res;
  }

  // 位置 i から先を消化できる打ち方の一覧(お手本にする打ち方を先頭に)
  function opts(k, i) {
    const c = k[i];
    if (c === "っ") {
      const res = [];
      if (i + 1 < k.length) {
        baseOpts(k, i + 1).forEach(o => {
          if (/^[bcdfghjklmpqrstvwxyz]/.test(o.r)) {
            res.push({ len: 1 + o.len, r: o.r[0] + o.r });
            if (o.r.startsWith("ch")) res.push({ len: 1 + o.len, r: "t" + o.r });
          }
        });
      }
      ["ltu", "xtu", "ltsu", "xtsu"].forEach(r => res.push({ len: 1, r }));
      return res;
    }
    if (c === "ん") {
      const res = [], n = k[i + 1];
      if (n && !NO_SINGLE_N_BEFORE.includes(n)) res.push({ len: 1, r: "n" });
      res.push({ len: 1, r: "nn" }, { len: 1, r: "xn" }, { len: 1, r: "n'" });
      return res;
    }
    return baseOpts(k, i);
  }

  // 1つのお題を打つ状態
  function Typer(kana) {
    this.kana = toHira(kana);
    this.pos = 0;      // 消化したかなの位置
    this.buf = "";     // いま打ちかけの打鍵
    this.typed = "";   // 正しく打った文字の全部
  }
  Typer.prototype.done = function () { return this.pos >= this.kana.length && this.buf === ""; };
  // 1打鍵を判定。true=正解 / false=ミス
  Typer.prototype.key = function (ch) {
    if (this.done()) return false;
    const options = opts(this.kana, this.pos);
    const cand = options.filter(o => o.r.startsWith(this.buf + ch));
    if (cand.length) {
      this.buf += ch; this.typed += ch;
      const exact = cand.find(o => o.r === this.buf);
      const longer = cand.some(o => o.r.length > this.buf.length);
      if (exact && !longer) { this.pos += exact.len; this.buf = ""; }
      // 最後の1字が「n」のように、より長い打ち方の途中でもあるときは、ここで確定させる
      else if (exact && this.pos + exact.len >= this.kana.length) { this.pos += exact.len; this.buf = ""; }
      return true;
    }
    // 「kan」+「p」のように、打ちかけ(n)を確定させてから次の字として読む
    const pending = options.find(o => o.r === this.buf);
    if (this.buf && pending) {
      this.pos += pending.len; this.buf = "";
      return this.key(ch);
    }
    return false;
  };
  // お手本のローマ字(打った部分と残り)
  Typer.prototype.guide = function () {
    let rest = "", p = this.pos;
    if (this.buf) {
      const o = opts(this.kana, p).find(o => o.r.startsWith(this.buf));
      if (o) { rest += o.r.slice(this.buf.length); p += o.len; }
    }
    while (p < this.kana.length) {
      const o = opts(this.kana, p)[0];
      if (!o) { p++; continue; }
      rest += o.r; p += o.len;
    }
    return { typed: this.typed, rest };
  };
  // 消化したかなの数(予告を出す目安に使う)
  Typer.prototype.progress = function () { return this.pos / this.kana.length; };

  global.Romaji = { Typer, toHira, opts };
})(typeof window !== "undefined" ? window : globalThis);
