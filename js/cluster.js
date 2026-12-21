/* A tiny Kubernetes-style cluster: desired state in, reconcile loop, pods out. */
window.Cluster = (function () {
  "use strict";

  var MAX = 4;
  var deps = [
    { name: "ember", want: 2, hash: "7c9f4d" },
    { name: "homelab", want: 2, hash: "5b8d6f" },
    { name: "airlinesystem", want: 1, hash: "6d4c9b" },
    { name: "g", want: 1, hash: "84f7c5" }
  ];
  var nodes = [
    { name: "worker-0", ready: true },
    { name: "worker-1", ready: true },
    { name: "worker-2", ready: true }
  ];
  var pods = [], events = [], listeners = [];

  function suffix() {
    var chars = "bcdfghjklmnpqrstvwxz2456789", s = "";
    while (s.length < 5) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  }
  function find(list, name) { return list.filter(function (x) { return x.name === name; })[0]; }
  function emit() { listeners.forEach(function (fn) { fn(); }); }
  function log(text) { events.unshift(text); events.length = Math.min(events.length, 40); }
  function live(dep) { return pods.filter(function (p) { return p.dep === dep && p.status !== "Terminating"; }); }

  function quietestNode() {
    return nodes.filter(function (n) { return n.ready; }).map(function (n) {
      return { name: n.name, load: pods.filter(function (p) { return p.node === n.name; }).length };
    }).sort(function (a, b) { return a.load - b.load; })[0];
  }

  function start(dep, instant) {
    var node = quietestNode();
    if (!node) return false;
    var pod = { name: dep.name + "-" + dep.hash + "-" + suffix(), dep: dep.name, node: node.name, status: instant ? "Running" : "ContainerCreating", born: Date.now() };
    pods.push(pod);
    if (!instant) {
      log("Scheduled " + pod.name + " on " + node.name);
      setTimeout(function () {
        if (pod.status !== "ContainerCreating") return;
        pod.status = "Running"; log("Started " + pod.name); emit();
      }, 1100);
    }
    return true;
  }
  function stop(pod) {
    if (pod.status === "Terminating") return;
    pod.status = "Terminating"; log("Killing " + pod.name);
    setTimeout(function () { pods.splice(pods.indexOf(pod), 1); emit(); }, 900);
  }
  function reconcile(instant) {
    deps.forEach(function (d) {
      var running = live(d.name), i;
      for (i = running.length; i < d.want; i++) {
        if (!start(d, instant)) { log("FailedScheduling " + d.name + ": every node is drained"); break; }
      }
      for (i = d.want; i < running.length; i++) stop(running[i]);
    });
    emit();
  }

  reconcile(true);

  return {
    MAX: MAX, deps: deps, nodes: nodes, pods: pods, events: events,
    onChange: function (fn) { listeners.push(fn); fn(); },
    remove: function (name) {
      var pod = find(pods, name);
      if (!pod || pod.status === "Terminating") return false;
      stop(pod); reconcile(); return true;
    },
    removeAll: function () { pods.slice().forEach(stop); reconcile(); },
    scale: function (name, n) {
      var d = find(deps, name);
      if (!d) return false;
      d.want = Math.max(0, Math.min(MAX, n)); log("Scaled " + name + " to " + d.want); reconcile(); return true;
    },
    setReady: function (name, ready) {
      var node = find(nodes, name);
      if (!node) return false;
      node.ready = ready; log((ready ? "Uncordoned " : "Drained ") + name);
      if (!ready) pods.forEach(function (p) { if (p.node === name) stop(p); });
      reconcile(); return true;
    }
  };
})();

/* The controls around the 3D cluster. The pods themselves are drawn and labelled by world.js. */
(function () {
  "use strict";
  var C = window.Cluster, depEls = {}, nodeEls = {};
  function make(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    if (tag === "button") el.type = "button";
    return el;
  }
  C.deps.forEach(function (d) {
    var row = make("div", "dep"), less = make("button", "", "−"), n = make("b"), more = make("button", "", "+");
    less.setAttribute("aria-label", "Scale " + d.name + " down");
    more.setAttribute("aria-label", "Scale " + d.name + " up");
    less.addEventListener("click", function () { C.scale(d.name, d.want - 1); });
    more.addEventListener("click", function () { C.scale(d.name, d.want + 1); });
    row.append(make("span", "", d.name), less, n, more);
    document.getElementById("deps").append(row);
    depEls[d.name] = { n: n, less: less, more: more };
  });
  C.nodes.forEach(function (n) {
    var btn = make("button");
    btn.addEventListener("click", function () { C.setReady(n.name, !n.ready); });
    document.getElementById("nodes").append(btn);
    nodeEls[n.name] = btn;
  });
  C.onChange(function () {
    C.deps.forEach(function (d) {
      var e = depEls[d.name];
      e.n.textContent = C.pods.filter(function (p) { return p.dep === d.name && p.status === "Running"; }).length + "/" + d.want;
      e.less.disabled = d.want === 0; e.more.disabled = d.want === C.MAX;
    });
    C.nodes.forEach(function (n) {
      nodeEls[n.name].textContent = (n.ready ? "drain " : "uncordon ") + n.name.replace("-", "\u2011");
      nodeEls[n.name].classList.toggle("off", !n.ready);
    });
    document.getElementById("event").textContent = C.events[0] || "All pods running";
  });
})();
