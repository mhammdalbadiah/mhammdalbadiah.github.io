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

/* The lab window. Pod buttons are kept between renders so focus and transitions survive. */
(function () {
  "use strict";
  var C = window.Cluster, nodesEl = document.getElementById("nodes"), depsEl = document.getElementById("deps"), eventsEl = document.getElementById("events");
  var podEls = {}, nodeEls = {}, depEls = {};

  function make(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
  }
  C.nodes.forEach(function (n) {
    var box = make("div", "node"), head = make("header"), btn = make("button"), list = make("div", "pods");
    btn.type = "button";
    btn.addEventListener("click", function () { C.setReady(n.name, !n.ready); });
    head.append(make("span", "", n.name), btn);
    box.append(head, list); nodesEl.append(box);
    nodeEls[n.name] = { box: box, btn: btn, list: list };
  });
  C.deps.forEach(function (d) {
    var row = make("div", "dep"), ctl = make("div"), less = make("button", "", "−"), n = make("span", "n"), more = make("button", "", "+");
    less.type = more.type = "button";
    less.setAttribute("aria-label", "Scale " + d.name + " down");
    more.setAttribute("aria-label", "Scale " + d.name + " up");
    less.addEventListener("click", function () { C.scale(d.name, d.want - 1); });
    more.addEventListener("click", function () { C.scale(d.name, d.want + 1); });
    ctl.append(less, n, more); row.append(make("span", "", d.name), ctl); depsEl.append(row);
    depEls[d.name] = { n: n, less: less, more: more };
  });

  C.onChange(function () {
    var seen = {};
    C.pods.forEach(function (p) {
      seen[p.name] = true;
      var el = podEls[p.name];
      if (!el) {
        el = podEls[p.name] = make("button"); el.type = "button";
        el.append(make("b", "", p.dep), make("span"));
        el.addEventListener("click", function () { C.remove(p.name); });
        nodeEls[p.node].list.append(el);
      }
      el.className = "pod " + p.status;
      el.lastChild.textContent = p.status === "ContainerCreating" ? "Creating" : p.status;
      el.setAttribute("aria-label", "Delete pod " + p.name + ", " + p.status);
      el.title = "oc delete pod " + p.name;
    });
    Object.keys(podEls).forEach(function (k) { if (!seen[k]) { podEls[k].remove(); delete podEls[k]; } });
    C.nodes.forEach(function (n) {
      var e = nodeEls[n.name];
      e.box.classList.toggle("off", !n.ready);
      e.btn.textContent = n.ready ? "drain" : "uncordon";
      e.btn.setAttribute("aria-label", (n.ready ? "Drain " : "Uncordon ") + n.name);
    });
    C.deps.forEach(function (d) {
      var e = depEls[d.name], up = C.pods.filter(function (p) { return p.dep === d.name && p.status === "Running"; }).length;
      e.n.textContent = up + "/" + d.want;
      e.less.disabled = d.want === 0; e.more.disabled = d.want === C.MAX;
    });
    eventsEl.replaceChildren.apply(eventsEl, (C.events.length ? C.events.slice(0, 4) : ["No events yet. Tap a pod to delete it."]).map(function (t) { return make("li", "", t); }));
  });
})();
