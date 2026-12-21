/* The terminal. Commands read the page itself, so output always matches the content. */
(function () {
  "use strict";

  var WM = window.WM, C = window.Cluster;
  var term = document.getElementById("term"), out = document.getElementById("out"), input = document.getElementById("in");
  var born = Date.now(), history = [], at = 0, lastPrompt = null;

  var LINKS = {
    github: "https://github.com/mhammdalbadiah",
    linkedin: "https://www.linkedin.com/in/mohammed-al-badiah-7b4294321",
    youtube: "https://www.youtube.com/@itsts_11",
    email: "mailto:m.a.albadiah@gmail.com"
  };

  /* ---- helpers ---- */
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
  function span(cls, s) { return '<span class="' + cls + '">' + esc(s) + "</span>"; }
  function link(cmd, label) { return '<button type="button" data-run="' + esc(cmd) + '">' + esc(label || cmd) + "</button>"; }
  function pad(s, n) { s = String(s); while (s.length < n) s += " "; return s; }
  function text(el) { return el.textContent.trim().replace(/\s+/g, " "); }
  function all(sel) { return Array.from(document.querySelectorAll(sel)); }
  function uptime() { var s = Math.floor((Date.now() - born) / 1000); return (s >= 60 ? Math.floor(s / 60) + "m " : "") + s % 60 + "s"; }
  function print(html, cls) {
    var d = document.createElement("div");
    d.innerHTML = html; if (cls) d.className = cls;
    out.append(d);
    while (out.children.length > 200) out.firstChild.remove();
    term.classList.add("open");
    /* keep the command line in view when its output is taller than the sheet */
    out.scrollTop = lastPrompt ? Math.min(out.scrollHeight, lastPrompt.offsetTop - 12) : out.scrollHeight;
  }
  function close() { term.classList.remove("open"); }
  function go(id) {
    print(span("ok", "focused window: " + id));
    WM.focus(id);
    if (WM.phone.matches) close();
  }
  function open(url, name) {
    print(span("ok", "opening " + name));
    if (url.indexOf("mailto:") === 0) location.href = url; else window.open(url, "_blank", "noopener,noreferrer");
  }

  /* ---- content read from the page ---- */
  function entries() {
    var list = [];
    [["certs", "#certs .item"], ["projects", "#projects .item"], ["stack", "#stack .tag"], ["roadmap", "#roadmap li .name"]].forEach(function (g) {
      all(g[1]).forEach(function (el) {
        list.push({ where: g[0], title: text(el.querySelector(".name") || el), body: text(el).toLowerCase(), exact: g[0] === "stack" });
      });
    });
    return list;
  }
  function grep(q) {
    var needle = q.toLowerCase(), word = new RegExp("(^|[^a-z0-9])" + needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "($|[^a-z0-9])");
    var hits = entries().filter(function (e) { return needle.length < 3 ? word.test(e.body) : e.body.indexOf(needle) > -1; });
    if (!hits.length) return print(span("e", "no matches for " + q));
    print(hits.map(function (h) { return link(h.where, "~/" + h.where) + ": " + esc(h.title); }).join("\n"));
  }
  function names(sel) { return all(sel).map(text); }

  /* ---- fastfetch ---- */
  function fastfetch() {
    var art = ["            ", "    ______  ", "   /      | ", "  /       | ", "_/        |_", "            ", " badiah.dev "];
    var info = [
      span("k", "mohammed") + "@" + span("k", "fedora"), "---------------",
      ["OS", "Fedora Linux x86_64"], ["WM", "niri (scrollable tiling)"], ["Shell", "nushell"], ["Terminal", "ghostty"],
      ["Editor", "Neovim"], ["SELinux", "enforcing"], ["Containers", "podman, " + C.pods.length + " pods in the lab"], ["Uptime", uptime()]
    ];
    print(info.map(function (l, i) { return span("k", art[i] || "            ") + "  " + (Array.isArray(l) ? span("k", l[0]) + ": " + esc(l[1]) : l); }).join("\n"), "art");
  }

  /* ---- oc / kubectl ---- */
  function oc(args) {
    var verb = args[0], what = (args[1] || "").replace(/s$/, ""), name = args[2] || "";
    if (what.indexOf("/") > 0) { name = args[1].split("/")[1]; what = what.split("/")[0]; }
    if (verb === "get" && /^(pod|po|all)$/.test(what)) {
      return print(pad("NAME", 30) + pad("STATUS", 19) + "NODE\n" + C.pods.map(function (p) {
        return pad(p.name, 30) + span(p.status === "Running" ? "ok" : "w", pad(p.status, 19)) + p.node;
      }).join("\n") + "\n" + link("openshift", "open the lab"), "art");
    }
    if (verb === "get" && /^(node|no)$/.test(what)) {
      return print(pad("NAME", 12) + "STATUS\n" + C.nodes.map(function (n) {
        return pad(n.name, 12) + (n.ready ? span("ok", "Ready") : span("w", "Ready,SchedulingDisabled"));
      }).join("\n"), "art");
    }
    if (verb === "get" && /^(deployment|deploy)$/.test(what)) {
      return print(pad("NAME", 16) + "REPLICAS\n" + C.deps.map(function (d) { return pad(d.name, 16) + d.want; }).join("\n"), "art");
    }
    if (verb === "get" && what === "event") return print(esc(C.events.slice(0, 12).join("\n") || "No events yet."));
    if (verb === "delete" && /^(pod|po)$/.test(what)) {
      if (name === "--all") { C.removeAll(); print(span("r", "all pods deleted") + "\nThe ReplicaSets are starting new ones. " + link("oc get pods")); if (WM.current() !== "openshift") WM.focus("openshift"); return; }
      var hit = C.pods.filter(function (p) { return p.name === name || (name && p.dep === name); })[0];
      return print(hit && C.remove(hit.name) ? span("r", 'pod "' + hit.name + '" deleted') : span("e", "pod not found: " + name) + "\nTry " + link("oc get pods"));
    }
    if (verb === "scale") {
      var line = args.join(" "), n = /--replicas[= ](\d+)/.exec(line);
      var dep = C.deps.filter(function (d) { return args.some(function (a) { return a.split("/").pop() === d.name; }); })[0];
      if (!n || !dep) return print("usage: oc scale deployment/ember --replicas=3");
      C.scale(dep.name, +n[1]);
      return print(span("ok", "deployment/" + dep.name + " scaled to " + dep.want) + (+n[1] > C.MAX ? " (the lab stops at " + C.MAX + ")" : ""));
    }
    if (verb === "drain" || verb === "adm" && args[1] === "drain" || verb === "uncordon" || verb === "adm" && args[1] === "uncordon") {
      var node = args[args.length - 1], drain = args.indexOf("drain") > -1;
      return print(C.setReady(node, !drain) ? span("ok", "node/" + node + (drain ? " drained" : " uncordoned")) : span("e", "node not found: " + node));
    }
    if (verb === "whoami") return print("mohammed");
    print(["oc get pods", "oc get nodes", "oc get events", "oc delete pod --all", "oc scale deployment/ember --replicas=4", "oc drain worker-1", "oc uncordon worker-1"].map(function (c) { return "  " + link(c); }).join("\n"));
  }

  /* ---- dnf, systemctl, niri, cat ---- */
  function dnf(args) {
    if (args[0] === "list") {
      return print(all("#certs .item").map(function (e) { return pad(text(e.querySelector(".when")), 10) + text(e.querySelector(".name")).replace(/[&<>]/g, esc); }).join("\n") + "\n" + link("certs", "open certs"));
    }
    if (args[0] === "install" || args[0] === "search") {
      var q = args.slice(1).filter(function (a) { return a[0] !== "-"; }).join(" ");
      if (!q) return print("usage: dnf " + args[0] + " &lt;package&gt;");
      var have = names("#stack .tag").filter(function (t) { return t.toLowerCase() === q.toLowerCase(); })[0];
      if (args[0] === "search") return grep(q);
      return print(have ? "Package " + span("k", have) + " is already installed.\nNothing to do." : span("e", "No match for argument: " + q));
    }
    if (args[0] === "upgrade" || args[0] === "update") return print("Next in the queue:\n" + names("#roadmap .todo .name").map(function (r) { return "  " + esc(r); }).join("\n"));
    print(["dnf list --installed", "dnf search kubernetes", "dnf install docker", "dnf upgrade"].map(function (c) { return "  " + link(c); }).join("\n"));
  }
  function systemctl(args) {
    if (args[0] !== "status") return print("usage: " + link("systemctl status mohammed"));
    print(span("ok", "●") + " mohammed.service - Cloud &amp; DevOps Engineer\n     Loaded: loaded (/etc/systemd/system/mohammed.service; " + span("ok", "enabled") + ")\n     Active: " + span("ok", "active (running)") + " for " + uptime() + "\n     Status: \"open to opportunities\"\n       Docs: " + link("contact"));
  }
  function niri(args) {
    var a = args.join(" ");
    if (/overview/.test(a)) { close(); input.blur(); return WM.overview(); }
    if (/column-right/.test(a)) return WM.step(1);
    if (/column-left/.test(a)) return WM.step(-1);
    if (/width/.test(a)) return WM.cycleWidth();
    if (/windows/.test(a)) return print(WM.wins.map(function (w) { return (w.id === WM.current() ? "* " : "  ") + link(w.id); }).join("\n"));
    print(["niri msg windows", "niri msg action focus-column-right", "niri msg action focus-column-left", "niri msg action switch-preset-column-width", "niri msg action toggle-overview"].map(function (c) { return "  " + link(c); }).join("\n"));
  }
  function cat(arg) {
    if (/redhat-release|os-release|fedora-release/.test(arg)) return print("Fedora Linux\nUpstream of " + span("r", "Red Hat Enterprise Linux") + ". The lab next door: " + link("openshift"));
    if (/focus/.test(arg)) return print(names("#about .focus li").map(function (l) { return "&gt; " + esc(l); }).join("\n"));
    if (/tools/.test(arg)) return print(esc(names("#stack .tags .tag").join("  ")));
    if (/roadmap/.test(arg)) return print(names("#roadmap li").map(esc).join("\n"));
    print(span("e", "cat: " + (arg || "''") + ": No such file or directory") + "\nTry " + link("cat focus.md") + "  " + link("cat tools.txt") + "  " + link("cat roadmap.md"));
  }

  /* ---- matrix rain, only when asked for ---- */
  var rain = document.getElementById("rain"), rainTimer;
  function matrix() {
    if (rainTimer) { clearInterval(rainTimer); rainTimer = null; rain.classList.remove("on"); return print("matrix: off"); }
    if (WM.calm.matches) return print("matrix: skipped, your system asks for reduced motion");
    var g = rain.getContext("2d"), w = rain.width = innerWidth, h = rain.height = innerHeight, chars = "ابتثجحخدذرزسشصضطظعغفقكلمنهوي01", drops = [];
    for (var i = 0; i < w / 16; i++) drops[i] = Math.random() * -60;
    rain.classList.add("on");
    rainTimer = setInterval(function () {
      g.globalCompositeOperation = "destination-out"; g.fillStyle = "rgba(0,0,0,.09)"; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = "source-over"; g.fillStyle = "#51a2da"; g.font = "15px monospace";
      drops.forEach(function (y, x) { g.fillText(chars[Math.floor(Math.random() * chars.length)], x * 16, y * 16); drops[x] = y * 16 > h && Math.random() > .97 ? 0 : y + 1; });
    }, 60);
    print("matrix: on. Run " + link("matrix") + " again to stop.");
  }
  function cowsay(t) {
    t = (t || "moo").slice(0, 60);
    var b = new Array(t.length + 3).join("-");
    print(" " + b + "\n&lt; " + esc(t) + " &gt;\n " + b + "\n        \\   ^__^\n         \\  (oo)\\_______\n            (__)\\       )\\/\\\n                ||----w |\n                ||     ||", "art");
  }
  function help() {
    function row(label, list) { return span("k", label) + "\n  " + list.map(function (c) { return link(c); }).join("   "); }
    print([
      row("windows", ["about", "certs", "projects", "openshift", "stack", "roadmap", "contact"]),
      row("fedora", ["fastfetch", "dnf list --installed", "dnf upgrade", "systemctl status mohammed", "getenforce", "podman ps"]),
      row("openshift", ["oc get pods", "oc get nodes", "oc delete pod --all", "oc drain worker-1", "oc"]),
      row("niri", ["niri msg windows", "niri msg action toggle-overview", "niri"]),
      row("links", ["github", "linkedin", "youtube", "email", "resume"]),
      row("more", ["grep kubernetes", "theme", "matrix", "cowsay hello", "hack", "banner", "uname", "uptime", "date", "history", "clear"]),
      span("dim", "keys: / terminal, left and right move, O overview, R width, T wallpaper, Tab completes")
    ].join("\n"));
  }

  var ALIAS = {
    whoami: "about", focus: "about", tree: "projects", which: "stack", goals: "roadmap", connect: "contact", "./connect.sh": "contact"
  };
  var CMDS = {
    help: help, man: help, "?": help,
    fastfetch: fastfetch, neofetch: fastfetch,
    oc: function (a) { oc(a); }, kubectl: function (a) { oc(a); },
    dnf: function (a) { dnf(a); }, rpm: function () { print(esc(names("#stack .tag").join("\n"))); },
    systemctl: function (a) { systemctl(a); }, niri: function (a) { niri(a); },
    podman: function () { print(pad("NAMES", 16) + "STATUS\n" + C.deps.map(function (d) { return pad(d.name, 16) + "Up " + uptime(); }).join("\n"), "art"); },
    getenforce: function () { print("Enforcing"); },
    setenforce: function (a) { print(a[0] === "0" ? span("e", "setenforce: not on this machine.") : "Enforcing"); },
    hostnamectl: function () { print(" Static hostname: fedora\nOperating System: Fedora Linux\n    Architecture: x86-64"); },
    ls: function (a) {
      if (/project/.test(a.join(" "))) return print(names("#projects .name").map(esc).join("\n") + "\n" + link("projects", "open projects"));
      if (/cert/.test(a.join(" "))) return dnf(["list"]);
      print(WM.wins.map(function (w) { return link(w.id, w.id + "/"); }).join("  "));
    },
    cd: function (a) { var id = (a[0] || "about").replace(/^~?\/|\/$/g, "").replace(/^~$/, "about"); document.getElementById(id) && WM.wins.some(function (w) { return w.id === id; }) ? go(id) : print(span("e", "cd: no such directory: " + id)); },
    cat: function (a) { cat(a.join(" ")); },
    grep: function (a) { var q = a.filter(function (x) { return x[0] !== "-" && x !== "~"; }).join(" ").replace(/^["']|["']$/g, ""); q ? grep(q) : print("usage: grep &lt;word&gt;"); },
    theme: function (a) { print("wallpaper: " + WM.sky(/^(day|night)$/.test(a[0]) ? a[0] : undefined)); },
    overview: function () { niri(["overview"]); },
    matrix: matrix, cowsay: function (a) { cowsay(a.join(" ")); },
    banner: function () { print(span("k", " __  __       _\n|  \\/  | ___ | |__   __ _ _ __ ___  _ __ ___   ___  __| |\n| |\\/| |/ _ \\| '_ \\ / _` | '_ ` _ \\| '_ ` _ \\ / _ \\/ _` |\n| |  | | (_) | | | | (_| | | | | | | | | | | |  __/ (_| |\n|_|  |_|\\___/|_| |_|\\__,_|_| |_| |_|_| |_| |_|\\___|\\__,_|"), "art"); },
    devops: function () { print("plan  code  build  test  release  deploy  operate  monitor\n" + span("dim", "and back to plan")); },
    hack: function () {
      print(span("w", "type=AVC msg=audit: denied { hack } for comm=\"visitor\" tclass=portfolio permissive=0"));
      setTimeout(function () { print("SELinux stopped you. The lab is open though: " + link("oc delete pod --all")); }, 700);
    },
    pwd: function () { print("/home/mohammed/" + WM.current()); },
    date: function () { print(esc(new Date().toString())); },
    uptime: function () { print("up " + uptime() + ",  1 user,  load average: 0.42, 0.37, 0.29"); },
    uname: function () { print("Linux fedora x86_64 GNU/Linux"); },
    echo: function (a) { print(esc(a.join(" "))); },
    history: function () { print(history.map(function (h, i) { return "  " + (i + 1) + "  " + esc(h); }).join("\n")); },
    clear: function () { lastPrompt = null; out.replaceChildren(); close(); }, cls: function () { CMDS.clear(); },
    exit: function () { out.replaceChildren(); close(); input.blur(); WM.focus("about"); }, logout: function () { CMDS.exit(); },
    github: function () { open(LINKS.github, "GitHub"); }, linkedin: function () { open(LINKS.linkedin, "LinkedIn"); }, resume: function () { open(LINKS.linkedin, "LinkedIn"); },
    youtube: function () { open(LINKS.youtube, "YouTube"); }, yt: function () { CMDS.youtube(); },
    email: function () { open(LINKS.email, "mail"); }, mail: function () { CMDS.email(); }
  };
  WM.wins.forEach(function (w) { CMDS[w.id] = function () { go(w.id); }; });
  Object.keys(ALIAS).forEach(function (k) { CMDS[k] = function () { go(ALIAS[k]); }; });

  function run(raw) {
    var line = raw.trim();
    lastPrompt = null;
    print("[" + span("k", "mohammed@fedora") + " ~]$ " + esc(line));
    lastPrompt = out.lastChild;
    if (!line) return;
    if (history[history.length - 1] !== line) history.push(line);
    at = history.length;
    var args = line.split(/\s+/);
    if (args[0] === "sudo") {
      args.shift();
      if (args[0] === "rm") return print(span("w", "SELinux is preventing rm from unlink access on the directory /."));
      if (!args.length) return print("usage: sudo &lt;command&gt;");
    }
    var name = args.shift().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(CMDS, name)) CMDS[name](args);
    else print(span("e", name + ": command not found") + "\nTry " + link("help"));
  }

  /* ---- input ---- */
  function recall(n) {
    if (!history.length) return;
    at = Math.max(0, Math.min(history.length, at + n));
    input.value = history[at] || "";
    setTimeout(function () { input.setSelectionRange(input.value.length, input.value.length); }, 0);
  }
  function complete() {
    var v = input.value.toLowerCase(), hits = Object.keys(CMDS).filter(function (c) { return c.indexOf(v) === 0; }).sort();
    if (hits.length === 1) input.value = hits[0] + " ";
    else if (hits.length) print(hits.map(function (h) { return link(h); }).join("  "));
  }
  input.addEventListener("keydown", function (e) {
    var ctrl = e.ctrlKey || e.metaKey, key = e.key.toLowerCase();
    if (e.key === "Enter") { var v = input.value; input.value = ""; run(v); if (WM.phone.matches) input.blur(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); recall(-1); }
    else if (e.key === "ArrowDown") { e.preventDefault(); recall(1); }
    else if (e.key === "Tab" && input.value && !e.shiftKey) { e.preventDefault(); complete(); }
    else if (e.key === "Escape") { close(); input.blur(); }
    else if (ctrl && key === "l") { e.preventDefault(); CMDS.clear(); }
    else if (e.ctrlKey && key === "c" && input.selectionStart === input.selectionEnd) { e.preventDefault(); print("[mohammed@fedora ~]$ " + esc(input.value) + "^C"); input.value = ""; }
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "/" && e.target !== input && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); input.focus({ preventScroll: true }); }
    if (e.key === "Escape" && e.target !== input) close();
  });
  document.getElementById("term-close").addEventListener("click", close);

  /* anything with data-run, and every tag, is a command */
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-run], .tag");
    if (b) run(b.dataset.run || 'grep "' + text(b) + '"');
    else if (WM.phone.matches && e.target.closest("#strip")) close();
  });
})();
