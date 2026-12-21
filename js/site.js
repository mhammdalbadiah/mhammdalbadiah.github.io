/* Workspaces run up and down, project windows run sideways: niri's model, on a page. */
window.WM = (function () {
  "use strict";

  var calm = matchMedia("(prefers-reduced-motion: reduce)"), phone = matchMedia("(max-width: 820px)");
  var spaces = Array.from(document.querySelectorAll(".ws"));
  var links = Array.from(document.querySelectorAll("#bar nav a, #overview nav a"));
  var projects = document.getElementById("projects"), strip = document.getElementById("strip"), wins = Array.from(strip.children);
  var lab = document.getElementById("openshift"), hero = document.querySelector(".hero");
  var dialog = document.getElementById("overview"), current = "", win = -1, reach = 0;

  /* ---- light the bio word by word ---- */
  var bio = document.getElementById("bio"), words = [];
  (function split(node) {
    Array.from(node.childNodes).forEach(function (n) {
      if (n.nodeType !== 3) return split(n);
      var bits = document.createDocumentFragment();
      n.data.split(/(\s+)/).forEach(function (w) {
        if (!w.trim()) return bits.append(w);
        var s = document.createElement("span"); s.textContent = w; words.push(s); bits.append(s);
      });
      n.replaceWith(bits);
    });
  })(bio);

  /* ---- layout ---- */
  function pinned() { return !phone.matches && !calm.matches; }
  function measure() {
    projects.classList.toggle("pinned", pinned());
    strip.style.transform = "";
    reach = pinned() ? Math.max(0, strip.scrollWidth - innerWidth) : 0;
    projects.style.height = pinned() ? innerHeight + reach + "px" : "";
    update();
  }

  /* ---- everything that follows the scroll position ---- */
  function clamp(v) { return Math.max(0, Math.min(1, v)); }
  function update() {
    var h = innerHeight, y = scrollY, id = spaces[0].id;
    spaces.forEach(function (s) { if (s.getBoundingClientRect().top < h * .5) id = s.id; });
    if (id !== current) {
      current = id;
      links.forEach(function (a) { a.hash === "#" + id ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"); });
    }
    var r = lab.getBoundingClientRect(), into = clamp((h * .55 - r.top) / (h * .5)), out = clamp((r.bottom - h * .5) / (h * .45));
    var mix = Math.min(into, out), away = clamp(y / (h * .75));
    window.World.set({ mood: id, travel: y * .006, mix: mix, dim: Math.max(mix, 1 - away * (id === "contact" ? .52 : .62)) });

    hero.style.opacity = 1 - clamp((y - h * .25) / (h * .5));
    var b = bio.getBoundingClientRect(), lit = calm.matches ? 1 : clamp((h * .85 - b.top) / (b.height + h * .3)) * 1.05;
    words.forEach(function (w, i) { w.classList.toggle("lit", i / words.length < lit); });

    if (pinned()) {
      var p = clamp(-projects.getBoundingClientRect().top / (reach || 1));
      strip.style.transform = "translate3d(" + -p * reach + "px,0,0)";
      setWin(Math.round(p * (wins.length - 1)));
    }
  }
  function setWin(i) { if (i === win) return; win = i; wins.forEach(function (w, k) { w.classList.toggle("focused", k === i); }); }
  strip.addEventListener("scroll", function () {
    if (!pinned()) setWin(Math.round(strip.scrollLeft / Math.max(1, strip.scrollWidth - strip.clientWidth) * (wins.length - 1)));
  }, { passive: true });

  /* ---- moving around ---- */
  var soft = function () { return calm.matches ? "auto" : "smooth"; };
  function focus(id, instant) {
    var el = document.getElementById(id);
    if (!el) return false;
    if (dialog.open) dialog.close();
    scrollTo({ top: el.getBoundingClientRect().top + scrollY, behavior: instant ? "auto" : soft() });
    try { history.replaceState(null, "", "#" + id); } catch (e) { /* sandboxed preview */ }
    return true;
  }
  function step(n) {
    var i = Math.max(0, Math.min(wins.length - 1, Math.max(win, 0) + n));
    if (pinned()) scrollTo({ top: projects.offsetTop + reach * i / (wins.length - 1), behavior: soft() });
    else {
      if (current !== "projects") focus("projects");
      strip.scrollTo({ left: (strip.scrollWidth - strip.clientWidth) * i / (wins.length - 1), behavior: soft() });
    }
  }
  function overview() { dialog.open ? dialog.close() : dialog.showModal(); }

  document.addEventListener("click", function (e) {
    var a = e.target.closest('a[href^="#"]'), s = e.target.closest("[data-step]");
    if (a) { e.preventDefault(); focus(a.hash.slice(1)); }
    if (s) step(+s.dataset.step);
  });
  /* tabbing into an off-screen project brings its window in */
  strip.addEventListener("focusin", function (e) {
    var i = wins.indexOf(e.target.closest(".win"));
    if (pinned() && i !== win && e.target.matches(":focus-visible")) { strip.parentNode.scrollLeft = 0; step(i - win); }
  });
  document.getElementById("btn-overview").addEventListener("click", overview);
  dialog.querySelector(".shut").addEventListener("click", overview);
  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.id === "in") return;
    var i = spaces.findIndex(function (s) { return s.id === current; });
    var act = {
      j: function () { if (spaces[i + 1]) focus(spaces[i + 1].id); }, k: function () { if (spaces[i - 1]) focus(spaces[i - 1].id); },
      o: overview, ArrowRight: function () { step(1); }, ArrowLeft: function () { step(-1); }
    }[e.key];
    if (!act || (/Arrow/.test(e.key) && current !== "projects") || (dialog.open && e.key !== "o")) return;
    e.preventDefault(); act();
  });

  var queued = false, lastW = 0;
  addEventListener("scroll", function () { if (!queued) { queued = true; requestAnimationFrame(function () { queued = false; update(); }); } }, { passive: true });
  /* phones fire resize whenever the address bar moves: only a new width needs a new layout */
  addEventListener("resize", function () { if (phone.matches && innerWidth === lastW) return update(); lastW = innerWidth; measure(); });
  addEventListener("hashchange", function () { focus(location.hash.slice(1)); });
  lastW = innerWidth; measure(); if (win < 0) setWin(0);
  if (document.fonts) document.fonts.ready.then(measure);
  if (document.getElementById(location.hash.slice(1))) focus(location.hash.slice(1), true);

  return { wins: spaces, focus: focus, step: step, overview: overview, calm: calm, phone: phone, current: function () { return current; } };
})();
