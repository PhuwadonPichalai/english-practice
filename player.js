// WordUp — การ์ดตัวละครผู้เล่นแบบ pixel art ที่เดินไปมาได้
// app.js เรียก WUPlayer.mount(el, getState) และได้ { destroy, celebrate, say } กลับไป
(function () {
  "use strict";

  // ---------- sprite (16 x 22 pixels) ----------
  // ทรงแบบแรก (เด็กใส่ฮู้ดดี้) เพิ่มเงาผม เงาหน้า เงาเสื้อ
  // แถว 0-2 ว่างไว้ให้หมวก, 3-13 หัว, 14-19 ตัว, 20-21 ขา
  const r = (l, inner, rr) => l + inner + rr;
  const HEAD = [
    "....oooooooo....",
    r("...o", "hhHHhhhh", "o..."),
    r("..o", "hHHhhhhhhd", "o.."),
    r("..o", "hhhhhhhhdd", "o.."),
    r("..o", "hhsshhhssd", "o.."),
    r("..o", "hsssssssst", "o.."),
    r("..o", "ssssssssst", "o.."),
    r("..o", "sssEsssEst", "o.."),
    r("..o", "sssEsssEst", "o.."),
    r("..o", "skkssmskkt", "o.."),
    r("...o", "ssssssst", "o..."),
  ];
  const BODY = [
    r("...o", "CwccccwC", "o..."),
    r("..o", "ccwccccwcC", "o.."),
    r(".o", "cccccccccccC", "o."),
    r(".o", "sccCCCCCCcCs", "o."),
    r("..o", "CCCCCCCCCC", "o.."),
    r("..o", "pppppppppP", "o.."),
  ];
  // แขนชูขึ้น (ตอนดีใจ/กระโดด)
  const BODY_UP = [
    "so.oCwccccwCo.os",
    r("oco", "ccwccccwcC", "oCo"),
    r(".o", "cccccccccccC", "o."),
    r(".o", "cccCCCCCCcCc", "o."),
    r("..o", "CCCCCCCCCC", "o.."),
    r("..o", "pppppppppP", "o.."),
  ];
  const LEGS = {
    idle: ["...oppo..oPPo...", "...obbbo.obbbo.."],
    w1: ["..oppo....oPPo..", ".obbbo....obbbo."],
    w2: ["....opppPPPo....", "....obbbbbbo...."],
  };
  // ตัวละครผู้หญิง: ผมยาวประบ่า กิ๊บสีชมพู ขนตา กระโปรง
  const G_HEAD = [
    "....oooooooo....",
    r("...o", "hhHHhhhh", "o..."),
    r("..o", "hHHhhhhhhd", "o.."),
    r(".o", "hhhhhhhhhqqd", "o."),
    r(".o", "hhhsshhhsshd", "o."),
    r(".oh", "ssssssssst", "do."),
    r(".oh", "ssssssssst", "do."),
    r(".oh", "ssEEssEEst", "do."),
    r(".oh", "sssEsssEst", "do."),
    r(".oh", "skkssmskkt", "do."),
    ".ohhosssssssodo.",
  ];
  const G_BODY = [
    ".ohoCwccccwCodo.",
    r(".oh", "ccwccccwcC", "do."),
    r(".o", "cccccccccccC", "o."),
    r(".o", "sccCCCCCCcCs", "o."),
    r("..o", "CCCCCCCCCC", "o.."),
    r(".o", "pPppPppPppPP", "o."),
  ];
  const G_BODY_UP = [
    "so.oCwccccwCo.os",
    r("oco", "ccwccccwcC", "oCo"),
    r(".o", "cccccccccccC", "o."),
    r(".o", "cccCCCCCCcCc", "o."),
    r("..o", "CCCCCCCCCC", "o.."),
    r(".o", "pPppPppPppPP", "o."),
  ];
  const G_LEGS = {
    idle: ["....oLo..oLo....", "...obbo..obbo..."],
    w1: ["...oLo....oLo...", "..obbo....obbo.."],
    w2: [".....oLLLo......", ".....obbbbo....."],
  };
  const HAT = [
    ".......oooo.....",
    ".....ooRRRRoo...",
    "....oRRRRRRRRo..",
    "...oRRRRRRRRRRoo",
    "..oRRRRRRRRRRoWW",
    "..oWWWWWWWWWWoWW",
    "..oWWWWWWWWWWo..",
  ];
  // ชุดแต่งตัว (วาดทับ) — แถวที่ 0-2 คือที่ว่างเหนือหัว, หัวเริ่มแถว 3, ตัวเริ่มแถว 14
  const ANTLERS = [
    ".A.A........A.A.",
    "..AA........AA..",
    "...AA......AA...",
    "....A......A....",
  ];
  const SW = 16, SH = 3 + HEAD.length + BODY.length + 2; // 22

  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    const f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  }
  function palette(color) {
    return { o: "#2e2a35", h: "#5e3a22", H: "#86562f", d: "#45291a", s: "#f8cfa8", t: "#e8b48a", k: "#f4a3a3", m: "#c25b5b", E: "#2b2a33", e: "#2b2a33", P: "#2f3c59", q: "#ff6fa3", L: "#3a3550",
      c: color, C: shade(color, 0.8), w: "#f0f0f0", p: "#3a4a6b", b: "#fafafa", R: "#de323c", W: "#fafafa", A: "#8a5a32", n: "#e8343f", G: "#2a9d5c", K: "#2b2a33", Y: "#f4c430" };
  }
  const cache = new Map();
  function sprite(pose, opt) {
    const outfit = opt.outfit || "";
    const girl = opt.kind === "girl";
    const key = [pose, opt.color, opt.hat, opt.blink, opt.up, outfit, girl].join("|");
    if (cache.has(key)) return cache.get(key);
    const rows = [".".repeat(16), ".".repeat(16), ".".repeat(16),
      ...(girl ? G_HEAD : HEAD), ...(girl ? (opt.up ? G_BODY_UP : G_BODY) : (opt.up ? BODY_UP : BODY)), ...(girl ? G_LEGS : LEGS)[pose]].map((x) => x.split(""));
    if (opt.blink) for (let x = 0; x < 16; x++) { if (rows[10][x] === "E") rows[10][x] = "s"; if (rows[11][x] === "E") rows[11][x] = "o"; }
    const hat = (opt.hat || outfit === "santa") && outfit !== "antlers";
    if (hat) HAT.forEach((hr, y) => hr.split("").forEach((ch, x) => { if (ch !== ".") rows[y][x] = ch; }));
    if (outfit === "antlers") {
      ANTLERS.forEach((ar, y) => ar.split("").forEach((ch, x) => { if (ch !== ".") rows[y][x] = ch; }));
      rows[11][8] = "n"; // จมูกแดงแบบรูดอล์ฟ
    }
    if (outfit === "scarf" || outfit === "santa") {
      const sc = outfit === "santa" ? ["W", "W"] : ["R", "G"];
      for (let x = 4; x <= 11; x++) rows[14][x] = x % 2 ? sc[0] : sc[1];
      if (outfit === "scarf") { rows[15][10] = "R"; rows[16][10] = "G"; rows[16][11] = "R"; }
    }
    if (outfit === "santa") {
      for (let y = 14; y <= 19; y++) for (let x = 0; x < 16; x++) if (rows[y][x] === "w") rows[y][x] = "c";
      for (let x = 3; x <= 12; x++) if (rows[18][x] !== "o" && rows[18][x] !== ".") rows[18][x] = "K";
      rows[18][7] = "Y"; rows[18][8] = "Y";
    }
    const P = palette(outfit === "santa" ? "#de323c" : opt.color);
    const c = document.createElement("canvas"); c.width = SW; c.height = SH;
    const g = c.getContext("2d");
    rows.forEach((row, y) => row.forEach((ch, x) => { if (ch !== ".") { g.fillStyle = P[ch]; g.fillRect(x, y, 1, 1); } }));
    cache.set(key, c);
    return c;
  }

  // ---------- scenery ----------
  function drawBackground(g, W, H, px, st) {
    const dark = st.dark;
    const sky = g.createLinearGradient(0, 0, 0, H);
    if (dark) { sky.addColorStop(0, "#0d1730"); sky.addColorStop(1, "#1e3158"); }
    else { sky.addColorStop(0, "#bfe0ff"); sky.addColorStop(1, "#e9f5ff"); }
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    const groundY = H - px * 6;
    // ดาว หรือ ดวงอาทิตย์/ดวงจันทร์
    if (dark) {
      g.fillStyle = "rgba(255,255,255,.85)";
      for (let i = 0; i < W / 40; i++) { const x = (i * 97) % W, y = (i * 53) % (groundY - px * 12); g.fillRect(Math.round(x / px) * px, Math.round(y / px) * px + px, px * (i % 5 ? 1 : 2) / 2 + px / 2, px * (i % 5 ? 1 : 2) / 2 + px / 2); }
      pixelCircle(g, W - px * 14, px * 7, 4, px, "#fdf3cf");
    } else {
      pixelCircle(g, W - px * 14, px * 7, 4, px, "#ffd75e");
    }
    // เนินไกลๆ
    g.fillStyle = dark ? "#22385f" : "#cfe6f7";
    for (let x = 0; x < W; x += px) {
      const h = Math.round((Math.sin(x / 90) * 4 + Math.sin(x / 37) * 2 + 9) ) * px;
      g.fillRect(x, groundY - h, px, h);
    }
    // พื้น: หิมะช่วงคริสต์มาส ไม่งั้นเป็นหญ้า
    const top = st.xmas ? (dark ? "#e8f0ff" : "#ffffff") : (dark ? "#3f8f5a" : "#6cc77f");
    const top2 = st.xmas ? (dark ? "#b9cbe8" : "#dbe9f7") : (dark ? "#2f7047" : "#55b06a");
    const soil = st.xmas ? (dark ? "#8ea3c4" : "#c3d6ea") : (dark ? "#5b4632" : "#a9825c");
    g.fillStyle = soil; g.fillRect(0, groundY, W, H - groundY);
    g.fillStyle = top; g.fillRect(0, groundY, W, px * 2);
    g.fillStyle = top2;
    for (let x = 0; x < W; x += px * 2) if ((x / px) % 6 < 2) g.fillRect(x, groundY + px * 2, px, px);
    g.fillStyle = "rgba(0,0,0,.08)";
    for (let x = px * 3; x < W; x += px * 11) g.fillRect(x, groundY + px * 4, px * 2, px);
    // ต้นไม้ / ต้นคริสต์มาส ด้านซ้าย
    if (st.xmas) xmasTree(g, px * 6, groundY, px, dark); else bush(g, px * 6, groundY, px, dark);
    // ดอกไม้เล็กๆ หรือ กล่องของขวัญ
    if (st.xmas) { gift(g, W - px * 30, groundY, px, "#e63946", "#f4c430"); gift(g, W - px * 24, groundY, px, "#2a9d5c", "#ffffff", true); }
    else { flower(g, W - px * 30, groundY, px, "#ff8fa3"); flower(g, W - px * 25, groundY, px, "#ffe45c"); flower(g, W - px * 41, groundY, px, "#c9a7ff"); }
    return groundY;
  }
  function pixelCircle(g, cx, cy, rad, px, col) {
    g.fillStyle = col;
    for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) if (x * x + y * y <= rad * rad + rad * 0.6) g.fillRect(Math.round(cx / px) * px + x * px, Math.round(cy / px) * px + y * px, px, px);
  }
  function xmasTree(g, x, gy, px, dark) {
    const rows = [1, 3, 3, 5, 5, 7, 7, 9, 9, 11];
    g.fillStyle = "#7a4a2a"; g.fillRect(x + px * 4, gy - px * 2, px * 3, px * 2);
    rows.forEach((w, i) => {
      g.fillStyle = i % 2 ? "#1f7a46" : "#2a9d5c";
      g.fillRect(x + px * (5.5 - w / 2 | 0), gy - px * (2 + rows.length - i), px * w, px);
    });
    g.fillStyle = "#f4c430"; g.fillRect(x + px * 5, gy - px * 13, px, px);
    const lights = [[4, 9], [7, 7], [3, 6], [8, 4], [5, 4], [2, 3], [6, 2]];
    lights.forEach(([lx, ly], i) => { g.fillStyle = ["#e63946", "#7cc4ff", "#f4c430"][i % 3]; g.fillRect(x + px * lx, gy - px * (2 + ly), px, px); });
  }
  function bush(g, x, gy, px, dark) {
    g.fillStyle = "#7a4a2a"; g.fillRect(x + px * 4, gy - px * 3, px * 2, px * 3);
    g.fillStyle = dark ? "#2e6e45" : "#4caf6a";
    [[2, 3, 6], [1, 4, 8], [1, 5, 8], [2, 6, 6], [3, 7, 4]].forEach(([dx, dy, w]) => g.fillRect(x + px * dx, gy - px * dy - px * 2, px * w, px));
    g.fillStyle = dark ? "#3c8a57" : "#6cc77f"; g.fillRect(x + px * 3, gy - px * 8, px * 2, px);
  }
  function gift(g, x, gy, px, a, b, small) {
    const w = small ? 4 : 5, h = small ? 3 : 4;
    g.fillStyle = a; g.fillRect(x, gy - px * h, px * w, px * h);
    g.fillStyle = b; g.fillRect(x + px * (w >> 1), gy - px * h, px, px * h); g.fillRect(x, gy - px * (h - 1), px * w, px);
    g.fillRect(x + px * ((w >> 1) - 1), gy - px * (h + 1), px, px); g.fillRect(x + px * ((w >> 1) + 1), gy - px * (h + 1), px, px);
  }
  function flower(g, x, gy, px, col) {
    g.fillStyle = "#3f8f5a"; g.fillRect(x + px, gy - px * 2, px, px * 2);
    g.fillStyle = col; g.fillRect(x, gy - px * 3, px * 3, px); g.fillRect(x + px, gy - px * 4, px, px * 3 - px * 1);
    g.fillStyle = "#fff7c2"; g.fillRect(x + px, gy - px * 3, px, px);
  }

  // ---------- mount ----------
  function mount(root, getState) {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const stage = root.querySelector(".pc-stage");
    const canvas = stage.querySelector("canvas");
    const bubble = stage.querySelector(".pc-bubble");
    const g = canvas.getContext("2d");
    let W = 0, H = 0, px = 4, dpr = 1, bg = null, groundY = 0, st = getState();

    const me = { x: 0, y: 0, vy: 0, dir: 1, state: "idle", until: 0, target: 0, frame: 0, ft: 0, blinkUntil: 0, nextBlink: 0, celebrate: 0, lastAct: performance.now() };

    function layout() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = stage.clientWidth; H = stage.clientHeight;
      px = W < 520 ? 3 : W < 700 ? 4 : 5;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      canvas.style.width = W + "px"; canvas.style.height = H + "px";
      st = getState();
      bg = document.createElement("canvas"); bg.width = canvas.width; bg.height = canvas.height;
      const bgc = bg.getContext("2d"); bgc.scale(dpr, dpr); bgc.imageSmoothingEnabled = false;
      groundY = drawBackground(bgc, W, H, px, st);
      if (!me.x) me.x = Math.round(W * 0.42);
      me.x = Math.min(Math.max(me.x, minX()), maxX());
    }
    const minX = () => px * 18;
    const maxX = () => W - px * 22;
    const night = () => { const h = new Date().getHours(); return h >= 23 || h < 5; };

    function pickNext(now) {
      const roll = Math.random();
      if (night() && now - me.lastAct > 8000) { me.state = "sleep"; me.until = now + 30000; return; }
      if (roll < 0.55) {
        me.state = "walk";
        me.target = Math.round(minX() + Math.random() * (maxX() - minX()));
        me.dir = me.target > me.x ? 1 : -1;
      } else if (roll < 0.62) { jump(); }
      else { me.state = "idle"; me.until = now + 1500 + Math.random() * 3000; }
    }
    function jump() { if (me.y === 0) { me.vy = -px * 55; me.state = "jump"; } }
    function walkTo(x) {
      me.lastAct = performance.now();
      me.state = "walk"; me.target = Math.min(Math.max(Math.round(x), minX()), maxX()); me.dir = me.target > me.x ? 1 : -1;
    }

    let bubbleT = 0;
    function say(text, ms = 3600) {
      if (!text) return;
      bubble.textContent = text;
      bubble.classList.add("show");
      clearTimeout(bubbleT);
      bubbleT = setTimeout(() => bubble.classList.remove("show"), ms);
      placeBubble();
    }
    function placeBubble() {
      const cx = me.x + (SW * px) / 2;
      const bw = bubble.offsetWidth || 160;
      const left = Math.min(Math.max(cx - bw / 2, 8), W - bw - 8);
      bubble.style.left = left + "px";
      bubble.style.setProperty("--tail", (cx - left) + "px");
      const bh = bubble.offsetHeight || 36;
      let bottom = H - groundY + SH * px + 12 - me.y;
      bottom = Math.min(bottom, H - bh - 6);   // ไม่ให้ล้นขอบบน
      bubble.style.bottom = bottom + "px";
    }
    let msgI = Math.floor(Math.random() * 10);
    function nextMessage() { const m = getState().messages || []; return m.length ? m[(msgI++) % m.length] : ""; }

    function draw(now) {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.imageSmoothingEnabled = false;
      g.clearRect(0, 0, W, H);
      g.drawImage(bg, 0, 0, W, H);
      // เงา
      g.fillStyle = "rgba(0,0,0,.16)";
      const shw = Math.max(6, 10 - Math.abs(me.y) / (px * 2)) * px;
      g.fillRect(Math.round(me.x + (SW * px - shw) / 2), groundY - px, Math.round(shw), px);
      let pose = "idle";
      if (me.state === "walk") pose = ["w1", "idle", "w2", "idle"][me.frame % 4];
      if (me.state === "jump") pose = "w2";
      const blink = me.state === "sleep" || now < me.blinkUntil;
      const up = me.state === "jump" || now < me.celebrate;
      const spr = sprite(pose, { color: st.color, hat: st.xmas, blink, up, outfit: st.outfit, kind: st.kind });
      const bob = me.state === "walk" && pose !== "idle" ? px : 0;
      const sx = Math.round(me.x), sy = Math.round(groundY - SH * px + me.y + bob - px);
      g.save();
      if (me.dir < 0) { g.translate(sx + SW * px, sy); g.scale(-1, 1); g.drawImage(spr, 0, 0, SW * px, SH * px); }
      else g.drawImage(spr, sx, sy, SW * px, SH * px);
      g.restore();
      if (me.state === "sleep") {
        g.fillStyle = st.dark ? "#cfe0ff" : "#4a6a9a";
        g.font = `bold ${px * 4}px monospace`;
        const t = (now / 600) % 3;
        for (let i = 0; i < 3; i++) if (t > i) g.fillText("z", sx + SW * px + i * px * 3, sy + px * 4 - i * px * 4);
      }
      if (now < me.celebrate) {
        const cols = ["#ffe45c", "#ff8fa3", "#7cc4ff", "#7fdca4"];
        for (let i = 0; i < 8; i++) {
          const a = (now / 300 + i * 0.8), rr = px * (10 + (i % 3) * 3);
          g.fillStyle = cols[i % 4];
          g.fillRect(Math.round(sx + SW * px / 2 + Math.cos(a) * rr), Math.round(sy + px * 6 + Math.sin(a) * rr * 0.6), px, px);
        }
      }
    }

    let raf = 0, last = performance.now(), visible = true;
    function tick(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!reduce) {
        if (me.state === "walk") {
          const step = px * 11 * dt * 3.2;
          if (Math.abs(me.target - me.x) <= step) { me.x = me.target; me.state = "idle"; me.until = now + 1200 + Math.random() * 2500; }
          else me.x += Math.sign(me.target - me.x) * step;
          me.ft += dt; if (me.ft > 0.13) { me.ft = 0; me.frame++; }
        } else if (me.state === "jump") {
          me.vy += px * 260 * dt; me.y += me.vy * dt;
          if (me.y >= 0) { me.y = 0; me.vy = 0; me.state = "idle"; me.until = now + 900; }
        } else if (now > me.until) pickNext(now);
        if (me.state !== "sleep" && now > me.nextBlink) { me.blinkUntil = now + 140; me.nextBlink = now + 2200 + Math.random() * 3000; }
      }
      draw(now);
      if (bubble.classList.contains("show")) placeBubble();
      raf = requestAnimationFrame(tick);
    }
    function start() { if (!raf && visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick); } }
    function stop() { cancelAnimationFrame(raf); raf = 0; }

    canvas.addEventListener("pointerdown", (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left, y = e.clientY - rect.top;
      const hit = x > me.x - px * 2 && x < me.x + SW * px + px * 2 && y > groundY - SH * px + me.y - px * 4;
      me.lastAct = performance.now();
      if (me.state === "sleep") { me.state = "idle"; me.until = performance.now() + 800; say(getState().wakeLine || "ตื่นแล้ว!"); return; }
      if (hit || reduce) { jump(); say(nextMessage()); if (root._onPoke) root._onPoke(); }
      else walkTo(x - (SW * px) / 2);
    });

    const ro = new ResizeObserver(() => { layout(); if (reduce) draw(performance.now()); });
    ro.observe(stage);
    const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) start(); else stop(); });
    io.observe(stage);
    const onVis = () => { if (document.hidden) stop(); else start(); };
    document.addEventListener("visibilitychange", onVis);
    const mo = new MutationObserver(() => { st = getState(); layout(); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });

    layout();
    me.nextBlink = performance.now() + 1500;
    me.until = performance.now() + 900;
    start();
    if (reduce) draw(performance.now());
    const hello = setTimeout(() => say(getState().greeting || nextMessage(), 4200), 900);

    return {
      say,
      refresh() { st = getState(); layout(); },
      celebrate() { me.celebrate = performance.now() + 1800; jump(); },
      destroy() { stop(); clearTimeout(hello); clearTimeout(bubbleT); ro.disconnect(); io.disconnect(); mo.disconnect(); document.removeEventListener("visibilitychange", onVis); },
    };
  }

  window.WUPlayer = { mount, sprite, SW, SH };
})();
