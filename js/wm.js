/* Window manager: a niri-style strip of columns with focus, widths and an overview. */
window.WM = (function () {
  "use strict";

  var root = document.documentElement, body = document.body;
  var strip = document.getElementById("strip"), bar = document.querySelector("#bar nav");
  var wins = Array.from(document.querySelectorAll(".win")), links = Array.from(bar.querySelectorAll("a"));
  var cols = Array.from(document.querySelectorAll(".col"));
  var calm = matchMedia("(prefers-reduced-motion: reduce)");
  var phone = matchMedia("(max-width: 820px)");
  var WIDTHS = [42, 50, 66, 94];
  var current = null, moving = false, settle;

  function store(key, value) {
    try { if (value === undefined) return localStorage.getItem(key); localStorage.setItem(key, value); } catch (e) { return null; }
  }

  /* ---- focus ---- */
  function mark(win) {
    if (win === current) return;
    current = win;
    wins.forEach(function (w) { w.classList.toggle("focused", w === win); });
    links.forEach(function (a) {
      var on = a.hash === "#" + win.id;
      if (on) {
        a.setAttribute("aria-current", "true");
        bar.scrollTo({ left: a.offsetLeft - bar.offsetLeft - (bar.clientWidth - a.offsetWidth) / 2, behavior: calm.matches ? "auto" : "smooth" });
      } else a.removeAttribute("aria-current");
    });
  }
  function target(win) { return phone.matches && win.parentNode.classList.contains("stacked") ? win : win.parentNode; }
  function focus(id, instant) {
    var win = document.getElementById(id);
    if (!win) return false;
    if (body.classList.contains("overview")) overview(false);
    mark(win);
    moving = true;
    var box = target(win), a = box.getBoundingClientRect(), s = strip.getBoundingClientRect();
    strip.scrollTo({ left: strip.scrollLeft + a.left - s.left - (s.width - a.width) / 2, behavior: instant || calm.matches ? "auto" : "smooth" });
    clearTimeout(settle); settle = setTimeout(function () { moving = false; }, 700);
    if (!document.activeElement || document.activeElement.id !== "in") win.focus({ preventScroll: true });
    try { history.replaceState(null, "", "#" + id); } catch (e) { /* sandboxed preview */ }
    return true;
  }
  function step(n) {
    var i = wins.indexOf(current) + n;
    if (wins[i]) focus(wins[i].id);
  }

  /* dragging or swiping the strip: focus follows whatever is centred */
  function shown(win) {
    var a = target(win).getBoundingClientRect(), w = strip.clientWidth;
    return Math.max(0, Math.min(a.right, w) - Math.max(a.left, 0)) / Math.min(a.width, w);
  }
  strip.addEventListener("scroll", function () {
    if (moving || body.classList.contains("overview")) return;
    clearTimeout(settle);
    settle = setTimeout(function () {
      if (current && shown(current) > .9) return;
      mark(wins.reduce(function (best, w) { return shown(w) > shown(best) + .01 ? w : best; }));
    }, 90);
  }, { passive: true });

  /* a mouse wheel moves between columns when the window under it has nothing to scroll */
  var lastWheel = 0;
  strip.addEventListener("wheel", function (e) {
    if (e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || body.classList.contains("overview")) return;
    var win = e.target.closest(".win");
    if (win && win.scrollHeight > win.clientHeight + 2) return;
    var now = Date.now();
    if (now - lastWheel < 350 || Math.abs(e.deltaY) < 8) return;
    lastWheel = now; step(e.deltaY > 0 ? 1 : -1);
  }, { passive: true });

  wins.forEach(function (w) {
    w.addEventListener("pointerdown", function () { if (!body.classList.contains("overview")) mark(w); });
    w.addEventListener("focusin", function () { mark(w); });
  });
  cols.forEach(function (c) {
    c.style.setProperty("--w", c.dataset.w);
    c.addEventListener("click", function (e) {
      if (!body.classList.contains("overview")) return;
      var picked = Array.from(c.querySelectorAll(".win")).filter(function (w) {
        var r = w.getBoundingClientRect(); return e.clientY >= r.top && e.clientY <= r.bottom;
      })[0];
      focus((picked || c.querySelector(".win")).id);
    });
  });
  document.addEventListener("click", function (e) {
    var a = e.target.closest('a[href^="#"]');
    if (a) { e.preventDefault(); focus(a.hash.slice(1)); }
  });
  addEventListener("hashchange", function () { focus(location.hash.slice(1)); });
  addEventListener("resize", function () { if (current && !body.classList.contains("overview")) focus(current.id, true); });

  /* ---- widths, overview, wallpaper ---- */
  function cycleWidth() {
    if (!current || phone.matches) return;
    var c = current.parentNode, w = parseInt(c.style.getPropertyValue("--w"), 10);
    c.style.setProperty("--w", WIDTHS.filter(function (x) { return x > w; })[0] || WIDTHS[0]);
    focus(current.id, true);
  }
  var btnOver = document.getElementById("btn-overview"), btnSky = document.getElementById("btn-sky");
  function overview(on) {
    var next = on === undefined ? !body.classList.contains("overview") : on;
    body.classList.toggle("overview", next);
    btnOver.setAttribute("aria-pressed", next);
    if (!next && current && on === undefined) focus(current.id, true);
    return next;
  }
  function sky(name) {
    var next = name || (root.dataset.sky === "day" ? "night" : "day");
    root.dataset.sky = next;
    btnSky.textContent = next === "day" ? "night" : "day";
    document.querySelector('meta[name="theme-color"]').content = next === "day" ? "#7db7e8" : "#0b1a33";
    store("sky", next);
    return next;
  }
  document.getElementById("btn-width").addEventListener("click", cycleWidth);
  btnOver.addEventListener("click", function () { overview(); });
  btnSky.addEventListener("click", function () { sky(); });
  sky(store("sky") === "day" ? "day" : "night");

  /* ---- keys ---- */
  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.id === "in") return;
    var act = {
      ArrowRight: function () { step(1); }, l: function () { step(1); },
      ArrowLeft: function () { step(-1); }, h: function () { step(-1); },
      Home: function () { focus(wins[0].id); }, End: function () { focus(wins[wins.length - 1].id); },
      r: cycleWidth, o: function () { overview(); }, t: function () { sky(); },
      Escape: function () { if (body.classList.contains("overview")) overview(); }
    }[e.key];
    if (act) { if (e.key !== "Escape") e.preventDefault(); act(); }
  });

  /* ---- clock ---- */
  var clock = document.getElementById("clock");
  function tick() { clock.textContent = new Date().toTimeString().slice(0, 5); }
  tick(); setInterval(tick, 5000);

  /* ---- boot: once per visit, skippable ---- */
  function endBoot() { body.classList.remove("booting"); }
  var booted;
  try { booted = sessionStorage.getItem("booted"); sessionStorage.setItem("booted", "1"); } catch (e) { booted = null; }
  if (!booted && !calm.matches) {
    body.classList.add("booting");
    setTimeout(endBoot, 1500);
    document.getElementById("boot").addEventListener("click", endBoot);
    document.addEventListener("keydown", endBoot, { once: true });
  }

  focus(document.getElementById(location.hash.slice(1)) ? location.hash.slice(1) : "about", true);

  return {
    wins: wins, focus: focus, step: step, cycleWidth: cycleWidth, overview: overview, sky: sky,
    calm: calm, phone: phone, current: function () { return current.id; }
  };
})();
