/* A small live character drawing for each project window. Only visible ones run. */
(function () {
  "use strict";
  var calm = matchMedia("(prefers-reduced-motion: reduce)");

  var ART = {
    /* Ember: a fire */
    fire: function () {
      var heat = [], w = 0, h = 0, tint = ["#5c1203", "#8f1d04", "#c93408", "#f25a12", "#ff8a1f", "#ffb938", "#ffe27a", "#fff6cf"];
      return function (put, cols, rows, t) {
        if (w !== cols || h !== rows) { w = cols; h = rows; heat = new Float32Array(w * (h + 1)); }
        var x, y;
        for (x = 0; x < w; x++) heat[h * w + x] = .72 + .28 * Math.sin(x * .35 + t * 2) * Math.sin(x * .11 - t * 1.3);
        for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
          var drift = Math.min(w - 1, Math.max(0, x + Math.round((Math.random() - .5) * 2.4)));
          heat[y * w + x] = Math.max(0, heat[(y + 1) * w + drift] - Math.random() * 1.75 / h);
        }
        for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
          var v = heat[y * w + x];
          if (v > .06) put(x, y, " .:*sS#$@"[Math.min(8, Math.floor(v * 9.5))], tint[Math.min(7, Math.floor(v * 8))]);
        }
      };
    },
    /* Homelab: a rack with blinking lights */
    rack: function () {
      var units = ["fedora", "podman", "k3s", "jenkins", "wazuh", "prometheus", "pi-hole", "samba", "tailscale"];
      return function (put, cols, rows, t) {
        units.forEach(function (name, i) {
          var y = Math.round(1 + i * (rows - 2) / units.length), x;
          if (y + 1 >= rows) return;
          for (x = 1; x < cols - 1; x++) put(x, y + 1, "_", "#1f6b5c");
          name.split("").forEach(function (c, k) { put(2 + k, y, c, "#c9fff0"); });
          for (x = 13; x < cols - 3; x++) {
            var on = Math.sin(x * 12.9 + i * 78.2 + Math.floor(t * 5 + x * .37) * 3.7) > .15;
            put(x, y, x % 3 ? (on ? "=" : "-") : "o", x % 3 ? (on ? "#38c9a4" : "#17594c") : (on ? "#eafff8" : "#1f6b5c"));
          }
        });
      };
    },
    /* AirlineSystem: a globe with flights crossing it */
    globe: function () {
      function spin(la, lo, t) { lo += t * .35; return [Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)]; }
      return function (put, cols, rows, t, ratio) {
        var r = Math.min(cols * ratio, rows) * .47, cx = cols / 2, cy = rows / 2, i, k, p;
        function plot(p, lift, c, col) { if (p[2] > -.05) put(Math.round(cx + p[0] * r * lift / ratio), Math.round(cy - p[1] * r * lift), c, col); }
        for (i = -8; i <= 8; i++) for (k = 0; k < 90; k++) { p = spin(i * .18, k * .0698, t); plot(p, 1, p[2] > .55 ? "o" : p[2] > .25 ? ":" : ".", p[2] > .5 ? "#9cc8ff" : "#4f8fee"); }
        [[.43, .81, .9, -.3], [.43, .81, -.4, 2.1], [.43, .81, .75, 3.6], [.43, .81, .2, 1.9]].forEach(function (f, n) {
          var head = (t * .22 + n * .27) % 1;
          for (k = 0; k <= 60; k++) {
            var s = k / 60, on = s <= head;
            p = spin(f[0] + (f[2] - f[0]) * s, f[1] + (f[3] - f[1]) * s, t);
            if (on) plot(p, 1 + Math.sin(s * Math.PI) * .16, s > head - .03 ? "@" : "+", "#ffffff");
          }
        });
      };
    },
    /* g: a commit graph that keeps growing */
    graph: function () {
      var rowsText = ["*      ", "|\\     ", "| *    ", "* |    ", "| |\\   ", "| | *  ", "| * |  ", "* | |  ", "| |/   ", "| *    ", "|/     ", "*      "];
      var words = ["g build", "g push", "g build", "g push"];
      return function (put, cols, rows, t) {
        var off = Math.floor(t * 2.2);
        for (var y = 0; y < rows; y++) {
          var n = off - (rows - 1 - y); if (n < 0) n += 1200;
          var line = rowsText[(1200 - n % 12) % 12], x;
          for (x = 0; x < line.length; x++) if (line[x] !== " ") { put(2 + x * 2, y, line[x], line[x] === "*" ? "#0b57d0" : "#8aa3c7"); }
          if (line.indexOf("*") > -1) {
            var s = ((n * 2654435761) >>> 0).toString(16).slice(0, 7) + "  " + words[n % 4];
            for (x = 0; x < s.length && 18 + x < cols; x++) put(18 + x, y, s[x], x < 7 ? "#0b57d0" : "#0a1c3f");
          }
        }
      };
    }
  };

  var live = new Set();
  Array.from(document.querySelectorAll("canvas[data-art]")).forEach(function (c) {
    var draw = ART[c.dataset.art](), g = c.getContext("2d"), w, h, dpr;
    c.paint = function (t) {
      if (c.clientWidth !== w || c.clientHeight !== h) {
        w = c.clientWidth; h = c.clientHeight; dpr = Math.min(devicePixelRatio || 1, 2);
        c.width = w * dpr; c.height = h * dpr;
      }
      var cw = 9, ch = 15, cols = Math.floor(w / cw), rows = Math.floor(h / ch);
      g.setTransform(dpr, 0, 0, dpr, (w - cols * cw) / 2 * dpr, (h - rows * ch) / 2 * dpr);
      g.clearRect(-20, -20, w + 40, h + 40);
      g.font = '700 14px "Red Hat Mono", ui-monospace, monospace'; g.textBaseline = "top";
      draw(function (x, y, s, col) { g.fillStyle = col; g.fillText(s, x * cw, y * ch); }, cols, rows, t, cw / ch);
    };
    new IntersectionObserver(function (e) { if (e[0].isIntersecting) { live.add(c); if (calm.matches) for (var i = 0; i < 40; i++) c.paint(3); } else live.delete(c); }).observe(c);
  });
  var last = 0;
  (function loop(t) {
    requestAnimationFrame(loop);
    if (calm.matches || t - last < 50) return;
    last = t; live.forEach(function (c) { c.paint(t / 1000); });
  })(0);
})();
