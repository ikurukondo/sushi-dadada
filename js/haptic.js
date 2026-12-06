// 振動。Android は navigator.vibrate で自由に振動させる。
// iPhone は振動の機能がないため、キーにスイッチ付きの透明なラベルを重ね、指でタップした瞬間だけ本物の触覚を出す
// (iOS 26.5 以降は、プログラムから好きなときに鳴らす方法は塞がれている。フリックのように指が動くと出ない)。
(function (global) {
  const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const CAN_VIBRATE = typeof navigator.vibrate === "function" && !IOS;
  let on = true;
  try { on = localStorage.getItem("nigiri_haptic") !== "off"; } catch (e) { /* 保存できなくても動く */ }

  function vib(p) { if (on && CAN_VIBRATE) { try { navigator.vibrate(p); } catch (e) { /* 対応していない */ } } }
  const H = {
    IOS, CAN_VIBRATE,
    get available() { return IOS || CAN_VIBRATE; },
    get on() { return on; },
    toggle() {
      on = !on;
      try { localStorage.setItem("nigiri_haptic", on ? "on" : "off"); } catch (e) { /* 保存できなくても動く */ }
      document.documentElement.classList.toggle("no-hapt", !on);
      return on;
    },
    // iPhone 用: キーの上に、スイッチ付きの透明ラベルを重ねる
    attach(el) {
      if (!IOS) return;
      const label = document.createElement("label"); label.className = "hapt"; label.setAttribute("aria-hidden", "true");
      const input = document.createElement("input"); input.type = "checkbox"; input.setAttribute("switch", ""); input.tabIndex = -1;
      input.addEventListener("click", e => e.stopPropagation());
      label.append(input); el.append(label);
    },
    tap() { vib(8); },
    miss() { vib([18, 40, 18]); },
    hit(tier) { vib(tier >= 4 ? [40, 30, 40, 30, 40, 30, 220] : tier === 3 ? [35, 45, 35, 45, 80] : [25]); },
    boom() { vib([300, 60, 120]); },
    rush() { vib([60, 40, 60, 40, 200]); },
  };
  document.documentElement.classList.toggle("no-hapt", !on);
  global.Haptic = H;
})(window);
