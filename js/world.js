/*
 * The world: a 3D scene drawn in terminal characters.
 * Pass 1 ray-traces one sample per character cell (a phone is only a few thousand cells).
 * Pass 2 turns each sample into a glyph from a Red Hat Mono atlas.
 */
window.World = (function () {
  "use strict";

  var canvas = document.getElementById("world");
  var calm = matchMedia("(prefers-reduced-motion: reduce)");
  var gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "high-performance" });
  var RAMP = " .'`:-~=+*coxX%#@", MAX_PODS = 16;

  var VERT = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";

  var SCENE = [
    "precision highp float;",
    "uniform vec2 R,M;uniform float T,Z,ASP,MIX,BOOT,SH,STARS,RAIN,GLITCH,FL,OY;uniform vec3 RIP;",
    "uniform vec3 TOP,BOT,ROCK,SUN,CE,CR,CU,CF,SZ;uniform vec3 S[3];uniform vec4 P[16];",
    "float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}",
    "float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);",
    " return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}",
    "float fbm(vec2 p){return noise(p)*.55+noise(p*2.1+7.)*.27+noise(p*4.3+3.)*.13+noise(p*8.7)*.05;}",
    /* flat-topped cliffs with a winding valley to fly through */
    "float land(vec2 q){float n=fbm(q*.17),t=n*8.,h=(floor(t)+smoothstep(.62,.95,fract(t)))*.92;",
    " float v=abs(q.x-sin(q.y*.13)*1.8);return h*smoothstep(1.6,8.5,v)+fbm(q*.8)*.35;}",
    "vec3 terrain(vec2 p,vec2 cell){",
    " vec3 ro=vec3(sin(Z*.13)*1.8,2.9,Z);",
    " vec3 rd=normalize(vec3(p.x+M.x*.22,p.y-.06+M.y*.07,1.45));",
    " vec3 sd=normalize(vec3(.2*min(1.,ASP*1.1),SH,1.));float t=.3,hit=0.;vec3 q;",
    " for(int i=0;i<96;i++){q=ro+rd*t;float d=q.y-land(q.xz);if(d<.004*t){hit=1.;break;}t+=max(d*.42,.02*t);if(t>70.)break;}",
    " float sky=clamp(rd.y*1.9,0.,1.);vec3 col=mix(BOT,TOP,pow(sky,.55));",
    " float s=dot(rd,sd);float disc=smoothstep(.9885,.9895,s);",
    " col+=SUN*(pow(max(s,0.),60.)*.35+pow(max(s,0.),8.)*.12);",
    " col=mix(col,SUN*(.82+.18*noise(p*9.)),disc);",
    " float st=hash(cell);col+=STARS*step(.984,st)*(1.-disc)*(.45+.55*sin(T*1.5+st*900.))*sky*1.6;",
    " if(hit>.5){vec2 e=vec2(.06+.01*t,0.);float h=land(q.xz);",
    "  vec3 n=normalize(vec3(h-land(q.xz+e.xy),e.x,h-land(q.xz+e.yx)));",
    "  vec3 ld=normalize(vec3(.75,.55,-.35));float dif=max(dot(n,ld),0.);",
    "  float strata=.72+.28*step(.45,fract(q.y*2.3));",
    "  float torch=exp(-length(p-M*vec2(ASP,1.))*2.4)*.5;",
    "  vec3 c=ROCK*(.1+dif*.95+torch)*strata+SUN*pow(max(1.+dot(n,rd),0.),3.)*.18;",
    "  col=mix(mix(BOT,SUN,.12),c,exp(-t*.052));}",
    " return col;}",
    "vec2 box(vec3 ro,vec3 rd,vec3 b,out vec3 n){vec3 m=1./rd,k=abs(m)*b,a=-m*ro-k,c=-m*ro+k;",
    " float tn=max(max(a.x,a.y),a.z),tf=min(min(c.x,c.y),c.z);n=-sign(rd)*step(a.yzx,a.xyz)*step(a.zxy,a.xyz);",
    " return tn>tf||tf<0.?vec2(-1.):vec2(tn,tf);}",
    "vec3 cluster(vec2 p){p.y-=OY;vec3 rd=normalize(CR*p.x+CU*p.y+CF*FL),n,bn;float best=1e5;",
    " float w=sin(p.x*3.+T*.5)+sin(p.y*4.-T*.4)+sin((p.x+p.y)*3.+T*.3);",
    " vec3 col=mix(vec3(.72,0.,.02),vec3(.96,.05,.04),.5+w*.16);",
    " for(int i=0;i<3;i++){vec2 h=box(CE-S[i],rd,SZ,n);if(h.x>0.&&h.x<best){best=h.x;col=vec3(.2,0.,.01)*(.8+n.y*1.1)+.02;}}",
    " for(int i=0;i<16;i++){if(P[i].w<.02)continue;vec3 o=CE-P[i].xyz;vec2 h=box(o,rd,vec3(.43*P[i].w),n);",
    "  if(h.x>0.&&h.x<best){best=h.x;vec3 q=abs(o+rd*h.x)/(.43*P[i].w);",
    "   float edge=q.x+q.y+q.z-max(q.x,max(q.y,q.z))-min(q.x,min(q.y,q.z));",
    "   float l=.5+max(n.y,0.)*.5+abs(n.z)*.28;l*=1.-smoothstep(.8,.84,edge)*.42;col=mix(vec3(.5,.02,.05),vec3(1.,.98,.96),l);}}",
    " return col;}",
    "void main(){vec2 cell=floor(gl_FragCoord.xy),uv=gl_FragCoord.xy/R;vec2 p=(uv*2.-1.)*vec2(ASP,1.);",
    " p.x+=GLITCH*(hash(vec2(floor(cell.y/3.),floor(T*18.)))-.5)*.9;",
    " vec2 rp=p-RIP.xy;float rd=length(rp),ring=exp(-pow((rd-RIP.z*2.1)*5.,2.))*exp(-RIP.z*1.7)*step(0.,RIP.z);p-=rp/(rd+.001)*ring*.3;",
    " float h=hash(cell+3.);vec3 c=h<MIX?cluster(p):terrain(p,cell);",
    " float k=smoothstep(0.,.12,MIX)*smoothstep(1.,.88,MIX);c+=k*step(.9,hash(cell+floor(T*14.)))*.35;",
    " c+=ring*.55;",
    " float col=hash(vec2(cell.x,1.)),y=fract(uv.y+T*(.12+col*.35)+col*9.);c=mix(c,c*.25+vec3(.55,.85,1.)*pow(1.-y,7.)*1.3,RAIN);",
    " float b=BOOT*1.7-(1.-uv.y)*.7;if(h>b)c=mix(TOP,ROCK,.6*step(.72,hash(cell+floor(T*16.))))*step(h-.25,b)+TOP*step(b,h-.25);",
    " gl_FragColor=vec4(clamp(c,0.,1.),1.);}"
  ].join("\n");

  var GLYPH = [
    "precision highp float;uniform sampler2D A,B;uniform vec2 C,R;uniform float N,DIM;uniform vec3 BASE;",
    "void main(){vec2 g=gl_FragCoord.xy/C,cell=floor(g),f=g-cell;vec3 s=texture2D(A,(cell+.5)/R).rgb;",
    " float l=dot(s,vec3(.34,.44,.22));l=clamp(max(l,max(s.r,max(s.g,s.b))*.62),0.,.999);",
    " float i=floor(pow(l,.85)*N);float m=texture2D(B,vec2((i+f.x)/N,f.y)).r;",
    " vec2 o=1./R,q=(cell+.5)/R;vec3 n=(texture2D(A,q+vec2(o.x,0)).rgb+texture2D(A,q-vec2(o.x,0)).rgb+texture2D(A,q+vec2(0,o.y)).rgb+texture2D(A,q-vec2(0,o.y)).rgb)*.25;",
    " vec3 bg=mix(BASE,min(s,n*1.15),.5);vec3 c=mix(bg,min(s*1.3+.03,1.),m);",
    " gl_FragColor=vec4(mix(BASE,c,DIM),1.);}"
  ].join("\n");

  /* one sky per workspace: night at the top of the page, daylight at the end */
  function rgb(hex) { var n = parseInt(hex, 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
  function mood(top, bot, rock, sun, height, stars) { return { top: rgb(top), bot: rgb(bot), rock: rgb(rock), sun: rgb(sun), height: height, stars: stars }; }
  var MOODS = {
    about: mood("040c26", "1746a0", "6db4ff", "eef6ff", .34, 1),
    certs: mood("0a1240", "3a3fb8", "8f9bff", "ffe9d6", .22, .8),
    projects: mood("0a1f5c", "2f6fe0", "8cc4ff", "ffffff", .16, .5),
    openshift: mood("8a0008", "ee0000", "ff7a5c", "ffd9c2", .1, 0),
    stack: mood("4b1060", "ff5a36", "ff9a62", "ffd27a", .1, .3),
    roadmap: mood("16246e", "f0805a", "ffb489", "fff0c4", .15, .15),
    contact: mood("0f55c8", "58a9ff", "dff0ff", "fff7d8", .38, 0)
  };
  var now = JSON.parse(JSON.stringify(MOODS.about));

  var state = { mood: "about", dim: 1, mix: 0, travel: 0 }, forced = null;
  var cur = { dim: 1, mix: 0, travel: 0, rain: 0, glitch: 0, mx: 0, my: 0 };
  var mouse = { x: 0, y: 0 }, rip = { x: 0, y: 0, t: -1 }, rainOn = false, started = performance.now(), last = started;
  var W = 0, H = 0, asp = 1, cols = 0, rows = 0, cw = 7, ch = 12, dpr = 1, OY = 0;
  var scene, glyph, fbo, sceneTex, atlas, lost = false;
  var coarse = 1, slow = 0, frames = 0; /* larger characters when a device cannot keep up */

  /* ---- gl plumbing ---- */
  function shader(type, src) {
    var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function program(frag) {
    var p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, frag));
    gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) { var info = gl.getActiveUniform(p, i); u[info.name.replace("[0]", "")] = gl.getUniformLocation(p, info.name); }
    return { p: p, u: u };
  }
  function texture(filter) {
    var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (p) { gl.texParameteri(gl.TEXTURE_2D, p[0], p[1]); });
    return t;
  }
  function drawAtlas() {
    var c = document.createElement("canvas"), w = Math.round(cw * dpr), h = Math.round(ch * dpr), g;
    c.width = w * RAMP.length; c.height = h;
    g = c.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, c.width, h);
    g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = "700 " + ch * dpr * .98 + 'px "Red Hat Mono", ui-monospace, Menlo, monospace';
    RAMP.split("").forEach(function (s, i) {
      g.save(); g.beginPath(); g.rect(i * w, 0, w, h); g.clip(); g.fillText(s, (i + .5) * w, h * .53); g.restore();
    });
    gl.bindTexture(gl.TEXTURE_2D, atlas); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  }
  function resize() {
    W = canvas.clientWidth; H = canvas.clientHeight; dpr = Math.min(devicePixelRatio || 1, 2);
    var small = W < 700; cw = (small ? 5 : 6) * coarse; ch = (small ? 8 : 10) * coarse; asp = W / H;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    if (!gl || lost) return;
    cols = Math.ceil(canvas.width / Math.round(cw * dpr)); rows = Math.ceil(canvas.height / Math.round(ch * dpr));
    gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    drawAtlas();
  }
  function setup() {
    scene = program(SCENE); glyph = program(GLYPH);
    var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    sceneTex = texture(gl.NEAREST); atlas = texture(gl.LINEAR);
    resize();
    fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sceneTex, 0);
  }

  /* ---- the cluster in 3D ---- */
  var labels = document.getElementById("labels"), actors = {}, podData = new Float32Array(MAX_PODS * 4), cam = {};
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function tall() { return asp < .95; }
  function slab(i) { return tall() ? [0, (1 - i) * 1.85, 0] : [(i - 1) * 3.1, -.6, 0]; }
  function slot(node, k) {
    var s = slab(node), across = tall() ? 4 : 2, x = tall() ? [1, 2, 0, 3][k % 4] : k % 2, z = Math.floor(k / across) % 2, y = Math.floor(k / (across * 2));
    return [s[0] + (x - (across - 1) / 2) * 1.05, s[1] + .54 + y, s[2] + .52 - z * 1.04];
  }
  function aim(time) {
    var yaw = (tall() ? .42 : .5) + Math.sin(time * .3) * .16 + cur.mx * .35, pitch = tall() ? .24 : .42, dist = tall() ? 11 : 10.5;
    cam.e = [Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist + .3, Math.cos(yaw) * Math.cos(pitch) * dist];
    cam.f = norm([-cam.e[0], .3 - cam.e[1], -cam.e[2]]);
    cam.r = norm(cross(cam.f, [0, 1, 0])); cam.u = cross(cam.r, cam.f);
    cam.l = tall() ? Math.min(1.75, asp * 3.6) : Math.min(2.75, asp * 1.7); OY = tall() ? .09 : -.02;
  }
  function project(v) {
    var d = [v[0] - cam.e[0], v[1] - cam.e[1], v[2] - cam.e[2]], z = dot(d, cam.f);
    return [(dot(d, cam.r) / z * cam.l / asp * .5 + .5) * W, (.5 - (dot(d, cam.u) / z * cam.l + OY) * .5) * H, z];
  }
  function stage(dt) {
    var C = window.Cluster, seen = {}, i = 0, open = cur.mix > .85;
    podData.fill(0);
    C.nodes.forEach(function (n, ni) {
      C.pods.filter(function (p) { return p.node === n.name; }).forEach(function (p, k) {
        var to = slot(ni, k), a = actors[p.name], dying = p.status === "Terminating";
        if (!a) {
          a = actors[p.name] = { x: to[0], y: to[1] + (p.status === "Running" ? 0 : 5), z: to[2], s: p.status === "Running" ? 1 : .2, el: document.createElement("button") };
          a.el.type = "button"; a.el.textContent = p.dep.replace("system", "");
          a.el.addEventListener("click", function () { ripple(a.sx, a.sy); C.remove(p.name); });
          labels.append(a.el);
        }
        seen[p.name] = true;
        var q = 1 - Math.exp(-dt * 7), size = dying ? 0 : p.status === "Running" ? 1 : .72;
        a.x += (to[0] - a.x) * q; a.y += (to[1] - a.y) * q; a.z += (to[2] - a.z) * q; a.s += (size - a.s) * q;
        var j = dying ? (Math.random() - .5) * .22 : 0, at = project([a.x, a.y, a.z]);
        a.sx = at[0]; a.sy = at[1];
        if (i < MAX_PODS) podData.set([a.x + j, a.y, a.z + j, a.s], i++ * 4);
        a.el.style.transform = "translate(" + at[0].toFixed(1) + "px," + at[1].toFixed(1) + "px) translate(-50%,-50%)";
        a.el.style.zIndex = Math.round(100 - at[2] * 4);
        a.el.style.opacity = dying ? 0 : 1;
        a.el.setAttribute("aria-label", "Delete pod " + p.name + ", " + p.status);
      });
    });
    Object.keys(actors).forEach(function (k) { if (!seen[k]) { actors[k].el.remove(); delete actors[k]; } });
    labels.classList.toggle("on", open);
  }

  /* ---- frame ---- */
  function lerp3(a, b, q) { for (var i = 0; i < 3; i++) a[i] += (b[i] - a[i]) * q; }
  function frame(t) {
    requestAnimationFrame(frame);
    if (document.hidden || lost) return;
    if (calm.matches && t - last < 200) return;
    var dt = Math.min((t - last) / 1000, .1), time = calm.matches ? 8 : (t - started) / 1000; last = t;
    if (!calm.matches && time > 2 && coarse < 2) {
      frames++; if (dt > .034) slow++;
      if (frames === 60) { if (slow > 30) { coarse += .5; resize(); } frames = slow = 0; }
    }
    var q = calm.matches ? 1 : 1 - Math.exp(-dt * 4.5), to = MOODS[forced || state.mood];
    ["top", "bot", "rock", "sun"].forEach(function (k) { lerp3(now[k], to[k], q); });
    now.height += (to.height - now.height) * q; now.stars += (to.stars - now.stars) * q;
    cur.dim += (state.dim - cur.dim) * q; cur.mix += (state.mix - cur.mix) * Math.min(1, q * 1.6); if (Math.abs(state.mix - cur.mix) < .004) cur.mix = state.mix;
    cur.travel += (state.travel - cur.travel) * q; cur.rain += ((rainOn ? 1 : 0) - cur.rain) * q; cur.glitch *= Math.exp(-dt * 3);
    cur.mx += (mouse.x - cur.mx) * q; cur.my += (mouse.y - cur.my) * q;
    if (rip.t >= 0) { rip.t += dt; if (rip.t > 3) rip.t = -1; }
    aim(time); stage(dt);

    var u = scene.u;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, cols, rows); gl.useProgram(scene.p);
    gl.uniform2f(u.R, cols, rows); gl.uniform2f(u.M, cur.mx, cur.my); gl.uniform3f(u.RIP, rip.x * asp, rip.y, calm.matches ? -1 : rip.t);
    var f = { T: time, Z: 24 + time * .55 + cur.travel, ASP: asp, MIX: cur.mix, BOOT: calm.matches ? 1.1 : Math.min(time / 1.1, 1.1), SH: now.height, STARS: now.stars, RAIN: cur.rain, GLITCH: cur.glitch, FL: cam.l, OY: OY };
    Object.keys(f).forEach(function (k) { gl.uniform1f(u[k], f[k]); });
    gl.uniform3fv(u.TOP, now.top); gl.uniform3fv(u.BOT, now.bot); gl.uniform3fv(u.ROCK, now.rock); gl.uniform3fv(u.SUN, now.sun);
    gl.uniform3fv(u.CE, cam.e); gl.uniform3fv(u.CR, cam.r); gl.uniform3fv(u.CU, cam.u); gl.uniform3fv(u.CF, cam.f);
    gl.uniform3f(u.SZ, tall() ? 2.15 : 1.2, .09, 1.15); gl.uniform3fv(u.S, slab(0).concat(slab(1), slab(2))); gl.uniform4fv(u.P, podData);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    u = glyph.u;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.useProgram(glyph.p);
    gl.bindTexture(gl.TEXTURE_2D, sceneTex); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, atlas);
    gl.uniform1i(u.A, 0); gl.uniform1i(u.B, 1);
    gl.uniform2f(u.C, Math.round(cw * dpr), Math.round(ch * dpr)); gl.uniform2f(u.R, cols, rows);
    gl.uniform1f(u.N, RAMP.length); gl.uniform1f(u.DIM, cur.dim);
    var red = cur.mix; gl.uniform3f(u.BASE, now.top[0] + (.62 - now.top[0]) * red, now.top[1] * (1 - red), now.top[2] * (1 - red));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function ripple(x, y) { rip = { x: x / W * 2 - 1, y: 1 - y / H * 2, t: 0 }; }

  addEventListener("pointermove", function (e) { if (e.pointerType === "mouse") { mouse.x = e.clientX / W * 2 - 1; mouse.y = 1 - e.clientY / H * 2; } }, { passive: true });
  document.addEventListener("click", function (e) { if (!e.target.closest("a, button, input, label, summary, #term, dialog")) ripple(e.clientX, e.clientY); });
  addEventListener("resize", resize);
  canvas.addEventListener("webglcontextlost", function (e) { e.preventDefault(); lost = true; });
  canvas.addEventListener("webglcontextrestored", function () { lost = false; setup(); });

  if (gl) {
    try {
      setup(); requestAnimationFrame(frame);
      if (document.fonts) document.fonts.load('700 12px "Red Hat Mono"').then(drawAtlas);
    } catch (e) { gl = null; console.warn("World disabled:", e.message); }
  }
  if (!gl) document.documentElement.classList.add("no-gl");

  return {
    set: function (s) { Object.assign(state, s); },
    ripple: ripple,
    rain: function () { rainOn = !rainOn; return rainOn; },
    glitch: function () { if (!calm.matches) cur.glitch = 1; },
    sky: function (name) {
      var order = [null, "contact", "stack", "about"], names = { day: "contact", sunset: "stack", night: "about", auto: null };
      forced = name in names ? names[name] : order[(order.indexOf(forced) + 1) % order.length];
      return Object.keys(names).filter(function (k) { return names[k] === forced; })[0];
    }
  };
})();
