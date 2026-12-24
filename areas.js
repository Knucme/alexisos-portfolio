/* ===================================================================
   AlexisOS - areas.js
   Scenes for each ship area (opened from STATUS -> area number).
   Each entry in ShipAreas is a function(system, allSystems) that
   returns a DOM element. Areas without a scene show a "survey pending"
   message, so new ones can be added one at a time.

   BRIDGE: the main control console. Built from plain HTML/CSS, so the
   buttons, switches and lights can become repair-puzzle inputs later.
   Each control has a data-ctl name for that purpose.
   =================================================================== */
(function () {
  "use strict";

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) { e.className = cls; }
    if (text != null) { e.textContent = text; }
    return e;
  }

  function seeded(n) {               // stable pseudo-random, so the panel looks the same each visit
    let x = n * 9301 + 49297;
    return function () { x = (x * 9301 + 49297) % 233280; return x / 233280; };
  }

  /* ---------- Small building blocks ---------- */
  function gauge(label, value) {     // value 0..1
    const g = el("div", "bp-gauge");
    const face = el("div", "bp-gauge-face");
    const needle = el("div", "bp-needle");
    needle.style.transform = "rotate(" + (-120 + value * 240) + "deg)";
    face.appendChild(needle);
    g.appendChild(face);
    g.appendChild(el("div", "bp-tag", label));
    return g;
  }

  function toggle(label, up) {
    const t = el("button", "bp-toggle" + (up ? " up" : ""));
    t.type = "button";
    t.dataset.ctl = "toggle-" + label.toLowerCase();
    t.appendChild(el("span", "bp-lever"));
    t.appendChild(el("span", "bp-tag", label));
    t.addEventListener("click", function (e) { e.stopPropagation(); t.classList.toggle("up"); });
    return t;
  }

  function key(label, cls) {
    const k = el("button", "bp-key " + (cls || ""), label);
    k.type = "button";
    k.dataset.ctl = "key-" + label.toLowerCase().replace(/\s+/g, "-");
    k.addEventListener("click", function (e) {
      e.stopPropagation();
      k.classList.remove("pressed");
      void k.offsetWidth;
      k.classList.add("pressed");
    });
    return k;
  }

  function knob(label, angle, white) {
    const k = el("div", "bp-knob-wrap");
    const dial = el("div", "bp-knob" + (white ? " white" : ""));
    dial.style.transform = "rotate(" + angle + "deg)";
    k.appendChild(dial);
    k.appendChild(el("div", "bp-tag", label));
    return k;
  }

  function bay(title, cls) {
    const b = el("div", "bp-bay " + (cls || ""));
    if (title) { b.appendChild(el("div", "bp-bay-title", title)); }
    return b;
  }

  /* Annunciator light for a ship system: off / amber flashing / red. */
  function annunciator(s) {
    const a = el("div", "bp-ann " + s.status, s.name.replace(" ", "\n"));
    a.dataset.sys = s.id;
    a.title = "[" + s.num + "] " + s.name + ": " + s.note;
    return a;
  }

  /* Rocker switch with an orange label. */
  function rocker(t, fault) {
    const r = el("button", "bp-rocker" + (fault ? " fault" : ""));
    r.type = "button";
    r.dataset.ctl = "rocker-" + t.toLowerCase().replace(/\s+/g, "-");
    r.appendChild(el("span", "bp-rocker-tag", t));
    r.appendChild(el("span", "bp-rocker-body"));
    r.addEventListener("click", function (e) { e.stopPropagation(); r.classList.toggle("on"); });
    return r;
  }

  /* Knobs can be turned: each click steps the pointer 30 degrees. */
  function turnable(k) {
    const dial = k.querySelector(".bp-knob");
    let angle = parseFloat(dial.dataset.angle || "0");
    dial.dataset.ctl = "knob";
    dial.style.cursor = "pointer";
    dial.addEventListener("click", function (e) {
      e.stopPropagation();
      angle = angle >= 120 ? -120 : angle + 30;
      dial.style.transform = "rotate(" + angle + "deg)";
    });
    return k;
  }
  function knobT(label, angle, white, big) {
    const k = knob(label, angle, white);
    const dial = k.querySelector(".bp-knob");
    dial.dataset.angle = angle;
    if (big) { dial.classList.add("big"); }
    return turnable(k);
  }

  /* Animation loops stop once their canvas leaves the page. Scenes are
     printed through the output queue, so a canvas can start drawing a
     moment before it is attached: only stop after it has been seen on
     the page at least once (and give up if it never shows up). */
  function gone(canvas) {
    if (canvas.isConnected) { canvas._seen = true; return false; }
    canvas._waits = (canvas._waits || 0) + 1;
    return canvas._seen || canvas._waits > 1800;
  }

  /* ---------- Cockpit pieces (bridge) ---------- */
  // Overhead panel: rows of tiny status lights, a few blinking, plus
  // labelled breaker switches. Purely decorative.
  function overhead(rand) {
    const o = el("div", "ck-over");
    for (let r = 0; r < 3; r++) {
      const row = el("div", "ck-ledrow");
      for (let i = 0; i < 34; i++) {
        const k = rand();
        const led = el("span", "ck-led " + (k < 0.45 ? "red" : k < 0.65 ? "amber" : k < 0.78 ? "green" : "off"));
        if (rand() < 0.22) { led.classList.add("blink"); led.style.animationDelay = (rand() * 3).toFixed(2) + "s"; }
        row.appendChild(led);
      }
      o.appendChild(row);
    }
    const brk = el("div", "ck-breakers");
    ["APU", "BLEED", "HYD A", "HYD B", "FUEL X", "ANTI ICE", "PITOT", "CABIN", "EMER"].forEach(function (t) {
      const b = el("span", "ck-brk" + (rand() < 0.3 ? " pop" : ""));
      b.appendChild(el("span", "ck-brk-cap"));
      b.appendChild(el("span", "ck-brk-t", t));
      brk.appendChild(b);
    });
    o.appendChild(brk);
    return o;
  }

  // Foreground throttle unit in SVG, like an airliner quadrant: a grey
  // housing with a slotted top plate, a big half round trim wheel on the
  // outer side (ribs and white index marks), and the lever: a thick curved
  // gunmetal arm out of the slot, a reverse thrust tab, and a black block
  // cap seen slightly from above. mirror flips it for the right side.
  function throttleLever(mirror) {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 220 320");
    svg.setAttribute("class", "ck-lever-svg");
    const id = "tl" + Math.random().toString(36).slice(2, 7);
    function n(tag, at, parent) {
      const e = document.createElementNS(NS, tag);
      Object.keys(at).forEach(function (k) { e.setAttribute(k, at[k]); });
      (parent || svg).appendChild(e);
      return e;
    }
    const defs = n("defs", {});
    function lin(gid, x2, y2, stops) {
      const gr = n("linearGradient", { id: id + gid, x1: 0, y1: 0, x2: x2, y2: y2 }, defs);
      stops.forEach(function (st) { n("stop", { offset: st[0], "stop-color": st[1] }, gr); });
    }
    lin("arm", 1, 0, [[0, "#0c0d10"], [0.35, "#3d4248"], [0.5, "#5d636b"], [0.65, "#2a2e33"], [1, "#08090b"]]);
    lin("cap", 0, 1, [[0, "#26292e"], [0.5, "#121418"], [1, "#040506"]]);
    lin("ctop", 0, 1, [[0, "#4a4f56"], [1, "#24272c"]]);
    lin("house", 0, 1, [[0, "#3a3f46"], [0.25, "#262a30"], [1, "#0b0c0f"]]);
    lin("plate", 0, 1, [[0, "#4b5058"], [1, "#2b2f35"]]);
    lin("wheel", 1, 0, [[0, "#0a0b0d"], [0.4, "#2e3238"], [0.6, "#3c4148"], [1, "#0e1013"]]);
    const g = n("g", mirror ? { transform: "translate(220,0) scale(-1,1)" } : {});

    // housing: top plate (seen from above) and front face
    n("path", { d: "M 70 200 L 210 200 L 200 176 L 80 176 Z", fill: "url(#" + id + "plate)" }, g);
    n("path", { d: "M 70 200 L 210 200 L 214 320 L 62 320 Z", fill: "url(#" + id + "house)" }, g);
    n("path", { d: "M 70 200 L 210 200", stroke: "rgba(255,255,255,0.25)", "stroke-width": 1.5 }, g);
    // slot in the top plate, with brush seal
    n("rect", { x: 128, y: 180, width: 22, height: 16, rx: 3, fill: "#050506" }, g);
    n("path", { d: "M 130 188 L 148 188", stroke: "#1b1d21", "stroke-width": 3, "stroke-dasharray": "2 1" }, g);
    // small panel details on the housing front
    n("rect", { x: 92, y: 232, width: 30, height: 8, rx: 2, fill: "#0a0b0d" }, g);
    n("rect", { x: 160, y: 232, width: 30, height: 8, rx: 2, fill: "#0a0b0d" }, g);
    n("rect", { x: 96, y: 234, width: 8, height: 4, fill: "#ff9a2e", opacity: 0.85 }, g);
    n("circle", { cx: 100, cy: 270, r: 6, fill: "#15171a", stroke: "#000" }, g);
    n("circle", { cx: 182, cy: 270, r: 6, fill: "#15171a", stroke: "#000" }, g);

    // half round trim wheel on the outer side, standing above the housing
    const cx = 50, cy = 196, R = 64, RX = 26;
    n("ellipse", { cx: cx, cy: cy, rx: RX, ry: R, fill: "url(#" + id + "wheel)", stroke: "#000", "stroke-width": 1.5 }, g);
    for (let i = -10; i <= 10; i++) {                         // ribs round the rim
      const yy = cy + Math.sin(i / 10 * Math.PI / 2) * (R - 2);
      const half = (RX - 1) * Math.cos(i / 10 * Math.PI / 2);
      n("line", { x1: cx - half, y1: yy, x2: cx + half, y2: yy, stroke: "#08090b", "stroke-width": 1.4 }, g);
    }
    n("path", { d: "M " + (cx + 5) + " " + (cy - R + 6) + " Q " + (cx + 12) + " " + cy + " " + (cx + 5) + " " + (cy + R - 6), stroke: "#e8e6dc", "stroke-width": 2.5, fill: "none" }, g);
    [-0.5, 0, 0.5].forEach(function (k) {                    // white index ticks
      const yy = cy + k * (R - 10);
      n("line", { x1: cx - 2, y1: yy, x2: cx + 10, y2: yy, stroke: "#e8e6dc", "stroke-width": 2 }, g);
    });
    n("path", { d: "M " + (cx - RX - 6) + " " + (cy + 24) + " L " + (cx + RX + 20) + " " + (cy + 24) + " L " + (cx + RX + 24) + " 320 L " + (cx - RX - 10) + " 320 Z",
                fill: "url(#" + id + "house)" }, g);                                                       // wheel well

    // lever arm out of the slot, curving forward toward the top
    n("path", { d: "M 128 190 C 126 150, 122 110, 128 70 L 152 70 C 148 110, 152 150, 150 190 Z", fill: "url(#" + id + "arm)" }, g);
    n("path", { d: "M 136 186 C 134 150, 132 110, 136 76", stroke: "rgba(255,255,255,0.18)", "stroke-width": 2, fill: "none" }, g);
    // reverse thrust tab
    n("path", { d: "M 148 128 L 168 124 Q 174 128 168 136 L 148 138 Z", fill: "#16181c", stroke: "#000", "stroke-width": 1 }, g);
    // block cap: top face then front face
    n("path", { d: "M 92 30 L 188 30 L 180 12 Q 178 8 172 8 L 108 8 Q 102 8 100 12 Z", fill: "url(#" + id + "ctop)" }, g);
    n("rect", { x: 90, y: 30, width: 100, height: 48, rx: 8, fill: "url(#" + id + "cap)", stroke: "#000", "stroke-width": 1.5 }, g);
    n("path", { d: "M 96 32 L 184 32", stroke: "rgba(255,255,255,0.22)", "stroke-width": 1.5 }, g);
    n("rect", { x: 136, y: 40, width: 8, height: 3, rx: 1, fill: "#e8e6dc" }, g);
    n("rect", { x: 139, y: 46, width: 2, height: 10, fill: "#e8e6dc", opacity: 0.8 }, g);
    n("rect", { x: 126, y: 78, width: 28, height: 7, fill: "rgba(0,0,0,0.55)" }, g);
    return svg;
  }

  // Side window: more starfield wrapping round the cockpit
  function sideWindow(side, rand) {
    const w = el("div", "ck-sidewin " + side);
    const glass = el("div", "ck-sidewin-glass");
    for (let i = 0; i < 26; i++) {
      const st = el("span", "ck-star");
      st.style.left = (rand() * 100).toFixed(1) + "%";
      st.style.top = (rand() * 100).toFixed(1) + "%";
      st.style.opacity = (0.3 + rand() * 0.7).toFixed(2);
      if (rand() < 0.3) { st.classList.add("tw"); st.style.animationDelay = (rand() * 3).toFixed(2) + "s"; }
      glass.appendChild(st);
    }
    w.appendChild(glass);
    // During the warp jump the side glass shows stars streaking past,
    // pouring out of the vanishing point at the edge nearest the main
    // window and stretching into longer lines as the jump builds.
    const cv = el("canvas", "ck-sidewin-warp");
    cv.width = 120; cv.height = 160;
    glass.appendChild(cv);
    function onWarp(ev) {
      if (!cv.isConnected) { document.removeEventListener("alexisos-warp", onWarp); return; }
      const ctx = cv.getContext && cv.getContext("2d");
      if (!ctx) { return; }
      glass.classList.add("warping");
      const W = cv.width, H = cv.height, secs = (ev.detail && ev.detail.seconds) || 6;
      const vx = side === "l" ? W + 10 : -10, vy = H * 0.45;          // vanishing point beside the main window
      const ps = [];
      for (let i = 0; i < 70; i++) {
        const ang = (side === "l" ? Math.PI : 0) + (Math.random() - 0.5) * 2.2;
        ps.push({ a: ang, d: 10 + Math.random() * 160, v: 0.5 + Math.random(), b: 0.4 + Math.random() * 0.6 });
      }
      const t0 = performance.now();
      (function step(now) {
        if (!cv.isConnected) { return; }
        const wp = Math.min(1.25, (now - t0) / 1000 / secs), e = Math.min(1, wp) * Math.min(1, wp);
        ctx.fillStyle = "rgba(3,4,10," + (0.35 + 0.4 * (1 - e)).toFixed(2) + ")";
        ctx.fillRect(0, 0, W, H);
        ctx.lineCap = "round";
        ps.forEach(function (p) {
          p.d += (0.4 + e * 9) * p.v;
          if (p.d > 220) { p.d = 6 + Math.random() * 20; }
          const len = 2 + e * 60 * p.v, ux = Math.cos(p.a), uy = Math.sin(p.a);
          const x = vx + ux * p.d, y = vy + uy * p.d;
          ctx.strokeStyle = "hsla(" + Math.round(220 - e * 40) + ",100%," + Math.round(82 + e * 12) + "%," + p.b.toFixed(2) + ")";
          ctx.lineWidth = 1 + e * 0.8;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - ux * len, y - uy * len); ctx.stroke();
        });
        if (wp < 1.25) { requestAnimationFrame(step); }
      })(t0);
    }
    document.addEventListener("alexisos-warp", onWarp);
    return w;
  }

  // Analog gauge drawn in SVG: steel bezel, black face, white ticks, a
  // glowing needle that trembles a little, and a glass highlight.
  function dial(label, value, unit, warn) {
    const NS = "http://www.w3.org/2000/svg";
    const w = el("div", "ck-dial" + (warn ? " warn" : ""));
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 100 100");
    function n(tag, at, parent) {
      const e = document.createElementNS(NS, tag);
      Object.keys(at).forEach(function (k) { e.setAttribute(k, at[k]); });
      (parent || svg).appendChild(e);
      return e;
    }
    const id = "g" + Math.random().toString(36).slice(2, 8);
    const defs = n("defs", {});
    const bz = n("radialGradient", { id: id + "b", cx: "35%", cy: "30%", r: "75%" }, defs);
    n("stop", { offset: "0", "stop-color": "#8a9099" }, bz);
    n("stop", { offset: "0.55", "stop-color": "#3a3f46" }, bz);
    n("stop", { offset: "1", "stop-color": "#121418" }, bz);
    const fc = n("radialGradient", { id: id + "f", cx: "50%", cy: "45%", r: "60%" }, defs);
    n("stop", { offset: "0", "stop-color": "#1b1f24" }, fc);
    n("stop", { offset: "1", "stop-color": "#07080a" }, fc);
    n("circle", { cx: 50, cy: 50, r: 48, fill: "url(#" + id + "b)" });
    n("circle", { cx: 50, cy: 50, r: 41, fill: "url(#" + id + "f)", stroke: "#000", "stroke-width": 1.5 });
    // ticks over a 240 degree sweep
    for (let i = 0; i <= 40; i++) {
      const a = (-120 + i * 6) * Math.PI / 180, major = i % 5 === 0;
      const r1 = major ? 30 : 34, r2 = 38;
      n("line", { x1: 50 + Math.sin(a) * r1, y1: 50 - Math.cos(a) * r1, x2: 50 + Math.sin(a) * r2, y2: 50 - Math.cos(a) * r2,
                  stroke: i > 32 ? "#ff4a30" : "#d9dde0", "stroke-width": major ? 1.8 : 0.8, opacity: major ? 0.95 : 0.6 });
    }
    n("text", { x: 50, y: 66, "text-anchor": "middle", class: "ck-dial-unit" }).textContent = unit;
    const needle = n("g", { class: "ck-needle" });
    needle.style.transform = "rotate(" + (-120 + value * 240) + "deg)";
    needle.style.animationDelay = (Math.random() * 2).toFixed(2) + "s";
    n("polygon", { points: "48.8,52 51.2,52 50.4,15 49.6,15", fill: warn ? "#ff5a3c" : "#f2f0e6" }, needle);
    n("circle", { cx: 50, cy: 50, r: 4.5, fill: "#2a2e34", stroke: "#000", "stroke-width": 1 });
    n("path", { d: "M 18 38 A 34 34 0 0 1 70 16", stroke: "rgba(255,255,255,0.18)", "stroke-width": 5, fill: "none", "stroke-linecap": "round" });
    w.appendChild(svg);
    w.appendChild(el("div", "ck-dial-l", label));
    return w;
  }

  // Multi function display: a small phosphor screen with a live drawing.
  function mfd(title, drawFn) {
    const W = 200, H = 150;
    const box = el("div", "ck-mfd");
    const c = el("canvas", "ck-mfd-c");
    c.width = W; c.height = H;
    c.setAttribute("role", "img");
    c.setAttribute("aria-label", title + " display");
    box.appendChild(c);
    const btns = el("div", "ck-mfd-keys");
    for (let i = 0; i < 5; i++) { btns.appendChild(el("span", "ck-mfd-key")); }
    box.appendChild(btns);
    const ctx = c.getContext && c.getContext("2d");
    if (!ctx) { return box; }
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let f = 0, raf = 0;
    function frame() {
      if (gone(c)) { cancelAnimationFrame(raf); return; }
      const t = f / 60;
      ctx.fillStyle = "#020806"; ctx.fillRect(0, 0, W, H);
      drawFn(ctx, t, W, H);
      ctx.fillStyle = "rgba(0,0,0,0.18)";                       // scanlines
      for (let y = 0; y < H; y += 3) { ctx.fillRect(0, y, W, 1); }
      ctx.font = "9px \"IBM Plex Mono\", monospace"; ctx.fillStyle = "rgba(120,255,220,0.8)";
      ctx.fillText(title, 6, 11);
      f++;
      if (!reduce) { raf = requestAnimationFrame(frame); }
    }
    frame();
    return box;
  }

  // Attitude indicator: horizon rolling gently (the ship is adrift)
  function drawAttitude(ctx, t, W, H) {
    const cx = W / 2, cy = H / 2 + 4, roll = Math.sin(t * 0.35) * 0.35, pitch = Math.sin(t * 0.22) * 12;
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, 58, 0, Math.PI * 2); ctx.clip();
    ctx.translate(cx, cy); ctx.rotate(roll); ctx.translate(0, pitch);
    ctx.fillStyle = "#06343a"; ctx.fillRect(-120, -120, 240, 120);      // sky
    ctx.fillStyle = "#2a1a0c"; ctx.fillRect(-120, 0, 240, 120);         // ground
    ctx.strokeStyle = "rgba(160,255,230,0.9)"; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-120, 0); ctx.lineTo(120, 0); ctx.stroke();
    ctx.font = "8px \"IBM Plex Mono\", monospace"; ctx.fillStyle = "rgba(160,255,230,0.8)";
    for (let p = -30; p <= 30; p += 10) {
      if (!p) { continue; }
      const y = -p * 1.6, w = p % 20 ? 12 : 22;
      ctx.beginPath(); ctx.moveTo(-w, y); ctx.lineTo(w, y); ctx.stroke();
      ctx.fillText(String(Math.abs(p)), w + 3, y + 3);
    }
    ctx.restore();
    ctx.strokeStyle = "#ffcc33"; ctx.lineWidth = 2;                      // aircraft symbol
    ctx.beginPath(); ctx.moveTo(cx - 30, cy); ctx.lineTo(cx - 10, cy); ctx.lineTo(cx - 5, cy + 5);
    ctx.moveTo(cx + 30, cy); ctx.lineTo(cx + 10, cy); ctx.lineTo(cx + 5, cy + 5); ctx.stroke();
    ctx.strokeStyle = "rgba(160,255,230,0.7)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, 58, 0, Math.PI * 2); ctx.stroke();
    ctx.font = "9px \"IBM Plex Mono\", monospace"; ctx.fillStyle = "rgba(160,255,230,0.85)";
    ctx.fillText("HDG " + String(271 + Math.round(Math.sin(t * 0.2) * 3)).padStart(3, "0"), W - 56, 11);
    ctx.fillStyle = "#ff5a3c"; ctx.fillText("ADRIFT", 6, H - 6);
  }

  // Nav display: compass rose, sweep, the planet and the warp rift ahead
  function drawNav(ctx, t, W, H) {
    const cx = W / 2, cy = H - 18, R = 110;
    ctx.strokeStyle = "rgba(90,255,170,0.35)"; ctx.lineWidth = 1;
    [0.33, 0.66, 1].forEach(function (k) { ctx.beginPath(); ctx.arc(cx, cy, R * k, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); });
    for (let a = -60; a <= 60; a += 10) {
      const r = a * Math.PI / 180;
      ctx.beginPath(); ctx.moveTo(cx + Math.sin(r) * (R - 5), cy - Math.cos(r) * (R - 5));
      ctx.lineTo(cx + Math.sin(r) * R, cy - Math.cos(r) * R); ctx.stroke();
    }
    const sw = (Math.sin(t * 0.8) * 60) * Math.PI / 180;                 // sweep
    ctx.strokeStyle = "rgba(90,255,170,0.55)";
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.sin(sw) * R, cy - Math.cos(sw) * R); ctx.stroke();
    ctx.strokeStyle = "rgba(255,0,200,0.7)"; ctx.setLineDash([4, 3]);   // plotted route
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 20, cy - 60); ctx.lineTo(cx + 8, cy - 104); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = "rgba(170,140,255,0.9)"; ctx.beginPath(); ctx.arc(cx - 50, cy - 70, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = (Math.floor(t * 2) % 2) ? "#ff3a3a" : "rgba(255,58,58,0.4)";
    ctx.beginPath(); ctx.arc(cx + 8, cy - 100, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffcc33"; ctx.beginPath(); ctx.moveTo(cx, cy - 8); ctx.lineTo(cx - 6, cy + 4); ctx.lineTo(cx + 6, cy + 4); ctx.closePath(); ctx.fill();
    ctx.font = "8px \"IBM Plex Mono\", monospace"; ctx.fillStyle = "rgba(170,140,255,0.9)"; ctx.fillText("PLANET", cx - 74, cy - 80);
    ctx.fillStyle = "#ff6a6a"; ctx.fillText("RIFT", cx + 16, cy - 100);
    ctx.fillStyle = "rgba(90,255,170,0.85)"; ctx.fillText("RNG 40", W - 44, 11);
  }

  /* ---------- BRIDGE WINDOW ----------
     A small pixel canvas (320x110) scaled up crisply. fps on PLANET and
     RIFT sets how fast each one turns.
       stars     drawn here, twinkling
       planet    an unknown world: violet seas, amber continents.
                 assets/bridge/planet_sheet.png, 96 frames of 80x80 in a
                 12 column grid, one full turn (rendered from a port of
                 Deep-Fold's PixelPlanets, MIT, see assets/CREDITS.txt)
       warp rift assets/bridge/warp_vortex.png, 61 frames of 64x64 in an
                 8 column grid (Free Pixel Effects Pack, public domain,
                 scaled down from 100px)
       frame     window struts and bolts, drawn last
     To move the planet or the rift, change PLANET / RIFT below. */
  function viewport() {
    const W = 320, H = 110;
    const canvas = el("canvas", "bp-view");
    canvas.width = W; canvas.height = H;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "Bridge window: an unknown violet and amber planet beside a red warp rift");
    const ctx = canvas.getContext && canvas.getContext("2d");
    if (!ctx) { return canvas; }
    ctx.imageSmoothingEnabled = false;
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const planetImg = sceneImage("assets/bridge/planet_sheet.png");
    const riftImg = sceneImage("assets/bridge/warp_vortex.png");
    const PLANET = { x: 26, y: 16, size: 80, frames: 96, cols: 12, fps: 3 };
    const RIFT = { x: 150, y: 23, size: 64, frames: 61, cols: 8, fps: 7 };
    const rnd = seeded(23);
    const stars = [];
    for (let i = 0; i < 90; i++) {
      stars.push({ x: Math.floor(rnd() * W), y: Math.floor(rnd() * H), b: 0.25 + rnd() * 0.75,
                   tw: rnd() * 6.28, big: rnd() > 0.93 });
    }

    function sprite(img, S, n) {
      if (!img.complete || !img.naturalWidth) { return; }
      const f = n % S.frames;
      ctx.drawImage(img, (f % S.cols) * S.size, Math.floor(f / S.cols) * S.size, S.size, S.size,
                    S.x, S.y, S.size, S.size);
    }

    function frame() {
      // window frame: two pillars, like a cockpit windshield and a top rail, with bolts
      ctx.fillStyle = "#0d1016";
      ctx.fillRect(0, 0, W, 4);
      [[126, 122], [232, 236]].forEach(function (m) {
        ctx.beginPath(); ctx.moveTo(m[0] - 3, 0); ctx.lineTo(m[0] + 3, 0); ctx.lineTo(m[1] + 3, H); ctx.lineTo(m[1] - 3, H); ctx.closePath(); ctx.fill();
      });
      ctx.fillStyle = "#2a303b";
      [[126, 122], [232, 236]].forEach(function (m) {
        for (let k = 1; k < 5; k++) { const t = k / 5; ctx.fillRect(Math.round(m[0] + (m[1] - m[0]) * t) - 1, Math.round(H * t), 2, 2); }
      });
      ctx.fillStyle = "rgba(255,255,255,0.05)";                      // faint glare on the glass
      ctx.beginPath(); ctx.moveTo(176, 0); ctx.lineTo(186, 0); ctx.lineTo(170, H); ctx.lineTo(164, H); ctx.closePath(); ctx.fill();
    }

    let n = 0, raf = 0;
    // Warp sequence (started by canvas._warp from script.js): over WARP_S
    // seconds the rift shifts colour (red, violet, blue, white) and swells
    // until it fills the window, then the glass flashes white and done()
    // hands over to the full screen jump.
    const WARP_S = 6;
    let warpAt = -1, warpDone = null;
    canvas._warp = function (done) {
      if (reduce) { done(); return; }
      warpAt = n; warpDone = done;
      document.dispatchEvent(new CustomEvent("alexisos-warp", { detail: { seconds: WARP_S } }));
    };
    function warpProgress() { return warpAt < 0 ? 0 : Math.min(1, (n - warpAt) / 60 / WARP_S); }
    function draw() {
      if (gone(canvas)) { cancelAnimationFrame(raf); return; }
      const t = n / 60;
      const wp = warpProgress();
      ctx.save();
      if (wp > 0.55) { ctx.translate((Math.random() - 0.5) * wp * 3, (Math.random() - 0.5) * wp * 3); }   // the ship shudders
      ctx.fillStyle = "#03040a"; ctx.fillRect(0, 0, W, H);
      if (wp <= 0) {
        stars.forEach(function (s) {
          const a = s.b * (0.6 + 0.4 * Math.sin(t * 2 + s.tw));
          ctx.fillStyle = "rgba(220,230,255," + a.toFixed(2) + ")";
          ctx.fillRect(s.x, s.y, s.big ? 2 : 1, s.big ? 2 : 1);
        });
      } else {
        // jumping: stars rush outward from the rift and stretch into lines
        const vx = RIFT.x + RIFT.size / 2, vy = RIFT.y + RIFT.size / 2, e = wp * wp;
        ctx.lineCap = "round";
        stars.forEach(function (s) {
          if (s.d == null) { s.d = Math.hypot(s.x - vx, s.y - vy) || 1; s.ux = (s.x - vx) / s.d; s.uy = (s.y - vy) / s.d; }
          s.d += 0.15 + e * 7 * (0.5 + s.b);
          if (s.d > 260) { s.d = 4 + Math.random() * 30; }
          const len = 1 + e * 46 * (0.4 + s.b), x = vx + s.ux * s.d, y = vy + s.uy * s.d;
          ctx.strokeStyle = "hsla(" + Math.round(220 - wp * 40) + ",100%," + Math.round(80 + wp * 15) + "%," + (0.4 + s.b * 0.6).toFixed(2) + ")";
          ctx.lineWidth = s.big ? 1.6 : 1;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - s.ux * len, y - s.uy * len); ctx.stroke();
        });
      }
      // red glow bleeding from the rift
      const rc = RIFT.size / 2;
      const g = ctx.createRadialGradient(RIFT.x + rc, RIFT.y + rc, 3, RIFT.x + rc, RIFT.y + rc, 46);
      g.addColorStop(0, "rgba(255,60,70," + (0.18 + 0.06 * Math.sin(t * 1.7)).toFixed(3) + ")");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; ctx.fillRect(RIFT.x + rc - 46, RIFT.y + rc - 46, 92, 92);
      sprite(planetImg, PLANET, Math.floor(t * PLANET.fps));
      if (wp <= 0) {
        sprite(riftImg, RIFT, Math.floor(t * RIFT.fps));
      } else {
        // the portal opens: colour shift and growth, faster and faster
        const e = wp * wp;
        const size = RIFT.size * (1 + e * 9);
        const cx = RIFT.x + RIFT.size / 2, cy = RIFT.y + RIFT.size / 2;
        const glowR = 46 + e * 260;
        const gg = ctx.createRadialGradient(cx, cy, 2, cx, cy, glowR);
        gg.addColorStop(0, "hsla(" + Math.round(350 - wp * 160) + ",100%," + Math.round(60 + wp * 30) + "%," + (0.35 + wp * 0.5).toFixed(2) + ")");
        gg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = gg; ctx.fillRect(0, 0, W, H);
        if (riftImg.complete && riftImg.naturalWidth) {
          const f = Math.floor(t * (RIFT.fps + wp * 20)) % RIFT.frames;
          ctx.filter = "hue-rotate(" + Math.round(wp * 220) + "deg) saturate(" + (1 + wp).toFixed(2) + ") brightness(" + (1 + wp * 1.5).toFixed(2) + ")";
          ctx.drawImage(riftImg, (f % RIFT.cols) * RIFT.size, Math.floor(f / RIFT.cols) * RIFT.size, RIFT.size, RIFT.size,
                        cx - size / 2, cy - size / 2, size, size);
          ctx.filter = "none";
        }
        // countdown on the glass
        const left = Math.ceil((1 - wp) * WARP_S);
        ctx.font = "8px \"IBM Plex Mono\", monospace";
        ctx.fillStyle = "rgba(200,240,255,0.9)";
        ctx.fillText(wp < 0.85 ? "WARP CORE CHARGING  " + left : "JUMP", 8, 12);
        if (wp > 0.85) {                                  // white out
          ctx.fillStyle = "rgba(255,255,255," + ((wp - 0.85) / 0.15).toFixed(2) + ")";
          ctx.fillRect(0, 0, W, H);
        }
        if (wp >= 1 && warpDone) { const d = warpDone; warpDone = null; setTimeout(d, 120); }
      }
      frame();
      ctx.restore();
      n++;
      if (!reduce) { raf = requestAnimationFrame(draw); }
    }
    draw();
    if (reduce) {
      [planetImg, riftImg].forEach(function (im) { if (!im.complete && im.addEventListener) { im.addEventListener("load", draw); } });
    }
    return canvas;
  }

  /* ---------- BRIDGE ----------
     Top: the bridge window, open to space: a planet turning slowly on
     the left, a warp rift churning on the right.
     Under it: the master caution lights, then the control deck:
     mostly knobs and switches, very few buttons. */
  function bridge(sys, all, opts) {
    const done = (opts && opts.done) || function () {};
    const rand = seeded(7);
    const panel = el("div", "bp");
    panel.setAttribute("aria-label", "Bridge main control console");

    // Windshield: a window open to space (see viewport() below)
    const shield = el("div", "bp-shield");
    shield.appendChild(viewport());
    panel.appendChild(shield);

    // Master caution: one light per ship system, in a row under the screen
    const cautionWrap = el("div", "bp-caution");
    cautionWrap.appendChild(el("div", "bp-bay-title static", "MASTER CAUTION"));
    const ann = el("div", "bp-anns row");
    all.forEach(function (s) { ann.appendChild(annunciator(s)); });
    cautionWrap.appendChild(ann);
    const gmsg = el("div", "bp-gmsg", "");
    cautionWrap.appendChild(gmsg);
    function gellerMsg(text, kind) {
      gmsg.className = "bp-gmsg " + (kind || "");
      gmsg.textContent = text;
    }

    /* Shown when the GELLER switch is flipped too early: a warning box on
       the console listing what has to be fixed first, with buttons that
       go straight to each area. The matching caution lights pulse. */
    const HOW = {
      vox:     "Divert power to Dish A and calibrate it to the carrier wave.",
      reactor: "Use the control terminal to cool Core B and vent its pressure."
    };
    /* Warning box on the console. items: [{ name, ok, how, go, lamp }]
       Each unfinished item gets a hint and a GO FIX button. */
    function showAlert(title, sub, items) {
      const old = panel.querySelector(".bp-alert");
      if (old) { old.remove(); }
      const box = el("div", "bp-alert");
      box.setAttribute("role", "alertdialog");
      box.appendChild(el("div", "bp-alert-h", title));
      box.appendChild(el("div", "bp-alert-sub", sub));
      items.forEach(function (it) {
        const row = el("div", "bp-alert-row " + (it.ok ? "ok" : "bad"));
        row.appendChild(el("span", "bp-alert-mark", it.ok ? "\u2713 " + (it.okText || "ONLINE") : "\u2717 " + (it.badText || "OFFLINE")));
        const info = el("span", "bp-alert-info");
        info.appendChild(el("span", "bp-alert-name", it.name));
        if (!it.ok && it.how) { info.appendChild(el("span", "bp-alert-how", it.how)); }
        row.appendChild(info);
        if (!it.ok && it.go && opts && opts.go) {
          const goBtn = el("button", "bp-alert-go", "GO FIX \u25B8");
          goBtn.type = "button";
          goBtn.addEventListener("click", function (e) { e.stopPropagation(); opts.go(it.go); });
          row.appendChild(goBtn);
        }
        box.appendChild(row);
        if (it.lamp && !it.ok) {
          const lamp = panel.querySelector('.bp-ann[data-sys="' + it.lamp + '"]');
          if (lamp) { lamp.classList.remove("need"); void lamp.offsetWidth; lamp.classList.add("need"); }
        }
      });
      const ok = el("button", "bp-alert-ok", "ACKNOWLEDGE");
      ok.type = "button";
      ok.addEventListener("click", function (e) { e.stopPropagation(); box.remove(); });
      box.appendChild(ok);
      panel.appendChild(box);
      if (box.scrollIntoView) { box.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
      ok.focus({ preventScroll: true });
    }

    function showInterlock() {
      const req = (window.Ship && Ship.requires.geller) || ["vox", "reactor"];
      showAlert("!! GELLER FIELD INTERLOCK !!", "The field can't be raised until these systems are back online:",
        req.map(function (r) {
          const sx = all.find(function (x) { return x.id === r; });
          return {
            name: (sx ? "[" + sx.num + "] " + sx.name : r.toUpperCase()) + (r === "vox" ? " (ANTENNAS)" : ""),
            ok: window.Ship ? Ship.isRepaired(r) : false,
            how: HOW[r] || "", go: r, lamp: r
          };
        }));
    }

    /* ENGINE RESTART lever (helm bay): kicks both engines back online,
       but only after both engine panels have had their nozzles safed. */
    function engineRestart(leverEl) {
      if (window.Ship && Ship.isRepaired("engines")) { gellerMsg("ENGINES ALREADY RUNNING.", "ok"); return; }
      const port = window.Ship && Ship.flag("engine_port_safed");
      const stbd = window.Ship && Ship.flag("engine_stbd_safed");
      if (!port || !stbd) {
        leverEl.classList.add("pulled");
        setTimeout(function () { leverEl.classList.remove("pulled"); }, 350);
        gellerMsg("RESTART REFUSED: ENGINE NOZZLES STILL LIVE.", "bad");
        const how = "Open its panel in the engine room and safe all three nozzles in order.";
        showAlert("!! ENGINE RESTART LOCKOUT !!", "Both engines must be shut down nozzle by nozzle before a restart:", [
          { name: "PORT ENGINE PANEL", ok: port, okText: "SAFED", badText: "LIVE", how: how, go: "engines", lamp: "engines" },
          { name: "STARBOARD ENGINE PANEL", ok: stbd, okText: "SAFED", badText: "LIVE", how: how, go: "engines", lamp: "engines" }
        ]);
        return;
      }
      leverEl.classList.add("pulled", "locked");
      if (window.Ship) { Ship.repair("engines"); }
      gellerMsg("IGNITION... PORT LIT... STARBOARD LIT. BOTH ENGINES ONLINE.", "ok");
      panel.classList.add("bp-won");
      setTimeout(done, 2600);
    }
    // ---------- Cockpit layout ----------
    //   overhead panel      rows of small status LEDs and breaker switches
    //   windshield          the space view (viewport) with two frame pillars
    //   glareshield         red dot matrix readout + MASTER CAUTION lights
    //   instrument panel    analog gauges either side of two live screens
    //   pedestal            systems switches (GELLER lives here), throttle
    //                       quadrant with the ENGINE RESTART lever, helm
    panel.classList.add("cockpit");
    panel.insertBefore(overhead(rand), shield);

    const glare = el("div", "ck-glare");
    const dots = el("div", "ck-dotmatrix");
    const ready = !!(window.Ship && Ship.progress().complete);
    dots.appendChild(el("span", "ck-dotmatrix-text", ready
      ? "VIGIL OF ASH    ALL SYSTEMS NOMINAL    WARP DRIVE READY    ENGAGE WHEN READY    "
      : "VIGIL OF ASH    HULL " + (window.Ship ? Ship.hull() : 31) + "%    REACTOR STANDBY    VOX CH.9 SIGNAL UNKNOWN    AWAITING ENGINSEER    "));
    glare.appendChild(dots);
    glare.appendChild(cautionWrap);
    panel.appendChild(glare);

    // Instrument panel
    const inst = el("div", "ck-inst");
    const gl = el("div", "ck-gauges");
    [["THRUST", 0.02, "%"], ["PWR BUS", 0.18, "KV"], ["O2 PRESS", 0.41, "KPA"], ["HULL", 0.31, "%"]].forEach(function (g) {
      gl.appendChild(dial(g[0], g[1], g[2]));
    });
    inst.appendChild(gl);
    inst.appendChild(mfd("ADI", drawAttitude));
    const gc = el("div", "ck-gauges center");
    [["REACTOR", 0.04, "%"], ["CORE B", 0.91, "C"], ["COOLANT", 0.22, "BAR"]].forEach(function (g) {
      gc.appendChild(dial(g[0], g[1], g[2], g[1] > 0.8));
    });
    inst.appendChild(gc);
    inst.appendChild(mfd("NAV", drawNav));
    const gr = el("div", "ck-gauges");
    [["FIELD", 0, "%"], ["VOX", 0.23, "DB"], ["FUEL", 0.22, "%"], ["GRAV", 0.97, "G"]].forEach(function (g) {
      gr.appendChild(dial(g[0], g[1], g[2], g[0] === "FIELD"));
    });
    inst.appendChild(gr);
    panel.appendChild(inst);

    // Pedestal
    const ped = el("div", "ck-ped");
    const sysBox = el("div", "ck-sec");
    sysBox.appendChild(el("div", "ck-sec-t", "SYSTEMS BUS"));
    const tg1 = el("div", "bp-row");
    ["MAIN", "AUX", "BUS A", "BUS B", "VENT", "AIRLK"].forEach(function (t, i) { tg1.appendChild(toggle(t, i === 1 || i === 3)); });
    sysBox.appendChild(tg1);
    const tg2 = el("div", "bp-row");
    ["SHLD 1", "SHLD 2", "GELLER", "LIGHTS", "GRAV", "DOORS"].forEach(function (t, i) {
      let sw = toggle(t, i === 3 || i === 4);
      if (t === "GELLER") {                       // the Geller field is run from here
        const gf = all.find(function (x) { return x.id === "geller"; });
        const online = gf && gf.status === "ok";
        if (!online) { sw.classList.add("fault"); } else { sw.classList.add("up"); }
        sw.title = "Geller field: " + (gf ? gf.note : "");
        sw.dataset.ctl = "geller";
        // Replace the plain flip with the interlock check
        const fresh = sw.cloneNode(true);
        fresh.addEventListener("click", function (e) {
          e.stopPropagation();
          if (online) { gellerMsg("GELLER FIELD ALREADY STABLE.", "ok"); return; }
          const missing = window.Ship ? Ship.missingFor("geller") : ["vox", "reactor"];
          if (missing.length) {
            // flick up, then snap back down: the interlock refuses
            fresh.classList.add("up");
            setTimeout(function () { fresh.classList.remove("up"); }, 350);
            const names = missing.map(function (r) {
              const x = all.find(function (s) { return s.id === r; });
              return x ? x.name : r.toUpperCase();
            });
            gellerMsg("INTERLOCK: " + names.join(" AND ") + " MUST BE ONLINE FIRST.", "bad");
            showInterlock();
            return;
          }
          fresh.classList.add("up");
          fresh.classList.remove("fault");
          if (window.Ship) { Ship.repair("geller"); }
          gellerMsg("GELLER FIELD RISING... FIELD STABLE. THE WARP CAN'T TOUCH US NOW.", "ok");
          panel.classList.add("bp-won");
          setTimeout(done, 2600);
        });
        sw = fresh;
      }
      tg2.appendChild(sw);
    });
    sysBox.appendChild(tg2);
    const kC = el("div", "bp-row");
    kC.appendChild(knobT("REACTOR", -120, false, true));
    kC.appendChild(knobT("COOLANT", 40));
    kC.appendChild(knobT("FIELD", -60, false, true));
    sysBox.appendChild(kC);
    ped.appendChild(sysBox);

    // Throttle quadrant
    const quad = el("div", "ck-sec ck-quad");
    quad.appendChild(el("div", "ck-sec-t", "THROTTLE"));
    const levers = el("div", "ck-levers");
    // Thrust levers: a steel arm rising out of a slotted track, topped by
    // a black T handle with the engine number. Detent marks beside the
    // track. Click to push forward / pull back. Trim wheels either side.
    function trimWheel() {
      const w = el("span", "ck-trim");
      w.setAttribute("aria-hidden", "true");
      w.appendChild(el("span", "ck-trim-mark"));
      return w;
    }
    levers.appendChild(trimWheel());
    const marks = el("span", "ck-detents");
    ["TO/GA", "CL", "", "IDLE"].forEach(function (m) { marks.appendChild(el("span", "ck-detent", m)); });
    levers.appendChild(marks);
    ["1", "2"].forEach(function (n) {
      const lv = el("button", "ck-thr");
      lv.type = "button";
      lv.dataset.ctl = "throttle-" + n;
      lv.setAttribute("aria-label", "Thrust lever " + n);
      lv.appendChild(el("span", "ck-thr-slot"));
      const arm = el("span", "ck-thr-arm");
      const handle = el("span", "ck-thr-handle");
      handle.appendChild(el("span", "ck-thr-num", n));
      arm.appendChild(handle);
      lv.appendChild(arm);
      lv.appendChild(el("span", "bp-tag", "THR " + n));
      lv.addEventListener("click", function (e) { e.stopPropagation(); lv.classList.toggle("fwd"); });
      levers.appendChild(lv);
    });
    const engOn = window.Ship && Ship.isRepaired("engines");
    const rl = el("button", "bp-biglever" + (engOn ? " pulled locked" : ""));
    rl.type = "button";
    rl.dataset.ctl = "engine-restart";
    rl.setAttribute("aria-label", "Engine restart lever");
    rl.appendChild(el("span", "bp-biglever-slot"));
    rl.appendChild(el("span", "bp-biglever-handle"));
    rl.appendChild(el("span", "bp-tag", engOn ? "ENGINES ON" : "ENGINE RESTART"));
    rl.addEventListener("click", function (e) { e.stopPropagation(); engineRestart(rl); });
    levers.appendChild(rl);
    levers.appendChild(trimWheel());
    quad.appendChild(levers);
    const reads = el("div", "ck-reads");
    [["BRG", "271.4"], ["RNG", "0.00"], ["VEL", "0.000"], ["T+", "1207D"]].forEach(function (r) {
      const dd = el("div", "bp-read");
      dd.appendChild(el("span", "bp-read-l", r[0]));
      dd.appendChild(el("span", "bp-read-v", r[1]));
      reads.appendChild(dd);
    });
    quad.appendChild(reads);
    ped.appendChild(quad);

    // Helm and vox
    const helmBox = el("div", "ck-sec");
    helmBox.appendChild(el("div", "ck-sec-t", "HELM / VOX"));
    const kR = el("div", "bp-row");
    kR.appendChild(knobT("GAIN", -40));
    kR.appendChild(knobT("FREQ", 110));
    kR.appendChild(knobT("SQUELCH", 0));
    helmBox.appendChild(kR);
    const ind = el("div", "bp-indicators");
    [["VOX CH.9", "on"], ["XPDR", ""], ["BEACON", "on"], ["HELM LOCK", ""]].forEach(function (x) {
      const i = el("div", "bp-ind " + x[1]);
      i.appendChild(el("span", "bp-dot"));
      i.appendChild(el("span", null, x[0]));
      ind.appendChild(i);
    });
    helmBox.appendChild(ind);
    const tgR = el("div", "bp-row");
    ["RCS", "GEAR", "NAV LT", "STROBE"].forEach(function (t, i) { tgR.appendChild(toggle(t, i === 2)); });
    helmBox.appendChild(tgR);
    ped.appendChild(helmBox);

    /* ---------- First person cockpit perspective ----------
       Everything is rearranged into a 3D scene, as if sitting in the
       pilot's seat: the overhead panel tilts down above you, side windows
       wrap around, the instrument panel faces you with the helm and
       systems consoles angled in at either side, and the centre pedestal
       (throttle quadrant and damage control) runs toward you between two
       control yokes. Controls stay clickable. The angles live in
       style.css under "COCKPIT PERSPECTIVE". */
    const scene = el("div", "ck-scene");
    const over = panel.querySelector(".ck-over");
    const winrow = el("div", "ck-winrow");
    winrow.appendChild(sideWindow("l", rand));
    winrow.appendChild(shield);
    winrow.appendChild(sideWindow("r", rand));
    const dash = el("div", "ck-dash");
    helmBox.classList.add("ck-side", "l");
    sysBox.classList.add("ck-side", "r");
    dash.appendChild(helmBox);
    dash.appendChild(inst);
    dash.appendChild(sysBox);
    const pedestal = el("div", "ck-pedestal");
    pedestal.appendChild(quad);
    scene.appendChild(over);
    scene.appendChild(winrow);
    scene.appendChild(glare);
    scene.appendChild(dash);
    scene.appendChild(pedestal);
    // Thrust levers in the foreground, close to the seat, drawn like a
    // real airliner throttle: a curved gunmetal arm out of a rubber boot,
    // topped by a black block cap (see throttleLever()).
    ["l", "r"].forEach(function (side) {
      const y = el("div", "ck-yoke " + side);
      y.setAttribute("aria-hidden", "true");
      y.appendChild(throttleLever(side === "r"));
      scene.appendChild(y);
    });
    panel.appendChild(scene);

    // Damage control: purge infested compartments, put out the fires.
    // Each opens its own window (Repairs.purge / Repairs.suppress in repair.js).
    const flagOn = function (n) { return !!(window.Ship && Ship.flag(n)); };
    const live = (window.Repairs && Repairs.PURGE_ROOMS || []).filter(function (r) { return !flagOn("purge_" + r.key); });
    const bios = live.reduce(function (n, r) { return n + r.bios; }, 0);
    const fires = flagOn("fire_suppressed") ? 0 : (window.Repairs && Repairs.FIRE_ROOMS || []).length;
    const dc = el("div", "bp-dc");
    dc.appendChild(el("div", "bp-bay-title static", "DAMAGE CONTROL"));
    [["purge", "COMPARTMENT PURGE", bios ? bios + " BIOSIGNS IN " + live.length + (live.length === 1 ? " ROOM" : " ROOMS") : "NO BIOSIGNS", bios ? "warn" : "ok"],
     ["suppress", "FIRE SUPPRESSION", fires ? "FIRE IN " + fires + (fires === 1 ? " ROOM" : " ROOMS") : "ALL FIRES OUT", fires ? "crit" : "ok"]].forEach(function (c) {
      const b = el("button", "bp-dc-btn " + c[0] + " " + c[3]);
      b.type = "button";
      b.appendChild(el("span", "bp-dc-cap"));
      b.appendChild(el("span", "bp-dc-name", c[1]));
      b.appendChild(el("span", "bp-dc-state", c[2]));
      b.addEventListener("click", function (e) { e.stopPropagation(); if (opts && opts.open) { opts.open(c[0]); } });
      dc.appendChild(b);
    });
    pedestal.appendChild(dc);
    // Every system nominal: the warp drive can be engaged from here
    if (window.Ship && Ship.progress().complete) {
      const warpBtn = el("button", "ck-warp", "ENGAGE WARP DRIVE");
      warpBtn.type = "button";
      warpBtn.dataset.ctl = "engage-warp";
      warpBtn.addEventListener("click", function (e) {
        e.stopPropagation();
        warpBtn.disabled = true;
        gellerMsg("WARP DRIVE ENGAGED. OPENING THE RIFT...", "ok");
        if (opts && opts.warp) { opts.warp(); }
      });
      pedestal.insertBefore(warpBtn, pedestal.firstChild);
    }

    return panel;
  }

  /* Pre-rendered room images (made from the Kraken Code PSX Sci-Fi
     packs, 256x144), loaded once and reused. */
  const SCENE_IMG = {};
  const SCENE_V = "5";                 // bump when the rendered images change
  function sceneImage(src) {
    if (!SCENE_IMG[src] && typeof Image === "function") {
      const img = new Image();
      // If the picture fails (say, mid deploy), forget it and retry a few
      // seconds later instead of showing an empty room for the whole visit.
      let tries = 0;
      img.onerror = function () {
        if (++tries > 5) { return; }
        setTimeout(function () { img.src = src + "?v=" + SCENE_V + "&r=" + Date.now(); }, 3000);
      };
      img.src = src + "?v=" + SCENE_V;
      SCENE_IMG[src] = img;
    }
    return SCENE_IMG[src] || { complete: false };
  }
  function reactorImage(fixed) {
    return sceneImage("assets/reactor/reactor_" + (fixed ? "online" : "damaged") + ".png");
  }

  /* ---------- SECURITY CAMERAS ----------
     One feed above each deck plan that can switch between cameras.
     Each camera: { room, cam, src, fx }
       room  the compartment name on the deck plan (clicking it there
             switches to this camera)
       cam   the camera number shown in the corner
       src   the rendered room image (256x144); leave it out for a dead
             feed, which shows static and NO SIGNAL
       fx    optional fx(ctx, t) for live effects on top of the image
     Switching plays a short burst of static. */
  function glowAt(ctx, x, y, r, rgba) {
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, rgba); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.globalCompositeOperation = "source-over";
  }
  // a light that pulses (sin), blinks (on/off) or sweeps like a beacon (cos)
  function pulse(x, y, r, rgb, speed, kind) {
    return function (ctx, t) {
      let a;
      if (kind === "blink") { a = Math.sin(t * speed) > 0 ? 0.5 : 0.05; }
      else if (kind === "beacon") { a = Math.max(0, Math.cos(t * speed)) * 0.6; }
      else { a = 0.2 + 0.2 * Math.max(0, Math.sin(t * speed)); }
      glowAt(ctx, x, y, r, "rgba(" + rgb + "," + a.toFixed(3) + ")");
    };
  }

  /* ---------- WARP INCURSIONS on the damaged room cameras ----------
     Damaged compartments show fire. Contaminated or breached ones
     (Quarantine, Bunks B) also get the warp incursion: portal, ritual
     circle and creatures. Leave
     portal / ritual / spawns out of a room's settings for fire only.
     Drawn over the rendered room:
       fire     flames on the floor (assets/fx/fire.png, 64 frames of
                25x51, Free Pixel Effects Pack, public domain)
       portal   a burning warp portal on a wall (assets/aft_cargo/q_portal.png,
                24 frames of 56x56)
       ritual   a blood circle on the floor, pre-warped to that camera
       spawns   warp creatures that crawl out of the portal and prowl
                (assets/aft_cargo/gorgon_1..3.png: rows idle, walk,
                attack, dead; see KINDS for frame sizes)
     Creatures and flames live in room coordinates (metres on the floor)
     and are projected with the camera the room was rendered with, so
     they shrink with distance and sort front to back.
     Each room's settings are in INCURSIONS below. */
  const CAM_STD = { eye: [2.3, 2.5, 0.7], target: [-1.1, 0.8, -3.8], fov: 66 };
  const CAM_HOLD = { eye: [4.4, 2.7, 1.8], target: [-1.2, 0.6, -6], fov: 66 };
  const INCURSIONS = {
    // contaminated or breached: fire plus the warp incursion
    quarantine: { key: "quarantine", cam: CAM_STD, ritual: "aft_cargo/q_ritual.png", glow: [126, 100],
      portal: { x: 152, y: 57.5, w: 29, h: 31 }, door: { x: -0.3, z: -4.6 }, circle: { x: -0.25, z: -2.55, r: 0.75 },
      bounds: { x0: -1.5, x1: 1.3, z0: -4.3, z1: -1.4 }, spawns: ["g1", "g2", "g3"],
      fire: [[-1.3, -1.6, 0.7], [1.0, -3.6, 0.6], [1.2, -1.8, 0.5], [-1.6, -3.0, 0.6], [0.6, -4.5, 0.5]] },
    bunksB: { key: "bunksB", cam: CAM_STD, ritual: "deck4/bb_ritual.png", glow: [129, 104],          // hull breach
      portal: { x: 185, y: 62, w: 34, h: 30 }, door: { x: 1.35, z: -4.6 }, circle: { x: 0, z: -2.4, r: 0.65 },
      bounds: { x0: -1.0, x1: 1.6, z0: -4.2, z1: -1.0 }, spawns: ["g2", "g3", "g1"],
      fire: [[-1.0, -4.3, 0.8], [1.2, -1.4, 0.6], [-1.3, -1.2, 0.5], [1.1, -3.6, 0.7], [-1.5, -3.0, 0.6], [0.3, -0.4, 0.5]] },
    // damaged: fire only
    airlock4: { cam: CAM_STD, fire: [[-1.5, -4.3, 0.7], [1.4, -3.0, 0.6], [-0.9, -1.0, 0.6], [1.6, -4.4, 0.8], [0.4, -3.6, 0.5], [-1.6, -2.3, 0.6]] },
    hold2: { cam: CAM_HOLD, fire: [[0.9, -3.3, 0.9], [-0.3, -6.4, 1.0], [3.7, -7.6, 0.7], [2.6, -5.0, 0.8], [1.8, -8.6, 0.7], [-0.8, -8.4, 0.9], [3.9, -4.6, 0.6]] }
  };

  function makeProjector(cam) {
    const e = cam.eye, t = cam.target, W = 256, H = 144;
    let f = [t[0] - e[0], t[1] - e[1], t[2] - e[2]];
    const fl = Math.hypot(f[0], f[1], f[2]); f = [f[0] / fl, f[1] / fl, f[2] / fl];
    let r = [-f[2], 0, f[0]];                                  // f x up
    const rl = Math.hypot(r[0], r[1], r[2]); r = [r[0] / rl, r[1] / rl, r[2] / rl];
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const foc = (H / 2) / Math.tan(cam.fov * Math.PI / 360);
    return function (x, y, z) {
      const d = [x - e[0], y - e[1], z - e[2]];
      const depth = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
      return { x: W / 2 + foc * (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / depth,
               y: H / 2 - foc * (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / depth, depth: depth };
    };
  }

  function incursionFx(cfg) {
    const A = "assets/";
    const proj = makeProjector(cfg.cam);
    const portalImg = sceneImage(A + "aft_cargo/q_portal.png");
    const ritualImg = cfg.ritual ? sceneImage(A + cfg.ritual) : null;
    const fireImg = sceneImage(A + "fx/fire.png");
    // Gorgons (Craftpix free gorgon sprites, see assets/CREDITS.txt).
    // Each sheet: rows idle (7), walk (13), attack (7), dead (3).
    // fw/fh frame size, feet = row of the feet, cx = body centre column.
    const KINDS = {
      g1: { img: sceneImage(A + "aft_cargo/gorgon_1.png"), fw: 128, fh: 90, feet: 89, cx: 51 },
      g2: { img: sceneImage(A + "aft_cargo/gorgon_2.png"), fw: 116, fh: 90, feet: 89, cx: 63 },
      g3: { img: sceneImage(A + "aft_cargo/gorgon_3.png"), fw: 128, fh: 90, feet: 89, cx: 55 }
    };
    const P = cfg.portal, PF = { frames: 24, size: 56, fps: 10 };
    const FIRE = { w: 25, h: 51, cols: 16, frames: 64, fps: 24, base: 49, cx: 12.5 };
    const ROWS = { idle: [0, 7], walk: [1, 13], attack: [2, 7], death: [3, 3] };
    const HEIGHT = 1.25, BODY = 76;                           // gorgon height in metres; body height in sheet pixels
    const mons = (cfg.spawns || []).map(function (kind, i) {
      return { kind: kind, x: cfg.door.x, z: cfg.door.z, tx: cfg.door.x, tz: cfg.door.z,
               state: "wait", until: 0.5 + i * 4.5, face: 1, seed: i * 17.3 + cfg.door.x };
    });
    let last = 0, smoke = [];
    // bridge damage control state, re-read twice a second
    let st = { sealed: false, purged: false, out: false }, stAt = -1;
    function readState(t) {
      if (t - stAt < 0.5 && stAt >= 0) { return; }
      stAt = t;
      const f = function (n) { return !!(window.Ship && Ship.flag(n)); };
      st = { sealed: !!cfg.key && f("sealed_" + cfg.key), purged: !!cfg.key && f("purge_" + cfg.key), out: f("fire_suppressed") };
    }

    function pick(m, t) {
      // now and then go and stand at its own spot on the circle's edge
      const k = Math.sin(t * 3.1 + m.seed) * 0.5 + 0.5, B = cfg.bounds, c = cfg.circle;
      if (k > 0.7) { m.tx = c.x + Math.cos(m.seed) * c.r; m.tz = c.z + Math.sin(m.seed) * c.r * 0.8; return; }
      m.tx = B.x0 + (B.x1 - B.x0) * (Math.sin(t * 1.7 + m.seed) * 0.5 + 0.5);
      m.tz = B.z0 + (B.z1 - B.z0) * (Math.sin(t * 2.3 + m.seed * 1.9) * 0.5 + 0.5);
    }

    function step(m, t, dt) {
      if (st.purged && m.state !== "dying" && m.state !== "dead") {
        // killed by the purge: drop where it stands (or, if it never came
        // through, somewhere on the floor) and play the death animation
        if (m.state === "wait") {
          const B = cfg.bounds;
          m.x = B.x0 + (B.x1 - B.x0) * (Math.sin(m.seed * 3.7) * 0.5 + 0.5);
          m.z = B.z0 + (B.z1 - B.z0) * (Math.sin(m.seed * 5.1) * 0.5 + 0.5);
        }
        m.state = "dying"; m.until = t;
      }
      if (m.state === "dying") { if (t - m.until > 0.7) { m.state = "dead"; } return; }
      if (m.state === "dead") { return; }
      if (m.state === "wait") { if (t >= m.until) { m.state = "emerge"; m.until = t + 1.2; } return; }
      if (m.state === "emerge") { if (t >= m.until) { m.state = "idle"; m.until = t + 0.6; } return; }
      if (m.state === "idle" || m.state === "attack") { if (t >= m.until) { pick(m, t); m.state = "walk"; } return; }
      const dx = m.tx - m.x, dz = m.tz - m.z, dist = Math.hypot(dx, dz), sp = 0.55 * dt;
      if (dist <= sp) {
        m.x = m.tx; m.z = m.tz;
        const roll = Math.sin(t * 5.7 + m.seed);
        m.state = roll > 0.4 ? "attack" : "idle";
        m.until = t + (m.state === "attack" ? 0.9 : 1 + (roll + 1) * 1.2);
        return;
      }
      m.x += dx / dist * sp; m.z += dz / dist * sp;
      const a = proj(m.x, 0, m.z), b = proj(m.tx, 0, m.tz);
      if (Math.abs(b.x - a.x) > 0.5) { m.face = b.x > a.x ? 1 : -1; }
    }

    function drawMon(ctx, m, t) {
      const K = KINDS[m.kind], img = K.img;
      if (!img.complete || !img.naturalWidth || m.state === "wait") { return; }
      const foot = proj(m.x, 0, m.z), head = proj(m.x, HEIGHT, m.z);
      const scale = Math.max(0.08, (foot.y - head.y) / BODY);
      let row = ROWS[m.state === "walk" ? "walk" : m.state === "attack" ? "attack" : "idle"];
      let n = Math.floor(t * (m.state === "walk" ? 10 : 7) + m.seed) % row[1];
      if (m.state === "dying") { row = ROWS.death; n = Math.min(row[1] - 1, Math.floor((t - m.until) * 6)); }
      if (m.state === "dead") { row = ROWS.death; n = row[1] - 1; }
      ctx.save();
      if (m.state === "emerge") { ctx.globalAlpha = Math.max(0, 1 - (m.until - t) / 1.2); }
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.beginPath(); ctx.ellipse(foot.x, foot.y, 22 * scale, 6 * scale, 0, 0, Math.PI * 2); ctx.fill();
      ctx.translate(Math.round(foot.x), Math.round(foot.y));
      ctx.scale(m.face, 1);
      ctx.drawImage(img, n * K.fw, row[0] * K.fh, K.fw, K.fh, -K.cx * scale, -K.feet * scale, K.fw * scale, K.fh * scale);
      ctx.restore();
    }

    // after fire suppression: grey smoke rising from where each fire was
    function drawSmoke(ctx, f, t) {
      const foot = proj(f[0], 0, f[1]), top = proj(f[0], f[2], f[1]);
      const scale = Math.max(0.4, (foot.y - top.y) / 22);
      if (Math.random() < 0.25) {
        smoke.push({ x: foot.x + (Math.random() - 0.5) * 6 * scale, y: foot.y - 2 * scale, r: 1.5 * scale,
                     vx: (Math.random() - 0.3) * 0.15, vy: -(0.25 + Math.random() * 0.25) * scale, life: 0, max: 90 + Math.random() * 60 });
      }
      if (Math.sin(t * 2 + f[0] * 7) > 0.85) { glowAt(ctx, foot.x, foot.y - 1, 5 * scale, "rgba(255,90,30,0.35)"); }   // dying ember
    }
    function drawPuffs(ctx) {
      smoke.forEach(function (p) {
        p.life++; p.x += p.vx + Math.sin(p.life * 0.06) * 0.1; p.y += p.vy; p.r += 0.04;
        const a = Math.max(0, 1 - p.life / p.max), s = Math.round(p.r);
        ctx.fillStyle = "rgba(150,150,155," + (0.35 * a).toFixed(3) + ")";
        ctx.fillRect(Math.round(p.x - s), Math.round(p.y - s / 2), s * 2, s);
        ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s), s, s * 2);
      });
      smoke = smoke.filter(function (p) { return p.life < p.max && p.y > -10; });
    }

    function drawFire(ctx, f, t) {
      if (st.out) { drawSmoke(ctx, f, t); return; }
      const foot = proj(f[0], 0, f[1]), top = proj(f[0], f[2], f[1]);
      const scale = Math.max(0.4, (foot.y - top.y) / 22);     // flame height in metres sets its size
      glowAt(ctx, foot.x, foot.y - 6 * scale, 22 * scale, "rgba(255,120,30," + (0.35 + 0.1 * Math.sin(t * 9 + f[0])).toFixed(3) + ")");
      if (!fireImg.complete || !fireImg.naturalWidth) { return; }
      const n = (Math.floor(t * FIRE.fps) + Math.round(f[0] * 13)) % FIRE.frames;
      ctx.drawImage(fireImg, (n % FIRE.cols) * FIRE.w, Math.floor(n / FIRE.cols) * FIRE.h, FIRE.w, FIRE.h,
                    foot.x - FIRE.cx * scale, foot.y - FIRE.base * scale, FIRE.w * scale, FIRE.h * scale);
    }

    return function (ctx, t) {
      const dt = Math.min(0.1, Math.max(0, t - last)); last = t;
      readState(t);
      // the portal and its light (gone once the room is purged)
      if (P && !st.purged) { glowAt(ctx, P.x, P.y + 4, P.h * 1.4, "rgba(255,110,30," + (0.22 + 0.06 * Math.sin(t * 3)).toFixed(3) + ")"); }
      if (P && !st.purged && portalImg.complete && portalImg.naturalWidth) {
        const n = Math.floor(t * PF.fps) % PF.frames;
        ctx.drawImage(portalImg, n * PF.size, 0, PF.size, PF.size, P.x - P.w / 2, P.y - P.h / 2, P.w, P.h);
      }
      // blood circle on the floor, pulsing
      if (ritualImg && ritualImg.complete && ritualImg.naturalWidth) {
        ctx.save(); ctx.globalAlpha = st.purged ? 0.3 : 0.7 + 0.3 * Math.sin(t * 2.2); ctx.drawImage(ritualImg, 0, 0, 256, 144); ctx.restore();
        if (!st.purged) { glowAt(ctx, cfg.glow[0], cfg.glow[1], 34, "rgba(255,30,20," + (0.12 + 0.08 * Math.sin(t * 2.2)).toFixed(3) + ")"); }
      }
      mons.forEach(function (m) { step(m, t, dt); });
      // flames and creatures, far to near
      const items = cfg.fire.map(function (f) { return { z: f[1], draw: function () { drawFire(ctx, f, t); } }; })
        .concat(mons.map(function (m) { return { z: m.z, draw: function () { drawMon(ctx, m, t); } }; }));
      items.sort(function (a, b) { return a.z - b.z; }).forEach(function (it) { it.draw(); });
      drawPuffs(ctx);
      // status tag from the bridge
      if (st.sealed || st.purged) {
        ctx.font = "7px \"IBM Plex Mono\", monospace";
        ctx.fillStyle = "rgba(0,0,0,0.6)"; ctx.fillRect(4, 126, 98, 10);
        ctx.fillStyle = st.purged ? "#7dff9a" : "#ffb43a";
        ctx.fillText(st.purged ? "PURGED. 0 BIOSIGNS" : "SEALED. BIOSIGNS ACTIVE", 6, 133);
      }
    };
  }

  // run several fx on one camera
  function both() {
    const list = Array.prototype.slice.call(arguments);
    return function (ctx, t) { list.forEach(function (fx) { fx(ctx, t); }); };
  }

  function camFeeds(cams) {
    const W = 256, H = 144;
    const box = el("div", "cam-box");
    const canvas = el("canvas", "rx-canvas cam");
    canvas.width = W; canvas.height = H;
    canvas.setAttribute("role", "img");
    box.appendChild(canvas);

    // controls: prev / next and one button per camera
    const bar = el("div", "cam-bar");
    const prev = el("button", "cam-btn cam-step", "< PREV");
    const next = el("button", "cam-btn cam-step", "NEXT >");
    prev.type = next.type = "button";
    const list = el("div", "cam-list");
    const btns = cams.map(function (c, i) {
      const b = el("button", "cam-btn" + (c.src ? "" : " dead"), "CAM " + c.cam);
      b.type = "button";
      b.title = c.room;
      b.addEventListener("click", function (e) { e.stopPropagation(); show(i, true); });
      list.appendChild(b);
      return b;
    });
    prev.addEventListener("click", function (e) { e.stopPropagation(); show((cur + cams.length - 1) % cams.length, true); });
    next.addEventListener("click", function (e) { e.stopPropagation(); show((cur + 1) % cams.length, true); });
    bar.appendChild(prev); bar.appendChild(list); bar.appendChild(next);
    box.appendChild(bar);

    const ctx = canvas.getContext && canvas.getContext("2d");
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let cur = 0, burst = 0, frame = 0, raf = 0, img = null;
    const api = { el: box, onChange: null, show: function (room) {
      const i = cams.findIndex(function (c) { return c.room === room; });
      if (i >= 0 && i !== cur) { show(i, false); }
    } };

    function show(i, fromUser) {
      cur = i;
      const c = cams[i];
      img = c.src ? sceneImage(c.src) : null;
      if (img && reduce && !img.complete && img.addEventListener) { img.addEventListener("load", draw); }
      burst = reduce ? 0 : 10;
      btns.forEach(function (b, k) { b.classList.toggle("on", k === i); });
      canvas.setAttribute("aria-label", "Security camera " + c.cam + ": " + c.room + (c.src ? "" : ", no signal"));
      if (fromUser && api.onChange) { api.onChange(c.room); }
      if (reduce) { draw(); }
    }

    function noise(amount) {
      for (let i = 0; i < amount; i++) {
        const v = Math.floor(Math.random() * 200);
        ctx.fillStyle = "rgb(" + v + "," + v + "," + v + ")";
        ctx.fillRect(Math.floor(Math.random() * W), Math.floor(Math.random() * H), 2, 1);
      }
    }

    function draw() {
      if (!ctx) { return; }
      if (gone(canvas)) { cancelAnimationFrame(raf); return; }
      const t = frame / 60;
      const c = cams[cur];
      ctx.fillStyle = "#050507"; ctx.fillRect(0, 0, W, H);
      ctx.font = "7px \"IBM Plex Mono\", monospace";
      if (!c.src) {
        // dead feed: static with a NO SIGNAL card
        noise(1600);
        ctx.fillStyle = "rgba(0,0,0,0.75)"; ctx.fillRect(W / 2 - 46, H / 2 - 14, 92, 26);
        ctx.fillStyle = "#e8eee8"; ctx.font = "10px \"IBM Plex Mono\", monospace";
        ctx.fillText("NO SIGNAL", W / 2 - 27, H / 2 + 1);
        ctx.font = "7px \"IBM Plex Mono\", monospace";
        ctx.fillStyle = "#ffb43a"; ctx.fillText(c.note || "COMPARTMENT SEALED", W / 2 - 38, H / 2 + 9);
      } else {
        if (img && img.complete && img.naturalWidth) { ctx.drawImage(img, 0, 0, W, H); }
        if (c.fx) { c.fx(ctx, t); }
        const band = (t * 30) % (H + 20) - 10;
        ctx.fillStyle = "rgba(255,255,255,0.05)"; ctx.fillRect(0, band, W, 6);
      }
      if (burst > 0) { noise(900); burst--; }
      // overlay text
      ctx.font = "7px \"IBM Plex Mono\", monospace";
      ctx.fillStyle = "rgba(230,240,230,0.85)";
      ctx.fillText("CAM " + c.cam + " " + c.room, 6, 11);
      const secs = Math.floor(t) % 60;
      ctx.fillText("T+1207D 03:4" + Math.floor(t / 60) % 10 + ":" + String(secs).padStart(2, "0"), W - 82, H - 6);
      if (c.src && Math.floor(t * 1.5) % 2 === 0) { ctx.fillStyle = "#ff2a2a"; ctx.fillRect(W - 30, 6, 4, 4); }
      ctx.fillStyle = "rgba(230,240,230,0.85)"; ctx.fillText(c.src ? "REC" : "OFF", W - 24, 11);
      frame++;
      if (!reduce) { raf = requestAnimationFrame(draw); }
    }
    show(0, false);
    if (!reduce) { draw(); }
    return api;
  }

  /* ---------- REACTOR ----------
     The room itself is a pre-rendered PS1 style image made from the
     Kraken Code PSX Sci-Fi pack (assets/reactor/reactor_damaged.png and
     reactor_online.png, 256x144). The live effects are drawn on top:
     pulsing core glow, bubbles inside the glass, steam from the caps,
     and the red flashing on core B while it is critical.
     To move an effect, change CORES below: x0/x1 is the glass column in
     image pixels, y0/y1 its top and bottom. */
  function reactor(sys, all, opts) {
    const wrap = el("div", "rx");
    const W = 256, H = 144;
    const canvas = el("canvas", "rx-canvas");
    canvas.width = W;
    canvas.height = H;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "Reactor hall: three plasma core columns venting steam");
    const isFixed = sys && sys.status === "ok";
    // A wall terminal beside the reactor hall: clicking it opens the
    // control board in its own window (see openWindow in script.js).
    const row = el("div", "rx-row");
    row.appendChild(canvas);
    const term = el("button", "rx-term" + (isFixed ? " ok" : ""));
    term.type = "button";
    term.setAttribute("aria-label", "Open the reactor control terminal");
    term.appendChild(el("span", "rx-term-h", "CONTROL TERMINAL"));
    term.appendChild(el("span", "rx-term-s" + (isFixed ? "" : " blink"), isFixed ? "CORES STABLE" : "CORE B CRITICAL"));
    term.appendChild(el("span", "rx-term-c", isFixed ? "[ VIEW STATUS ]" : "[ CLICK TO ACCESS ]"));
    term.addEventListener("click", function (e) {
      e.stopPropagation();
      if (opts && opts.open) { opts.open("reactor"); }
    });
    row.appendChild(term);
    wrap.appendChild(row);

    const reads = el("div", "rx-reads");
    const fixed = sys && sys.status === "ok";      // repaired via the control board
    (fixed
      ? [["CORE A", "455 C", ""], ["CORE B", "574 C", ""], ["CORE C", "455 C", ""],
         ["CONTAINMENT", "100%", ""], ["OUTPUT", "FULL", ""], ["COOLANT", "NOMINAL", ""]]
      : [["CORE A", "612 C", ""], ["CORE B", "1,184 C", "crit"], ["CORE C", "598 C", ""],
         ["CONTAINMENT", "41%", "crit"], ["OUTPUT", "STANDBY 4%", ""], ["COOLANT", "VENTING", "warn"]]).forEach(function (r) {
      const d = el("div", "rx-read " + r[2]);
      d.appendChild(el("span", "rx-l", r[0]));
      d.appendChild(el("span", "rx-v", r[1]));
      reads.appendChild(d);
    });
    wrap.appendChild(reads);

    const ctx = canvas.getContext && canvas.getContext("2d");
    if (!ctx) { return wrap; }
    ctx.imageSmoothingEnabled = false;
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const CORES = [
      { x0: 74,  x1: 85,  crit: false, phase: 0 },
      { x0: 123, x1: 134, crit: !fixed, phase: 1.7 },
      { x0: 172, x1: 183, crit: false, phase: 3.1 }
    ];
    const TOP = 60, BOT = 84, CAP = 55;      // glass top, glass bottom, steam vent height
    const bg = reactorImage(fixed);
    let smoke = [];
    const rnd = seeded(11);

    function px(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }

    function core(C, t) {
      const cx = (C.x0 + C.x1) / 2, w = C.x1 - C.x0;
      const flash = C.crit ? (Math.sin(t * 9) > 0 ? 1 : 0.35) : 0.75 + 0.25 * Math.sin(t * 3 + C.phase);
      ctx.globalCompositeOperation = "lighter";
      // glow halo around the column
      const halo = ctx.createRadialGradient(cx, (TOP + BOT) / 2, 2, cx, (TOP + BOT) / 2, 34);
      halo.addColorStop(0, C.crit ? "rgba(255,40,20," + 0.45 * flash + ")" : "rgba(60,200,255," + 0.22 * flash + ")");
      halo.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = halo; ctx.fillRect(cx - 40, TOP - 30, 80, BOT - TOP + 60);
      // bubbles of plasma rising inside the glass
      for (let i = 0; i < 4; i++) {
        const ph = (t * 0.45 + i / 4 + C.phase) % 1;
        const bx = cx + Math.sin(t * 2 + i * 1.9 + C.phase) * (w / 2 - 2);
        const by = BOT - 2 - ph * (BOT - TOP - 4);
        px(bx, by, 1, 1, C.crit ? "rgba(255,200,150," + (0.9 - ph * 0.6) + ")" : "rgba(200,250,255," + (0.8 - ph * 0.5) + ")");
      }
      // band of light sweeping down the column so it reads as turning
      const sy = TOP + ((t * 14 + C.phase * 9) % (BOT - TOP));
      px(C.x0, sy, w, 1, C.crit ? "rgba(255,120,80,0.35)" : "rgba(150,240,255,0.30)");
      ctx.globalCompositeOperation = "source-over";
      // critical core: the glass blinks hot red
      if (C.crit && flash === 1) { px(C.x0, TOP, w, BOT - TOP, "rgba(255,30,10,0.25)"); }
    }

    function spawnSmoke(C) {
      const cx = (C.x0 + C.x1) / 2;
      smoke.push({ x: cx + (rnd() - 0.5) * 10, y: CAP, vx: (rnd() - 0.5) * 0.35, vy: -(0.12 + rnd() * 0.15),
                   r: 1.5 + rnd() * 1.5, life: 0, max: 90 + rnd() * 60, crit: C.crit });
    }

    function drawSmoke() {
      smoke.forEach(function (p) {
        p.life++; p.x += p.vx + Math.sin(p.life * 0.05) * 0.15; p.y += p.vy; p.r += 0.05;
        const a = Math.max(0, 1 - p.life / p.max);
        const shade = p.crit ? [200, 170, 165] : [190, 215, 225];
        const s = Math.round(p.r);
        ctx.fillStyle = "rgba(" + shade.join(",") + "," + (0.4 * a) + ")";
        ctx.fillRect(Math.round(p.x - s), Math.round(p.y - s / 2), s * 2, s);
        ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s), s, s * 2);
      });
      smoke = smoke.filter(function (p) { return p.life < p.max && p.y > -10; });
    }

    let frame = 0, raf = 0;
    function draw() {
      if (gone(canvas)) { cancelAnimationFrame(raf); return; }
      const t = frame / 60;
      ctx.fillStyle = "#06050a"; ctx.fillRect(0, 0, W, H);
      if (bg.complete && bg.naturalWidth) { ctx.drawImage(bg, 0, 0, W, H); }
      CORES.forEach(function (C) { core(C, t); });
      if (!reduce) {
        CORES.forEach(function (C) { if (frame % (C.crit ? 5 : 12) === 0) { spawnSmoke(C); } });
      }
      drawSmoke();
      // warning stripe on the critical core's pedestal
      if (!fixed && Math.sin(t * 9) > 0) { px(CORES[1].x0 - 3, BOT + 5, CORES[1].x1 - CORES[1].x0 + 6, 1, "#ff2a10"); }
      frame++;
      if (!reduce) { raf = requestAnimationFrame(draw); }
    }
    // Pre-warm the steam so it's already rising when the page opens
    if (!reduce) { for (let i = 0; i < 160; i++) { CORES.forEach(function (C) { if (i % 12 === 0) { spawnSmoke(C); } }); smoke.forEach(function (p) { p.life++; p.y += p.vy; p.x += p.vx; }); } }
    draw();
    if (reduce && !bg.complete && bg.addEventListener) { bg.addEventListener("load", draw); }
    return wrap;
  }

  /* ---------- DECK PLANS (top-down) ----------
     Generic renderer for a top-down deck plan in SVG: a hull outline,
     labeled compartments with furniture, doors, and damage markers.
     Prow points right. Hover a compartment for its report; click to pin
     it. Each compartment has an id and status ("ok", "dmg", "sealed")
     so future repair puzzles can change them. */
  const SVGNS = "http://www.w3.org/2000/svg";
  function sv(tag, attrs, parent) {
    const e = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (parent) { parent.appendChild(e); }
    return e;
  }

  /* Camera feed above a deck plan, linked both ways: click a
     compartment to see its camera; switch cameras to highlight the
     compartment. */
  function withCam(cams, spec) {
    const feed = camFeeds(cams);
    spec.onPick = function (r) { feed.show(r.name); };
    const plan = deckPlan(spec);
    feed.onChange = function (room) { if (plan.select) { plan.select(room); } };
    const box = el("div", "dp-cam");
    box.appendChild(feed.el);
    box.appendChild(plan);
    return box;
  }

  function deckPlan(spec) {
    const wrap = el("div", "dp");
    const svg = sv("svg", { viewBox: "0 0 800 420", class: "dp-svg", role: "img", "aria-label": spec.title });
    // blueprint grid
    const defs = sv("defs", {}, svg);
    const pat = sv("pattern", { id: "dpgrid-" + spec.id, width: 20, height: 20, patternUnits: "userSpaceOnUse" }, defs);
    sv("path", { d: "M 20 0 L 0 0 0 20", class: "dp-gridline" }, pat);
    sv("rect", { x: 0, y: 0, width: 800, height: 420, fill: "url(#dpgrid-" + spec.id + ")" }, svg);
    // hull
    sv("polygon", { points: spec.hull, class: "dp-hull" }, svg);
    sv("polygon", { points: spec.hull, class: "dp-hull-inner", transform: "translate(0,0)" }, svg);

    const info = el("div", "line dp-info dim", "HOVER A COMPARTMENT FOR ITS REPORT. CLICK TO PIN.");
    let pinned = null;
    function report(r) {
      info.className = "line dp-info" + (r.status === "ok" ? "" : " alert");
      info.textContent = r.name + ": " + (r.status === "ok" ? "NOMINAL" : r.status === "dmg" ? "DAMAGED" : "SEALED") + ". " + r.note;
    }

    spec.rooms.forEach(function (r, i) {
      const g = sv("g", { class: "dp-room " + r.status, tabindex: 0, "data-room": r.name }, svg);
      g.style.animationDelay = (i * 0.29 % 1.2).toFixed(2) + "s";
      sv("rect", { x: r.x, y: r.y, width: r.w, height: r.h, class: "dp-wall" }, g);
      if (r.furn) { r.furn(g, r); }
      const label = sv("text", { x: r.x + r.w / 2, y: r.y + (r.labelY || r.h / 2), class: "dp-label" }, g);
      label.textContent = r.name;
      // shrink long names so they fit inside narrow compartments
      const fit = Math.min(15, (r.w - 14) / (r.name.length * 0.68));
      if (fit < 15) { label.style.fontSize = fit.toFixed(1) + "px"; }
      if (r.status !== "ok") {
        const tag = sv("text", { x: r.x + r.w / 2, y: r.y + (r.labelY || r.h / 2) + 16, class: "dp-tag" }, g);
        tag.textContent = r.status === "dmg" ? "! DAMAGED" : "SEALED";
      }
      sv("title", {}, g).textContent = r.name + ": " + r.note;
      g.addEventListener("mouseenter", function () { if (!pinned) { report(r); } });
      g.addEventListener("focus", function () { report(r); });
      g.addEventListener("click", function (e) {
        e.stopPropagation();
        pinned = pinned === r ? null : r;
        svg.querySelectorAll(".dp-room").forEach(function (x) { x.classList.remove("pinned"); });
        if (pinned) { g.classList.add("pinned"); }
        report(r);
        if (spec.onPick) { spec.onPick(r); }
      });
    });
    // Pin a compartment by name (used when the camera is switched)
    wrap.select = function (name) {
      const r = spec.rooms.find(function (x) { return x.name === name; });
      if (!r) { return; }
      pinned = r;
      svg.querySelectorAll(".dp-room").forEach(function (x) { x.classList.toggle("pinned", x.getAttribute("data-room") === name); });
      report(r);
    };

    // doors: [x, y, "h"|"v"] gaps drawn over walls
    (spec.doors || []).forEach(function (d) {
      const w = 18;
      if (d[2] === "h") { sv("line", { x1: d[0] - w / 2, y1: d[1], x2: d[0] + w / 2, y2: d[1], class: "dp-door" }, svg); }
      else { sv("line", { x1: d[0], y1: d[1] - w / 2, x2: d[0], y2: d[1] + w / 2, class: "dp-door" }, svg); }
    });
    if (spec.extra) { spec.extra(svg); }

    // compass / scale
    const legend = sv("g", { class: "dp-legend" }, svg);
    sv("text", { x: 790, y: 410, "text-anchor": "end" }, legend).textContent = "PROW →   GRID 2M";
    sv("text", { x: 10, y: 410 }, legend).textContent = spec.title;

    wrap.appendChild(svg);
    wrap.appendChild(info);

    // compartment list
    const list = el("div", "dp-list");
    spec.rooms.forEach(function (r) {
      const row = el("div", "dp-row " + r.status);
      row.appendChild(el("span", null, r.name));
      row.appendChild(el("span", "dp-state", r.status === "ok" ? "NOM" : r.status === "dmg" ? "DMG" : "SEALED"));
      list.appendChild(row);
    });
    wrap.appendChild(list);
    return wrap;
  }

  /* furniture helpers */
  function bunks(n) {
    return function (g, r) {
      for (let i = 0; i < n; i++) {
        const x = r.x + 10 + i * ((r.w - 20) / n);
        sv("rect", { x: x, y: r.y + 10, width: (r.w - 20) / n - 6, height: 26, class: "dp-furn" }, g);
        sv("rect", { x: x, y: r.y + r.h - 36, width: (r.w - 20) / n - 6, height: 26, class: "dp-furn" }, g);
      }
    };
  }
  function tables(n) {
    return function (g, r) {
      for (let i = 0; i < n; i++) {
        const cx = r.x + (i + 0.5) * (r.w / n), cy = r.y + r.h - 30;
        sv("circle", { cx: cx, cy: cy, r: 12, class: "dp-furn" }, g);
        [0, 1, 2, 3].forEach(function (k) {
          const a = k * Math.PI / 2;
          sv("rect", { x: cx + Math.cos(a) * 18 - 3, y: cy + Math.sin(a) * 18 - 3, width: 6, height: 6, class: "dp-furn" }, g);
        });
      }
    };
  }
  function crates(cols, rows, missing) {
    return function (g, r) {
      const cw = (r.w - 24) / cols, ch = (r.h - 50) / rows;
      for (let c = 0; c < cols; c++) {
        for (let k = 0; k < rows; k++) {
          const idx = k * cols + c;
          const cls = missing === idx ? "dp-furn dp-missing" : "dp-furn";
          sv("rect", { x: r.x + 12 + c * cw, y: r.y + 34 + k * ch, width: cw - 6, height: ch - 6, class: cls }, g);
          if (missing !== idx) {
            sv("line", { x1: r.x + 12 + c * cw, y1: r.y + 34 + k * ch, x2: r.x + 6 + (c + 1) * cw, y2: r.y + 28 + (k + 1) * ch, class: "dp-furn dp-x" }, g);
          }
        }
      }
    };
  }

  /* ---------- DECK 4: crew quarters ---------- */
  function deck4() {
    const D = "assets/deck4/";
    const purgedB = !!(window.Ship && Ship.flag("purge_bunksB"));
    return withCam([
      { room: "BUNKS A", cam: "04", src: D + "crew_quarters.png", fx: pulse(204, 70, 36, "255,40,20", 3) },
      { room: "BUNKS B", cam: "05", src: D + "d4_bunks_b.png", fx: both(pulse(155, 57, 44, "255,30,15", 6, "blink"), incursionFx(INCURSIONS.bunksB)) },
      { room: "SANITATION", cam: "06", src: D + "d4_sanitation.png" },
      { room: "MEDICAE BAY", cam: "07", src: D + "d4_medicae.png", fx: pulse(142, 60, 10, "90,255,140", 9, "blink") },
      { room: "OFFICER QTRS", cam: "08", note: "LOCKED FROM INSIDE" },
      { room: "MAIN CORRIDOR", cam: "09", src: D + "d4_corridor.png", fx: function (ctx, t) {
          if (Math.sin(t * 5.3) * Math.sin(t * 1.7) > 0.8) { ctx.fillStyle = "rgba(0,0,0,0.4)"; ctx.fillRect(0, 0, 256, 144); } } },
      { room: "LOCKERS", cam: "10", src: D + "d4_lockers.png" },
      { room: "MESS HALL", cam: "11", src: D + "d4_mess.png" },
      { room: "GALLEY", cam: "12", src: D + "d4_galley.png" },
      { room: "SHRINE", cam: "13", src: D + "d4_shrine.png", fx: function (ctx, t) {
          const f = 0.22 + 0.08 * Math.sin(t * 11) + 0.06 * Math.sin(t * 23);       // candle flicker
          glowAt(ctx, 157, 60, 30, "rgba(255,170,70," + f.toFixed(3) + ")"); } },
      { room: "AIRLOCK 4", cam: "14", src: D + "d4_airlock.png", fx: both(pulse(158, 37, 46, "255,40,20", 5, "beacon"), incursionFx(INCURSIONS.airlock4)) }
    ], {
      id: "deck4",
      title: "CREW QUARTERS",
      hull: "40,60 690,60 770,150 770,270 690,360 40,360 20,330 20,90",
      rooms: [
        { name: "BUNKS A", x: 50, y: 70, w: 150, h: 120, status: "ok", note: "12 RACKS. ALL EMPTY.", furn: bunks(4) },
        { name: "BUNKS B", x: 200, y: 70, w: 140, h: 120, status: "dmg", furn: bunks(3),
          note: "PRESSURE SEAL FAILING. HULL BREACH ALONG OUTER WALL." + (purgedB ? " PURGED: 0 BIOSIGNS." : " BIOSIGNS INSIDE.") },
        { name: "SANITATION", x: 340, y: 70, w: 90, h: 120, status: "ok", note: "WATER RECLAIM OFFLINE." },
        { name: "MEDICAE BAY", x: 430, y: 70, w: 140, h: 120, status: "ok", note: "2 SURGICAL SLABS. SUPPLIES 9%.",
          furn: function (g, r) { [0, 1].forEach(function (i) { sv("rect", { x: r.x + 20 + i * 60, y: r.y + 14, width: 40, height: 22, class: "dp-furn" }, g); }); } },
        { name: "OFFICER QTRS", x: 570, y: 70, w: 120, h: 120, status: "sealed", note: "LOCKED FROM INSIDE. NO RESPONSE." },
        { name: "MAIN CORRIDOR", x: 50, y: 190, w: 640, h: 40, status: "ok", note: "LIGHTS AT 12%. FOOTPRINTS IN THE DUST.", labelY: 25 },
        { name: "LOCKERS", x: 50, y: 230, w: 110, h: 120, status: "ok", note: "38 LOCKERS. 1 FORCED OPEN." },
        { name: "MESS HALL", x: 160, y: 230, w: 210, h: 120, status: "ok", note: "TRAYS STILL ON THE TABLES.", furn: tables(3), labelY: 30 },
        { name: "GALLEY", x: 370, y: 230, w: 100, h: 120, status: "ok", note: "RATIONS: 4 YEARS. RECAF: NONE." },
        { name: "SHRINE", x: 470, y: 230, w: 120, h: 120, status: "ok", note: "CANDLES BURNED DOWN. SOMEONE LIT ONE RECENTLY." },
        { name: "AIRLOCK 4", x: 590, y: 230, w: 100, h: 120, status: "dmg", note: "OUTER DOOR CYCLING ON ITS OWN." }
      ],
      doors: [[125, 190, "h"], [270, 190, "h"], [385, 190, "h"], [500, 190, "h"], [630, 190, "h"],
              [105, 230, "h"], [265, 230, "h"], [420, 230, "h"], [530, 230, "h"], [640, 230, "h"],
              [690, 210, "v"], [690, 290, "v"]],
      extra: function (svg) {
        // breach along the outer wall of Bunks B
        sv("path", { d: "M 215 62 L 230 74 L 242 64 L 258 78 L 270 66 L 286 76 L 300 63", class: "dp-breach" }, svg);
        sv("text", { x: 258, y: 52, class: "dp-callout" }, svg).textContent = "SEAL 4 BREACH";
      }
    });
  }

  /* ---------- AFT CARGO ---------- */
  function cargoBay() {
    const C = "assets/aft_cargo/";
    const purgedQ = !!(window.Ship && Ship.flag("purge_quarantine"));
    return withCam([
      { room: "HOLD 1", cam: "21", src: C + "c_hold1.png" },
      { room: "HOLD 2", cam: "22", src: C + "cargo_hold.png", fx: both(pulse(158, 50, 40, "255,150,30", 5, "beacon"), incursionFx(INCURSIONS.hold2)) },
      { room: "QUARANTINE", cam: "23", src: C + "c_quarantine.png", fx: incursionFx(INCURSIONS.quarantine) },
      { room: "MANIFEST OFFICE", cam: "24", src: C + "c_manifest.png", fx: pulse(124, 70, 8, "120,255,160", 4) },
      { room: "CARGO LIFT", cam: "25", src: C + "c_lift.png", fx: pulse(132, 35, 40, "255,150,30", 5, "beacon") },
      { room: "SERVITOR BAY", cam: "26", note: "SERVITOR 3 KAPPA: NO RESPONSE" },
      { room: "DOCK CLAMP", cam: "27", src: C + "c_dock.png" },
      { room: "FUEL BUNKER", cam: "28", src: C + "c_fuel.png", fx: pulse(168, 106, 14, "255,120,40", 2) }
    ], {
      id: "cargo",
      title: "CARGO HOLDS",
      hull: "60,40 720,40 790,110 790,310 720,380 60,380 30,340 30,80",
      rooms: [
        { name: "HOLD 1", x: 50, y: 50, w: 250, h: 320, status: "ok", note: "24 CONTAINERS. MANIFEST MATCHES.", furn: crates(4, 4), labelY: 20 },
        { name: "HOLD 2", x: 300, y: 50, w: 220, h: 320, status: "dmg", note: "CONTAINER C7 TORN FROM ITS CLAMPS. MISSING.", furn: crates(3, 4, 6), labelY: 20 },
        { name: "QUARANTINE", x: 520, y: 50, w: 130, h: 130, status: "dmg",
          note: purgedQ ? "PURGED FROM THE BRIDGE. 0 BIOSIGNS. 3 BODIES." : "UNKNOWN BIOSIGNS. 3 CONTACTS. MOVING." },
        { name: "MANIFEST OFFICE", x: 520, y: 180, w: 130, h: 70, status: "ok", note: "LAST ENTRY 1,207 DAYS AGO." },
        { name: "CARGO LIFT", x: 520, y: 250, w: 130, h: 120, status: "ok", note: "STUCK BETWEEN DECKS 3 AND 4.",
          furn: function (g, r) { sv("rect", { x: r.x + 30, y: r.y + 30, width: 70, height: 60, class: "dp-furn" }, g); sv("line", { x1: r.x + 30, y1: r.y + 30, x2: r.x + 100, y2: r.y + 90, class: "dp-furn" }, g); sv("line", { x1: r.x + 100, y1: r.y + 30, x2: r.x + 30, y2: r.y + 90, class: "dp-furn" }, g); } },
        { name: "SERVITOR BAY", x: 650, y: 80, w: 100, h: 90, status: "sealed", note: "SERVITOR 3 KAPPA: NO RESPONSE." },
        { name: "DOCK CLAMP", x: 650, y: 170, w: 110, h: 80, status: "ok", note: "CLAMP OPEN. NOTHING DOCKED." },
        { name: "FUEL BUNKER", x: 650, y: 250, w: 100, h: 90, status: "ok", note: "PROMETHIUM 22%." }
      ],
      doors: [[300, 120, "v"], [300, 300, "v"], [520, 215, "v"], [520, 310, "v"], [585, 180, "h"], [585, 250, "h"], [650, 210, "v"], [700, 170, "h"], [700, 250, "h"]],
      extra: function (svg) {
        // unknown biosigns drifting inside quarantine (gone once it is purged)
        (purgedQ ? [] : [[560, 95, 0], [610, 140, 1.3], [585, 120, 2.4]]).forEach(function (b) {
          const c = sv("circle", { cx: b[0], cy: b[1], r: 4, class: "dp-bio" }, svg);
          c.style.animationDelay = b[2] + "s";
        });
        sv("text", { x: 585, y: 34, class: "dp-callout" }, svg).textContent = purgedQ ? "QUARANTINE PURGED" : "3 UNKNOWN BIOSIGNS";
        // scrape marks where C-7 broke loose
        sv("path", { d: "M 440 300 L 470 330 L 490 336 L 505 360", class: "dp-breach" }, svg);
      }
    });
  }

  /* ---------- ENGINES ----------
     The two main engines seen from outside the hull: big bell nozzles
     with cooling tube bands, stacked one above the other (rendered
     image, see the notes inside). Two side terminals open the shutdown
     panels; the bridge lever restarts both. */
  function engines(sys, all, opts) {
    const wrap = el("div", "rx");
    const W = 256, H = 144;
    const canvas = el("canvas", "rx-canvas");
    canvas.width = W;
    canvas.height = H;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "Two large bell nozzle engines, one above the other: port stalled with a weak blue glow, starboard dead and smoking");
    const running = sys && sys.status === "ok";      // restarted from the bridge

    // Two panel screens beside the engines, one per engine
    const row = el("div", "rx-row");
    row.appendChild(canvas);
    const side = el("div", "rx-terms");
    [["port", "PORT ENGINE", "enginePort"], ["stbd", "STBD ENGINE", "engineStbd"]].forEach(function (p) {
      const safed = window.Ship && Ship.flag("engine_" + p[0] + "_safed");
      const t = el("button", "rx-term small" + (running || safed ? " ok" : ""));
      t.type = "button";
      t.appendChild(el("span", "rx-term-h", p[1] + " PANEL"));
      t.appendChild(el("span", "rx-term-s" + (running || safed ? "" : " blink"),
        running ? "RUNNING" : safed ? "NOZZLES SAFED" : "NOZZLES LIVE"));
      t.appendChild(el("span", "rx-term-c", running ? "[ VIEW ]" : safed ? "[ DONE ]" : "[ CLICK TO ACCESS ]"));
      t.addEventListener("click", function (e) {
        e.stopPropagation();
        if (opts && opts.open) { opts.open(p[2]); }
      });
      side.appendChild(t);
    });
    row.appendChild(side);
    wrap.appendChild(row);

    const reads = el("div", "rx-reads");
    (running
      ? [["PORT ENGINE", "ONLINE", ""], ["PORT THRUST", "100%", ""], ["PORT CORE", "STABLE", ""],
         ["STBD ENGINE", "ONLINE", ""], ["STBD THRUST", "100%", ""], ["STBD CORE", "STABLE", ""]]
      : [["PORT ENGINE", "STALLED", "warn"], ["PORT THRUST", "3%", ""], ["PORT CORE", "FLICKER", "warn"],
         ["STBD ENGINE", "OFFLINE", "crit"], ["STBD THRUST", "0%", "crit"], ["STBD CORE", "VENTING", "crit"]]).forEach(function (r) {
      const d = el("div", "rx-read " + r[2]);
      d.appendChild(el("span", "rx-l", r[0]));
      d.appendChild(el("span", "rx-v", r[1]));
      reads.appendChild(d);
    });
    wrap.appendChild(reads);

    const ctx = canvas.getContext && canvas.getContext("2d");
    if (!ctx) { return wrap; }
    ctx.imageSmoothingEnabled = false;
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rnd = seeded(23);

    const stars = [];
    for (let i = 0; i < 90; i++) { stars.push({ x: rnd() * W, y: rnd() * H, b: 0.3 + rnd() * 0.7, s: rnd() < 0.1 ? 2 : 1 }); }

    /* The engines are a pre-rendered image (assets/engines/engines.png,
       256x144 with a transparent background): two big bell nozzles,
       one above the other, with their plumbing and the thrust plate.
       Live effects are drawn over it. MOUTH is each bell's opening in
       image pixels (centre, half width, half height):
         PORT (top)     stalled: a weak blue glow flickering in the throat
         STBD (bottom)  dead: an ember and smoke pouring out of the bell
         shut down      (safed at its panel) no light at all, just smoke
         running        both burn, flashing blue, with a long plume and a
                        blue thrust arrow past each bell (ARROW.dx moves it) */
    const art = sceneImage("assets/engines/engines.png");
    // blue thrust arrow shown past each bell once the engines are running
    // (assets/engines/thrust_arrow.png: 30 frames of 55x24 in one row)
    const arrow = sceneImage("assets/engines/thrust_arrow.png");
    const ARROW = { w: 55, h: 24, frames: 30, fps: 20, dx: 24 };
    const ENG = [
      { cx: 176, cy: 36, rx: 16, ry: 33, safed: !!(window.Ship && Ship.flag("engine_port_safed")) },   // port
      { cx: 175, cy: 112, rx: 16, ry: 32, safed: !!(window.Ship && Ship.flag("engine_stbd_safed")) }    // starboard
    ];
    let smoke = [];

    function px(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }

    function mouthGlow(E, strength, rgb) {
      ctx.save();
      ctx.beginPath(); ctx.ellipse(E.cx, E.cy, E.rx - 2, E.ry - 3, 0, 0, Math.PI * 2); ctx.clip();
      const g = ctx.createRadialGradient(E.cx - 6, E.cy, 1, E.cx - 6, E.cy, E.ry);
      g.addColorStop(0, "rgba(" + rgb + "," + strength.toFixed(3) + ")");
      g.addColorStop(1, "rgba(" + rgb + ",0)");
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = g; ctx.fillRect(E.cx - E.rx, E.cy - E.ry, E.rx * 2, E.ry * 2);
      ctx.restore();
    }

    // exhaust plume: a cone of light leaving the bell, with shock diamonds
    function plume(E, t, power) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const len = 78 * power, flick = 1 + 0.04 * Math.sin(t * 40 + E.cy);
      const g = ctx.createLinearGradient(E.cx, 0, E.cx + len, 0);
      g.addColorStop(0, "rgba(200,235,255," + (0.75 * power) + ")");
      g.addColorStop(0.4, "rgba(110,170,255," + (0.35 * power) + ")");
      g.addColorStop(1, "rgba(60,90,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(E.cx, E.cy - E.ry * 0.9);
      ctx.quadraticCurveTo(E.cx + len * 0.5, E.cy - E.ry * 0.75 * flick, E.cx + len, E.cy - 4);
      ctx.lineTo(E.cx + len, E.cy + 4);
      ctx.quadraticCurveTo(E.cx + len * 0.5, E.cy + E.ry * 0.75 * flick, E.cx, E.cy + E.ry * 0.9);
      ctx.closePath(); ctx.fill();
      for (let k = 0; k < 4; k++) {                                     // shock diamonds
        const x = E.cx + 12 + k * 14 + ((t * 30) % 2);
        const r = (9 - k * 1.6) * power;
        ctx.fillStyle = "rgba(255,255,255," + (0.35 - k * 0.07) * power + ")";
        ctx.beginPath(); ctx.moveTo(x - r, E.cy); ctx.lineTo(x, E.cy - r * 0.8); ctx.lineTo(x + r, E.cy); ctx.lineTo(x, E.cy + r * 0.8); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }

    /* Smoke rolls out of the dead bell, then drifts away to the right
       and upward, growing and thinning until it leaves the frame. */
    function spawn(E) {
      const a = rnd() * Math.PI * 2;
      smoke.push({
        x: E.cx + Math.cos(a) * E.rx * 0.5, y: E.cy + Math.sin(a) * E.ry * 0.6,
        vx: 0.35 + rnd() * 0.45, vy: -(0.05 + rnd() * 0.2),
        r: 2 + rnd() * 2, grow: 0.05 + rnd() * 0.05, wob: rnd() * 6.28, life: 0, max: 150 + rnd() * 120
      });
    }

    function drawSmoke() {
      smoke.forEach(function (p) {
        p.life++;
        p.vx *= 0.996;
        p.x += p.vx;
        p.y += p.vy + Math.sin(p.life * 0.05 + p.wob) * 0.12;
        p.r += p.grow;
        const a = Math.max(0, 1 - p.life / p.max), s = Math.round(p.r);
        ctx.fillStyle = "rgba(140,140,148," + (0.45 * a) + ")";
        ctx.fillRect(Math.round(p.x - s), Math.round(p.y - s / 2), s * 2, s);
        ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s), s, s * 2);
        ctx.fillStyle = "rgba(195,195,200," + (0.25 * a) + ")";
        ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), Math.max(1, s - 1), Math.max(1, s - 1));
      });
      smoke = smoke.filter(function (p) { return p.life < p.max && p.y > -12 && p.x < W + 12 && p.x > -12; });
    }

    let frame = 0, raf = 0;
    function draw() {
      if (gone(canvas)) { cancelAnimationFrame(raf); return; }
      const t = frame / 60;
      // space
      px(0, 0, W, H, "#04050a");
      stars.forEach(function (st, i) {
        const tw = 0.6 + 0.4 * Math.sin(t * 1.5 + i);
        px(st.x, st.y, st.s, st.s, "rgba(220,225,255," + (st.b * tw) + ")");
      });
      if (art.complete && art.naturalWidth) { ctx.drawImage(art, 0, 0, W, H); }

      if (running) {
        // restarted from the bridge: both burn, flashing blue
        const flash = 0.7 + 0.3 * Math.sin(t * 7);
        ENG.forEach(function (E, i) {
          const f = i ? 0.7 + 0.3 * Math.sin(t * 7 + 1.3) : flash;
          mouthGlow(E, 0.55 + 0.45 * f, "120,190,255");
          plume(E, t, 0.75 + 0.25 * f);
          if (arrow.complete && arrow.naturalWidth) {
            const n = (Math.floor(t * ARROW.fps) + i * 7) % ARROW.frames;
            ctx.drawImage(arrow, n * ARROW.w, 0, ARROW.w, ARROW.h,
                          E.cx + ARROW.dx, E.cy - ARROW.h / 2, ARROW.w, ARROW.h);
          }
        });
      } else {
        ENG.forEach(function (E) {
          if (E.safed) {
            // shut off at its panel: dark, no flicker, smoke rolling out
            if (!reduce && frame % 3 === 0) { spawn(E); }
          } else if (E === ENG[0]) {
            // port, still live: stalled, a weak flicker with the odd sputter of flame
            const sputter = Math.sin(t * 23) > 0.94 || rnd() < 0.02;
            mouthGlow(E, 0.25 + 0.12 * Math.sin(t * 2.4) + (sputter ? 0.4 : 0), "90,170,255");
            if (sputter) { plume(E, t, 0.3); }
          } else {
            // starboard, still live: dead, a faint ember in the throat and smoke
            if (Math.sin(t * 1.3) > 0.6) { mouthGlow(E, 0.18, "255,110,40"); }
            if (!reduce && frame % 3 === 0) { spawn(E); }
          }
        });
      }
      drawSmoke();

      // labels
      ctx.font = "6px \"IBM Plex Mono\", monospace";
      if (running) {
        ctx.fillStyle = "rgba(120,220,255,0.9)"; ctx.fillText("PORT ONLINE", 6, 12); ctx.fillText("STBD ONLINE", 6, H - 6);
      } else {
        if (ENG[0].safed) { ctx.fillStyle = "rgba(200,200,205,0.8)"; ctx.fillText("PORT SHUT DOWN", 6, 12); }
        else { ctx.fillStyle = "rgba(120,190,255,0.8)"; ctx.fillText("PORT STALLED", 6, 12); }
        if (ENG[1].safed) { ctx.fillStyle = "rgba(200,200,205,0.8)"; ctx.fillText("STBD SHUT DOWN", 6, H - 6); }
        else { ctx.fillStyle = "rgba(255,90,60," + (Math.sin(t * 6) > 0 ? 0.9 : 0.4) + ")"; ctx.fillText("STBD OFFLINE", 6, H - 6); }
      }
      frame++;
      if (!reduce) { raf = requestAnimationFrame(draw); }
    }
    if (!reduce && !running) {
      // pre-fill so the smoke is already trailing away when the page opens
      const smokers = ENG.filter(function (E, i) { return E.safed || i === 1; });
      for (let i = 0; i < 240; i++) {
        if (i % 3 === 0) { smokers.forEach(spawn); }
        smoke.forEach(function (p) { p.life++; p.vx *= 0.996; p.x += p.vx; p.y += p.vy; p.r += p.grow; });
        smoke = smoke.filter(function (p) { return p.life < p.max && p.x < W + 12; });
      }
    }
    draw();
    if (reduce && !art.complete && art.addEventListener) { art.addEventListener("load", draw); }
    return wrap;
  }

  /* ---------- LIFE SUPPORT: cryo-stasis bay ----------
     Pixel-art wall of stasis pods in two tiers, lit by cold blue light,
     with low cryo fog drifting across the floor. Life support is on
     reserve power, so most pods are dark and empty, two have failed
     (flashing red, frost cracked), and one is still sealed: its monitor
     flatlines, then every so often shows a single heartbeat. */
  function lifeSupport(sys) {
    const wrap = el("div", "rx");
    const W = 256, H = 144;
    const canvas = el("canvas", "rx-canvas cryo");
    canvas.width = W;
    canvas.height = H;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "Cryo bay: an aisle of stasis pods with the crew asleep inside, two failed, one still active");
    wrap.appendChild(canvas);

    const reads = el("div", "rx-reads");
    [["STASIS PODS", "12", ""], ["SLEEPERS", "9", ""], ["FAILED", "2", "crit"],
     ["SEALED", "POD 07", "warn"], ["POD 07 VITALS", "INTERMITTENT", "crit"], ["BAY POWER", "RESERVE 37%", "warn"]].forEach(function (r) {
      const d = el("div", "rx-read " + r[2]);
      d.appendChild(el("span", "rx-l", r[0]));
      d.appendChild(el("span", "rx-v", r[1]));
      reads.appendChild(d);
    });
    wrap.appendChild(reads);

    const ctx = canvas.getContext && canvas.getContext("2d");
    if (!ctx) { return wrap; }
    ctx.imageSmoothingEnabled = false;
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rnd = seeded(41);

    // The bay is a pre-rendered image (assets/life_support/cryo_bay.png).
    // Live effects sit on top. Positions are image pixels:
    //   SEALED  pod 07, front right, the only one with a sleeper in it
    //   FAILED  pods 03 and 10, further down the aisle
    const bg = sceneImage("assets/life_support/cryo_bay.png");
    const SEALED = { x: 213, y: 80 };
    const FAILED = [{ x: 87, y: 73, n: 3 }, { x: 162, y: 72, n: 10 }];
    // fire burning inside the failed pods: base of the flame in image
    // pixels and its size (assets/fx/fire.png, 25x51 frames). Put out by
    // bridge fire suppression, after which the pods just smoke.
    const POD_FIRES = [{ x: 88, y: 85, s: 0.48, n: 3 }, { x: 160, y: 82, s: 0.4, n: 10 }];
    // The crew, asleep in their pods (Craftpix prototype character,
    // tinted cold blue: assets/life_support/sleepers.png, 2 frames of
    // 38x69: standing, slumped). x/foot/h = pod centre, floor of the pod
    // and inside height in image pixels. Pod 07 is alive and drifts
    // gently; 03 and 10 failed, so their sleepers are slumped.
    const sleepImg = sceneImage("assets/life_support/sleepers.png");
    const SLEEPERS = [
      { n: 1, x: 44, foot: 102, h: 42 }, { n: 2, x: 70, foot: 91, h: 29 }, { n: 3, x: 84, foot: 86, h: 22, dead: true },
      { n: 4, x: 92, foot: 82.5, h: 18 }, { n: 5, x: 98, foot: 80, h: 15 }, { n: 6, x: 102, foot: 78.5, h: 13 },
      { n: 7, x: 212.5, foot: 102, h: 42, live: true }, { n: 8, x: 186, foot: 91, h: 29 }, { n: 9, x: 172.5, foot: 86, h: 22 },
      { n: 10, x: 164, foot: 82.5, h: 18, dead: true }, { n: 11, x: 158, foot: 80, h: 15 }, { n: 12, x: 154, foot: 78.5, h: 13 }
    ];
    function drawSleepers(t) {
      if (!sleepImg.complete || !sleepImg.naturalWidth) { return; }
      SLEEPERS.forEach(function (S) {
        const scale = S.h * 0.82 / 69;
        const bob = S.live ? Math.sin(t * 0.9) * 1.2 : 0;
        ctx.save();
        ctx.globalAlpha = S.live ? 0.85 : S.dead ? 0.6 : 0.5;           // seen through frosted glass
        // pods 7 to 12 line the right wall: mirror those sleepers so the
        // whole crew faces into the aisle
        ctx.translate(S.x, 0);
        if (S.n >= 7) { ctx.scale(-1, 1); }
        ctx.drawImage(sleepImg, S.dead ? 38 : 0, 0, 38, 69,
                      -(S.dead ? 17.5 : 24) * scale, S.foot - 2 - 68 * scale + bob, 38 * scale, 69 * scale);
        ctx.restore();
      });
    }
    const fireImg = sceneImage("assets/fx/fire.png");
    let fireOut = false, fireAt = -1, puffs = [];
    let fog = [];

    function heartbeat(t) {
      // flat most of the time; a single beat roughly every 5 seconds
      const c = t % 5;
      return c > 4.6 && c < 4.9;
    }

    function glow(x, y, r, rgba) {
      const g = ctx.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, rgba); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    function effects(t) {
      ctx.globalCompositeOperation = "lighter";
      // pod 07 breathes slowly, with a stronger pulse on each heartbeat
      const breath = 0.16 + 0.07 * Math.sin(t * 1.2) + (heartbeat(t) ? 0.18 : 0);
      glow(SEALED.x, SEALED.y, 30, "rgba(90,170,255," + breath + ")");
      // failed pods flash red
      FAILED.forEach(function (P) {
        if (Math.sin(t * 8 + P.n) > 0) { glow(P.x, P.y, 14, "rgba(255,50,30,0.45)"); }
      });
      ctx.globalCompositeOperation = "source-over";
      // fire in the failed pods (smoke once suppression has run)
      if (t - fireAt > 0.5 || fireAt < 0) { fireAt = t; fireOut = !!(window.Ship && Ship.flag("fire_suppressed")); }
      POD_FIRES.forEach(function (F) {
        if (fireOut) {
          if (Math.random() < 0.2) {
            puffs.push({ x: F.x + (Math.random() - 0.5) * 3, y: F.y - 4, r: 1.2, vx: (Math.random() - 0.5) * 0.1,
                         vy: -(0.18 + Math.random() * 0.15), life: 0, max: 80 + Math.random() * 50 });
          }
          return;
        }
        glow(F.x, F.y - 6, 18, "rgba(255,120,30," + (0.3 + 0.1 * Math.sin(t * 9 + F.n)).toFixed(3) + ")");
        if (fireImg.complete && fireImg.naturalWidth) {
          const k = (Math.floor(t * 24) + F.n * 11) % 64;
          ctx.drawImage(fireImg, (k % 16) * 25, Math.floor(k / 16) * 51, 25, 51,
                        F.x - 12.5 * F.s, F.y - 49 * F.s, 25 * F.s, 51 * F.s);
        }
      });
      puffs.forEach(function (p) {
        p.life++; p.x += p.vx + Math.sin(p.life * 0.07) * 0.08; p.y += p.vy; p.r += 0.03;
        const a = Math.max(0, 1 - p.life / p.max), q = Math.round(p.r);
        ctx.fillStyle = "rgba(150,155,160," + (0.35 * a).toFixed(3) + ")";
        ctx.fillRect(Math.round(p.x - q), Math.round(p.y - q / 2), q * 2, q);
        ctx.fillRect(Math.round(p.x - q / 2), Math.round(p.y - q), q, q * 2);
      });
      puffs = puffs.filter(function (p) { return p.life < p.max; });
      // vitals trace over pod 07's side screen
      const sx = 226, sy = 103;
      ctx.fillStyle = "rgba(0,0,0,0.6)"; ctx.fillRect(sx, sy, 14, 7);
      ctx.fillStyle = "rgba(120,255,170,0.85)"; ctx.fillRect(sx + 1, sy + 4, 12, 1);
      if (heartbeat(t)) { ctx.fillRect(sx + 6, sy + 1, 1, 3); ctx.fillRect(sx + 7, sy + 5, 1, 1); }
      // the lights stutter on reserve power
      if (Math.sin(t * 7) < -0.9) { ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.fillRect(0, 0, W, H); }
    }

    function spawnFog(init) {
      fog.push({ x: init ? rnd() * W : -10 - rnd() * 20, y: 120 + rnd() * 24, vx: 0.12 + rnd() * 0.2,
                 r: 2 + rnd() * 3, a: 0.04 + rnd() * 0.06, wob: rnd() * 6.28 });
    }
    function drawFog(t) {
      fog.forEach(function (f) {
        f.x += f.vx; const y = f.y + Math.sin(t * 0.8 + f.wob) * 1.5; const s = Math.round(f.r);
        ctx.fillStyle = "rgba(190,220,255," + f.a + ")";
        ctx.fillRect(Math.round(f.x - s * 1.5), Math.round(y - s / 2), s * 3, s);
        ctx.fillRect(Math.round(f.x - s / 2), Math.round(y - s), s, s * 2);
      });
      fog = fog.filter(function (f) { return f.x < W + 20; });
    }

    let frame = 0, raf = 0;
    for (let i = 0; i < 40; i++) { spawnFog(true); }
    function draw() {
      if (gone(canvas)) { cancelAnimationFrame(raf); return; }
      const t = frame / 60;
      ctx.fillStyle = "#05080d"; ctx.fillRect(0, 0, W, H);
      if (bg.complete && bg.naturalWidth) { ctx.drawImage(bg, 0, 0, W, H); }
      drawSleepers(t);
      effects(t);
      if (!reduce && frame % 4 === 0) { spawnFog(false); }
      drawFog(t);
      frame++;
      if (!reduce) { raf = requestAnimationFrame(draw); }
    }
    draw();
    if (reduce && !bg.complete && bg.addEventListener) { bg.addEventListener("load", draw); }
    return wrap;
  }

  /* ---------- VOX ARRAY ----------
     The antenna farm on the dorsal hull, seen against open space with a
     gas giant and its moon in the distance. Dish A still works and
     slowly tracks the channel 9 signal (incoming pulses arrive from the
     dark); dish B is cracked and tilted, mast 2 is snapped in half, and
     loose cables spark. Warning beacons blink on the masts. */
  function voxArray(sys) {
    const wrap = el("div", "rx");
    const W = 256, H = 144;
    const canvas = el("canvas", "rx-canvas space");
    canvas.width = W;
    canvas.height = H;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "Antenna array on the hull, some broken, with a planet and moon in the distance");
    wrap.appendChild(canvas);

    const reads = el("div", "rx-reads");
    [["DISH A", sys && sys.status === "ok" ? "LOCKED" : "TRACKING", sys && sys.status === "ok" ? "" : "warn"], ["DISH B", "CRACKED", "crit"], ["MAST 2", "SEVERED", "crit"],
     ["MASTS 1, 3", "NOMINAL", ""], ["CH.9 SIGNAL", "-87 DB", "warn"], ["ORIGIN", "UNKNOWN", "crit"]].forEach(function (r) {
      const d = el("div", "rx-read " + r[2]);
      d.appendChild(el("span", "rx-l", r[0]));
      d.appendChild(el("span", "rx-v", r[1]));
      reads.appendChild(d);
    });
    wrap.appendChild(reads);

    const ctx = canvas.getContext && canvas.getContext("2d");
    if (!ctx) { return wrap; }
    ctx.imageSmoothingEnabled = false;
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rnd = seeded(57);

    const stars = [];
    for (let i = 0; i < 110; i++) { stars.push({ x: rnd() * W, y: rnd() * 100, b: 0.25 + rnd() * 0.75, s: rnd() < 0.08 ? 2 : 1 }); }
    let sparks = [], pulses = [];
    const HULL = 112;       // top of the hull surface

    function px(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }

    function sky(t) {
      px(0, 0, W, H, "#03040a");
      stars.forEach(function (st, i) {
        px(st.x, st.y, st.s, st.s, "rgba(225,230,255," + (st.b * (0.65 + 0.35 * Math.sin(t * 1.3 + i))) + ")");
      });
      // gas giant, upper right, partly lit, with bands and a ring
      const gx = 214, gy = 34, gr = 30;
      ctx.save();
      ctx.beginPath(); ctx.arc(gx, gy, gr, 0, Math.PI * 2); ctx.clip();
      const pg = ctx.createLinearGradient(gx - gr, gy - gr, gx + gr, gy + gr);
      pg.addColorStop(0, "#c98a5a"); pg.addColorStop(0.5, "#8a4f3a"); pg.addColorStop(1, "#2a1520");
      ctx.fillStyle = pg; ctx.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
      for (let b = -3; b <= 3; b++) {
        px(gx - gr, gy + b * 8 + Math.sin(b) * 2, gr * 2, 2, "rgba(255,210,170," + (0.08 + (b % 2 ? 0.06 : 0)) + ")");
      }
      // night side
      const ns = ctx.createLinearGradient(gx - gr, 0, gx + gr, 0);
      ns.addColorStop(0, "rgba(3,4,10,0)"); ns.addColorStop(0.55, "rgba(3,4,10,0.15)"); ns.addColorStop(1, "rgba(3,4,10,0.85)");
      ctx.fillStyle = ns; ctx.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
      ctx.restore();
      ctx.strokeStyle = "rgba(230,200,170,0.45)";
      ctx.beginPath(); ctx.ellipse(gx, gy, gr + 14, 5, -0.25, 0, Math.PI * 2); ctx.stroke();
      // its moon, small and grey, slowly drifting across
      const mx = 160 + Math.sin(t * 0.05) * 6, my = 18;
      ctx.beginPath(); ctx.arc(mx, my, 5, 0, Math.PI * 2); ctx.fillStyle = "#9aa0aa"; ctx.fill();
      ctx.beginPath(); ctx.arc(mx + 2, my, 5, 0, Math.PI * 2); ctx.fillStyle = "rgba(3,4,10,0.6)"; ctx.fill();
      px(mx - 2, my - 1, 1, 1, "#6c727c");
    }

    function hull() {
      px(0, HULL, W, H - HULL, "#2a2e38");
      px(0, HULL, W, 1, "#5d6476");
      for (let x = 0; x < W; x += 24) { px(x, HULL + 1, 1, H - HULL, "#1d2029"); }
      for (let y = HULL + 10; y < H; y += 10) { px(0, y, W, 1, "#22252e"); }
      // a scorched gash in the plating near the broken mast
      px(120, HULL + 4, 26, 3, "#14161c"); px(124, HULL + 7, 14, 2, "#14161c");
    }

    function lattice(x, top, bottom, w) {
      px(x, top, 1, bottom - top, "#8a92a6"); px(x + w, top, 1, bottom - top, "#8a92a6");
      ctx.strokeStyle = "#5a6174";
      ctx.beginPath();
      for (let y = top; y < bottom - 6; y += 6) { ctx.moveTo(x, y); ctx.lineTo(x + w, y + 6); ctx.moveTo(x + w, y); ctx.lineTo(x, y + 6); }
      ctx.stroke();
    }

    function beacon(x, y, t, ph) {
      if (Math.sin(t * 3 + ph) > 0.4) {
        px(x - 1, y - 1, 3, 3, "rgba(255,60,40,0.35)");
        px(x, y, 1, 1, "#ff4a30");
      } else { px(x, y, 1, 1, "#4a1510"); }
    }

    function dish(cx, cy, r, aim, broken, t) {
      // parabolic dish seen from the side: an arc + feed horn
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(aim);
      ctx.lineWidth = 3;
      ctx.strokeStyle = broken ? "#6b7080" : "#c8cedb";
      ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.42, 0, Math.PI * 1.05, Math.PI * (broken ? 1.75 : 1.95)); ctx.stroke();
      ctx.lineWidth = 1;
      ctx.strokeStyle = broken ? "#4d5160" : "#8a92a6";
      ctx.beginPath(); ctx.moveTo(-r * 0.6, -r * 0.2); ctx.lineTo(0, -r * 0.95); ctx.lineTo(r * 0.6, -r * 0.2); ctx.stroke();
      px(-1, -r - 1, 3, 3, broken ? "#3a3d48" : "#e8ecf5");                         // feed horn
      if (!broken) { px(0, -r - 2, 1, 1, Math.sin(t * 6) > 0 ? "#7dffb0" : "#1f5a3a"); }
      if (broken) {                                                                   // crack line
        ctx.strokeStyle = "#1a1c22"; ctx.beginPath(); ctx.moveTo(-r * 0.2, -r * 0.4); ctx.lineTo(-r * 0.05, -r * 0.15); ctx.lineTo(-r * 0.3, 0); ctx.stroke();
      }
      ctx.restore();
    }

    function spark(x, y) {
      for (let i = 0; i < 4; i++) {
        sparks.push({ x: x, y: y, vx: (rnd() - 0.5) * 1.2, vy: -rnd() * 1.2, life: 0, max: 14 + rnd() * 10 });
      }
    }

    let frame = 0, raf = 0;
    function draw() {
      if (gone(canvas)) { cancelAnimationFrame(raf); return; }
      const t = frame / 60;
      sky(t);

      // incoming channel 9 pulses: rings travelling in from the upper left toward dish A
      if (!reduce && frame % 90 === 0) { pulses.push({ r: 70, a: 0.6 }); }
      const dax = 48, day = 84;
      pulses.forEach(function (p) {
        p.r -= 0.6; p.a = Math.max(0, p.a - 0.004);
        ctx.strokeStyle = "rgba(120,255,170," + p.a + ")";
        ctx.beginPath(); ctx.arc(dax - 6, day - 10, Math.max(1, p.r), Math.PI * 1.05, Math.PI * 1.55); ctx.stroke();
      });
      pulses = pulses.filter(function (p) { return p.r > 4; });

      hull();
      // Dish A on its pedestal, sweeping slowly
      px(dax - 2, day, 5, HULL - day, "#6b7285"); px(dax - 8, HULL - 4, 17, 4, "#3a3f4d");
      dish(dax, day, 20, -0.55 + Math.sin(t * 0.25) * 0.18, false, t);

      // Mast 1 (intact) with whips and beacon
      lattice(92, 40, HULL, 6);
      px(95, 26, 1, 14, "#b6bccb"); beacon(95, 25, t, 0);
      px(86, 52, 18, 1, "#8a92a6"); px(86, 52, 1, 8, "#8a92a6"); px(103, 52, 1, 8, "#8a92a6");

      // Mast 2 (severed): stump, plus the top half hanging down by a cable
      lattice(130, 74, HULL, 6);
      px(129, 72, 9, 2, "#3a3d48");                                                      // jagged break
      ctx.strokeStyle = "#3d4150"; ctx.beginPath(); ctx.moveTo(133, 74); ctx.quadraticCurveTo(140, 92, 146, 96); ctx.stroke();
      ctx.save(); ctx.translate(146, 96); ctx.rotate(1.9 + Math.sin(t * 0.7) * 0.05);       // dangling section swaying
      ctx.strokeStyle = "#6b7285"; ctx.strokeRect(0, -3, 22, 6);
      ctx.beginPath(); for (let k = 0; k < 22; k += 5) { ctx.moveTo(k, -3); ctx.lineTo(k + 5, 3); } ctx.stroke();
      ctx.restore();
      if (!reduce && rnd() < 0.05) { spark(134, 73); }

      // Dish B (cracked, slumped on its mount)
      px(182, 92, 4, HULL - 92, "#4d5363"); px(176, HULL - 4, 16, 4, "#2f333f");
      dish(184, 92, 16, 0.9, true, t);
      if (!reduce && rnd() < 0.025) { spark(188, 86); }

      // Mast 3 (short, intact) with a beacon
      lattice(232, 70, HULL, 5);
      px(234, 58, 1, 12, "#b6bccb"); beacon(234, 57, t, 1.4);

      // sparks
      sparks.forEach(function (sp) { sp.life++; sp.x += sp.vx; sp.y += sp.vy; sp.vy += 0.05;
        px(sp.x, sp.y, 1, 1, "rgba(255," + (200 - sp.life * 6) + ",80," + (1 - sp.life / sp.max) + ")"); });
      sparks = sparks.filter(function (sp) { return sp.life < sp.max; });

      // a piece of debris tumbling past
      const dx = (t * 6) % (W + 40) - 20, dy = 60 + Math.sin(t * 0.4) * 6;
      ctx.save(); ctx.translate(dx, dy); ctx.rotate(t * 0.8); px(-3, -1, 6, 2, "#6b7080"); px(-1, -3, 2, 6, "#4d5160"); ctx.restore();

      ctx.font = "6px \"IBM Plex Mono\", monospace";
      ctx.fillStyle = "rgba(120,255,170,0.75)"; ctx.fillText("CH.9", 8, 22);
      frame++;
      if (!reduce) { raf = requestAnimationFrame(draw); }
    }
    draw();
    return wrap;
  }

  window.ShipAreas = {
    bridge: bridge,
    reactor: reactor,
    deck4: deck4,
    cargo: cargoBay,
    engines: engines,
    life: lifeSupport,
    vox: voxArray
  };
})();
