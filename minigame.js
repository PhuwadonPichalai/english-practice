// WordUp — มินิเกมคริสต์มาส "เก็บของขวัญ"
// โจทย์เป็นคำไทย ของขวัญที่ตกลงมาเขียนคำอังกฤษ รับกล่องที่ความหมายตรงกัน หลบกล่องที่ผิด
// app.js เรียก WUMiniGame.start(rootEl, opts) แล้วได้ { destroy } กลับไป
(function () {
  "use strict";

  const GIFT_COLORS = [["#e63946", "#f4c430"], ["#2a9d5c", "#ffffff"], ["#3d7bd9", "#ffffff"], ["#8f5bd6", "#f4c430"], ["#f08a24", "#ffffff"]];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  function start(root, opts) {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const sfx = opts.sfx || {};
    const pool = opts.words;
    root.innerHTML = `
      <section class="mg" aria-label="มินิเกมเก็บของขวัญ">
        <div class="mg-top">
          <button class="back" id="mgQuit" aria-label="ออกจากเกม"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
          <div class="mg-prompt" aria-live="polite"><span>รับของขวัญที่แปลว่า</span><b id="mgTarget">…</b></div>
          <div class="mg-stats">
            <span class="mg-score" title="คะแนน"><b id="mgScore">0</b><small>คะแนน</small></span>
            <span class="mg-hearts" id="mgHearts" aria-label="หัวใจ"></span>
          </div>
        </div>
        <div class="mg-stage" id="mgStage">
          <canvas></canvas>
          <div class="mg-combo" id="mgCombo"></div>
          <div class="mg-over" id="mgOver" hidden></div>
        </div>
        <p class="mg-hint">คอม: ปุ่ม ← → หรือ A D · มือถือ: แตะหรือลากนิ้วบนจอ · ภารกิจวันนี้ <b id="mgMission"></b></p>
      </section>`;
    const stage = root.querySelector("#mgStage");
    const canvas = stage.querySelector("canvas");
    const g = canvas.getContext("2d");
    const $ = (id) => root.querySelector(id);

    let W = 0, H = 0, dpr = 1, S = 4, groundY = 0;
    const st = {
      score: 0, hearts: 3, combo: 0, caught: 0, wrong: 0, words: [], target: null,
      gifts: [], fx: [], flakes: [], shake: 0, spawnT: 0, sinceCorrect: 0,
      phase: "count", countT: 2.4, pauseT: 0, over: false,
      px: 0, pvx: 0, ptarget: null, dir: 1, frame: 0, ft: 0, keys: { l: false, r: false },
    };

    function layout() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = stage.clientWidth; H = stage.clientHeight;
      S = W < 520 ? 3 : 4;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      canvas.style.width = W + "px"; canvas.style.height = H + "px";
      groundY = H - S * 7;
      if (!st.px) st.px = W / 2 - 8 * S;
      st.px = clampX(st.px);
      if (!st.flakes.length) st.flakes = Array.from({ length: Math.round(W * H / 9000) }, () => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.6 + .6, s: Math.random() * 20 + 15 }));
    }
    const pw = () => 16 * S, ph = () => 22 * S;
    const clampX = (x) => Math.max(4, Math.min(W - pw() - 4, x));
    const fontPx = () => (W < 520 ? 15 : 17);

    function hearts() {
      $("#mgHearts").innerHTML = [0, 1, 2].map((i) => `<i class="${i < st.hearts ? "" : "lost"}"></i>`).join("");
      $("#mgHearts").setAttribute("aria-label", `เหลือหัวใจ ${st.hearts} ดวง`);
    }
    function newTarget() {
      const prev = st.target;
      let t; do { t = pool[Math.floor(Math.random() * pool.length)]; } while (pool.length > 1 && prev && t.word === prev.word);
      st.target = t;
      const el = $("#mgTarget"); el.textContent = t.thai;
      el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop");
      st.sinceCorrect = 0;
    }
    function giftFor(word, correct) {
      g.font = `700 ${fontPx()}px Anuphan, system-ui, sans-serif`;
      const w = Math.max(S * 18, Math.ceil(g.measureText(word).width) + S * 10);
      const h = S * 13;
      let x = 0;
      for (let tries = 0; tries < 8; tries++) {
        x = S * 2 + Math.random() * (W - w - S * 4);
        if (!st.gifts.some((o) => o.y < h * 2.2 && Math.abs(o.x + o.w / 2 - (x + w / 2)) < (o.w + w) / 2 + S * 3)) break;
      }
      const speed = (165 + Math.min(st.caught, 40) * 6) * (H / 520) * (0.9 + Math.random() * 0.2);
      return { word, correct, x, y: -h - S * 4, w, h, vy: speed, col: GIFT_COLORS[Math.floor(Math.random() * GIFT_COLORS.length)], wob: Math.random() * 6 };
    }
    function spawn() {
      const onScreenCorrect = st.gifts.some((o) => o.correct);
      const forceCorrect = !onScreenCorrect && st.sinceCorrect >= 1;
      const wantCorrect = forceCorrect || (!onScreenCorrect && Math.random() < 0.45);
      let word;
      if (wantCorrect) { word = st.target.word; st.sinceCorrect = 0; }
      else {
        const used = new Set(st.gifts.map((o) => o.word).concat(st.target.word));
        const cand = pool.filter((p) => !used.has(p.word));
        word = (cand.length ? cand[Math.floor(Math.random() * cand.length)] : pool[0]).word;
        st.sinceCorrect++;
      }
      st.gifts.push(giftFor(word, word === st.target.word));
    }
    function floatText(text, x, y, col) { st.fx.push({ type: "text", text, x, y, t: 0, life: 1.1, col }); }
    function sparkle(x, y, cols) {
      for (let i = 0; i < 16; i++) { const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 160; st.fx.push({ type: "p", x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, t: 0, life: .7 + Math.random() * .4, col: cols[i % cols.length] }); }
    }
    function poofAll() { st.gifts.forEach((o) => sparkle(o.x + o.w / 2, o.y + o.h / 2, ["#ffffff", "#cfe0ff"])); st.gifts = []; }
    function showCombo() {
      const el = $("#mgCombo");
      if (st.combo >= 3) { el.textContent = `คอมโบ x${st.combo}`; el.classList.remove("show"); void el.offsetWidth; el.classList.add("show"); }
    }

    function catchGift(o) {
      const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
      if (o.correct) {
        st.combo++; st.caught++;
        const mult = 1 + Math.floor(st.combo / 3);
        const pts = 10 * mult;
        st.score += pts;
        if (!st.words.some((w) => w.word === st.target.word)) st.words.push(st.target);
        floatText(`+${pts}`, cx, cy, "#ffe45c");
        sparkle(cx, cy, ["#ffe45c", "#ff8fa3", "#7cc4ff", "#7fdca4"]);
        sfx.ok && sfx.ok(st.combo);
        if (st.combo >= 3 && st.combo % 3 === 0) { sfx.combo && sfx.combo(st.combo); }
        showCombo();
        $("#mgScore").textContent = st.score;
        st.gifts = st.gifts.filter((x) => x !== o);
        poofAll();
        st.pauseT = 0.4;
        st.spawnT = 0.1;
        newTarget();
        if (opts.missionGoal) $("#mgMission").textContent = st.caught + (opts.missionBase || 0) >= opts.missionGoal ? "สำเร็จแล้ว!" : `${st.caught + (opts.missionBase || 0)}/${opts.missionGoal} กล่อง`;
      } else {
        st.hearts--; st.combo = 0; st.wrong++;
        st.shake = 0.35;
        const p = pool.find((x) => x.word === o.word);
        floatText(`${o.word} = ${p ? p.thai : "?"}`, cx, cy, "#ff8a8a");
        sparkle(cx, cy, ["#ff6b6b", "#ffffff"]);
        sfx.bad && sfx.bad();
        st.gifts = st.gifts.filter((x) => x !== o);
        hearts();
        if (st.hearts <= 0) end();
      }
    }

    function end() {
      if (st.over) return;
      st.over = true; st.phase = "over";
      const res = opts.onEnd ? opts.onEnd({ score: st.score, caught: st.caught, wrong: st.wrong, words: st.words }) : {};
      const over = $("#mgOver");
      over.hidden = false;
      over.innerHTML = `
        <div class="mg-card">
          <p class="mg-k">จบเกม</p>
          <div class="mg-big"><b>${st.score}</b><span>คะแนน${res.isBest ? ` <em class="mg-best">สถิติใหม่!</em>` : res.best != null ? ` · สูงสุด ${res.best}` : ""}</span></div>
          <div class="mg-row"><span>รับถูก <b>${st.caught}</b> กล่อง</span><span>รับผิด <b>${st.wrong}</b></span>${res.xp ? `<span>ได้ <b>+${res.xp}</b> XP</span>` : ""}</div>
          ${res.missionGoal ? `<div class="mg-mission ${res.missionDone ? "done" : ""}">
            <div><b>ภารกิจวันนี้</b><span>${res.missionDone ? "สำเร็จแล้ว!" : `รับของขวัญถูก ${res.missionCount}/${res.missionGoal} กล่อง`}</span></div>
            <span class="xpbar big"><span style="width:${Math.min(100, (res.missionCount / res.missionGoal) * 100)}%"></span></span>
          </div>` : ""}
          ${(res.unlocked || []).map((u) => `<div class="mg-unlock"><span>ปลดล็อกแล้ว</span><b>${esc(u)}</b><small>ใส่ได้ที่การ์ดตัวละครหน้าแรก</small></div>`).join("")}
          ${st.words.length ? `<details class="mg-words"><summary>คำที่รับได้รอบนี้ (${st.words.length})</summary><ul>${st.words.map((w) => `<li><b>${esc(w.word)}</b> ${esc(w.thai)}</li>`).join("")}</ul></details>` : ""}
          <div class="mg-actions"><button class="btn ghost" id="mgHome">กลับหน้าแรก</button><button class="btn big-start" id="mgAgain">เล่นอีกครั้ง</button></div>
        </div>`;
      over.querySelector("#mgAgain").addEventListener("click", () => opts.onAgain && opts.onAgain());
      over.querySelector("#mgHome").addEventListener("click", () => opts.onQuit && opts.onQuit());
      over.querySelector("#mgAgain").focus({ preventScroll: true });
      if ((res.unlocked || []).length || res.isBest) { sfx.win && sfx.win(); } else { sfx.done && sfx.done(); }
    }

    // ---------- drawing ----------
    function drawScene(dt) {
      const sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, "#0c1a36"); sky.addColorStop(1, "#24457a");
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      // ดาว
      g.fillStyle = "rgba(255,255,255,.7)";
      for (let i = 0; i < 26; i++) g.fillRect(((i * 131) % W) | 0, ((i * 71) % (H * 0.5)) | 0, i % 4 ? 2 : 3, i % 4 ? 2 : 3);
      // หิมะตกเบาๆ
      g.fillStyle = "rgba(255,255,255,.55)";
      for (const f of st.flakes) {
        if (!reduce) { f.y += f.s * dt; f.x += Math.sin(f.y / 30) * 0.3; if (f.y > H) { f.y = -4; f.x = Math.random() * W; } }
        g.fillRect(f.x | 0, f.y | 0, f.r * 2, f.r * 2);
      }
      // บ้านเงาๆ ไกลๆ
      g.fillStyle = "#1a3260";
      for (let x = -S * 4, i = 0; x < W; x += S * 26, i++) {
        const bw = S * (14 + (i % 3) * 3), bh = S * (10 + (i % 4) * 3);
        g.fillRect(x, groundY - bh, bw, bh);
        g.beginPath(); g.moveTo(x - S, groundY - bh); g.lineTo(x + bw / 2, groundY - bh - S * 6); g.lineTo(x + bw + S, groundY - bh); g.fill();
        g.fillStyle = "#f7d774"; g.fillRect(x + S * 3, groundY - bh + S * 3, S * 3, S * 3); g.fillRect(x + bw - S * 6, groundY - bh + S * 3, S * 3, S * 3);
        g.fillStyle = "#1a3260";
      }
      // พื้นหิมะ
      g.fillStyle = "#c7d8ee"; g.fillRect(0, groundY, W, H - groundY);
      g.fillStyle = "#ffffff"; g.fillRect(0, groundY, W, S * 2);
      g.fillStyle = "#e3edf9"; for (let x = 0; x < W; x += S * 6) g.fillRect(x, groundY + S * 2, S * 3, S);
    }
    function drawGift(o) {
      const { x, w, h } = o; const y = o.y;
      const [c1, c2] = o.col;
      const s = S;
      // เงาเข้ม/ขอบ
      g.fillStyle = "#1c1e22"; g.fillRect(x - s, y - s, w + s * 2, h + s * 2);
      g.fillStyle = c1; g.fillRect(x, y, w, h);
      g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(x, y, w, s);
      g.fillStyle = "rgba(0,0,0,.18)"; g.fillRect(x, y + h - s, w, s);
      // ริบบิ้น
      g.fillStyle = c2; g.fillRect(x + w / 2 - s, y, s * 2, h);
      // โบว์
      g.fillStyle = "#1c1e22"; g.fillRect(x + w / 2 - s * 4, y - s * 4, s * 8, s * 4);
      g.fillStyle = c2; g.fillRect(x + w / 2 - s * 3, y - s * 3, s * 2, s * 2); g.fillRect(x + w / 2 + s, y - s * 3, s * 2, s * 2); g.fillRect(x + w / 2 - s, y - s * 2, s * 2, s * 2);
      // ป้ายคำ
      const fs = fontPx();
      g.font = `700 ${fs}px Anuphan, system-ui, sans-serif`;
      g.textAlign = "center"; g.textBaseline = "middle";
      const tw = g.measureText(o.word).width + s * 4;
      g.fillStyle = "#fffdf5"; g.fillRect(Math.round(x + w / 2 - tw / 2), Math.round(y + h / 2 - fs * 0.72), Math.round(tw), Math.round(fs * 1.44));
      g.fillStyle = "#1c1e22"; g.fillText(o.word, x + w / 2, y + h / 2 + 1);
    }
    function drawPlayer(now) {
      const moving = Math.abs(st.pvx) > 20;
      const pose = moving ? ["w1", "idle", "w2", "idle"][st.frame % 4] : "idle";
      const spr = window.WUPlayer.sprite(pose, { color: opts.color, hat: true, outfit: opts.outfit, up: true, blink: false, kind: opts.kind });
      const x = Math.round(st.px), y = Math.round(groundY - ph() + S + (moving && pose !== "idle" ? S : 0));
      g.fillStyle = "rgba(0,0,0,.22)"; g.fillRect(x + S * 2, groundY - S, pw() - S * 4, S);
      g.imageSmoothingEnabled = false;
      g.save();
      if (st.dir < 0) { g.translate(x + pw(), y); g.scale(-1, 1); g.drawImage(spr, 0, 0, pw(), ph()); } else g.drawImage(spr, x, y, pw(), ph());
      g.restore();
      // ตะกร้าที่ชูไว้เหนือหัว (กว้างด้านบน แคบลงด้านล่าง ลายสาน)
      const bx = x - S, by = y - S * 4, bw = pw() + S * 2;
      for (let r = 0; r < 4; r++) {
        const inset = r * S;
        g.fillStyle = "#1c1e22"; g.fillRect(bx + inset - S, by + r * S, bw - inset * 2 + S * 2, S + (r === 3 ? S : 0));
        g.fillStyle = r === 0 ? "#e0a868" : "#b7793f"; g.fillRect(bx + inset, by + r * S, bw - inset * 2, S);
        if (r > 0) { g.fillStyle = "#8a5a2c"; for (let k = bx + inset + ((r % 2) * S); k < bx + bw - inset; k += S * 2) g.fillRect(k, by + r * S, S, S); }
      }
    }
    function drawFx(dt) {
      st.fx = st.fx.filter((f) => (f.t += dt) < f.life);
      for (const f of st.fx) {
        const a = 1 - f.t / f.life;
        if (f.type === "p") {
          f.vy += 380 * dt; f.x += f.vx * dt; f.y += f.vy * dt;
          g.globalAlpha = a; g.fillStyle = f.col; g.fillRect(f.x | 0, f.y | 0, S, S);
        } else {
          g.globalAlpha = a; g.font = `800 ${fontPx() + 3}px Anuphan, system-ui, sans-serif`; g.textAlign = "center";
          g.lineWidth = 4; g.strokeStyle = "rgba(10,20,40,.85)"; const yy = f.y - f.t * 50;
          g.strokeText(f.text, f.x, yy); g.fillStyle = f.col; g.fillText(f.text, f.x, yy);
        }
        g.globalAlpha = 1;
      }
    }
    function drawCount() {
      const n = Math.ceil(st.countT - 0.6);
      const txt = n > 0 ? String(n) : "เริ่ม!";
      g.fillStyle = "rgba(8,16,34,.35)"; g.fillRect(0, 0, W, H);
      g.font = `800 ${W < 520 ? 56 : 80}px Anuphan, system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
      g.lineWidth = 8; g.strokeStyle = "#0c1a36"; g.strokeText(txt, W / 2, H * 0.42); g.fillStyle = "#ffe45c"; g.fillText(txt, W / 2, H * 0.42);
    }

    // ---------- loop ----------
    let raf = 0, last = performance.now(), lastCount = 99, paused = false;
    function tick(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!paused) update(dt);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      let ox = 0;
      if (st.shake > 0 && !reduce) { st.shake -= dt; ox = (Math.random() - .5) * 10 * (st.shake / .35); }
      g.translate(ox, 0);
      drawScene(paused ? 0 : dt);
      st.gifts.forEach(drawGift);
      drawPlayer(now);
      drawFx(paused ? 0 : dt);
      if (st.phase === "count") drawCount();
      raf = requestAnimationFrame(tick);
    }
    function update(dt) {
      if (st.phase === "count") {
        st.countT -= dt;
        const n = Math.ceil(st.countT - 0.6);
        if (n !== lastCount) { lastCount = n; if (n > 0) sfx.tick && sfx.tick(); else sfx.start && sfx.start(); }
        if (st.countT <= 0) st.phase = "play";
      }
      // ผู้เล่น
      const sp = 560 * (W / 900 + 0.4);
      let vx = 0;
      if (st.keys.l) vx -= sp;
      if (st.keys.r) vx += sp;
      if (vx === 0 && st.ptarget != null) {
        const d = st.ptarget - (st.px + pw() / 2);
        vx = Math.abs(d) < 3 ? 0 : Math.max(-sp, Math.min(sp, d * 9));
      }
      if (st.phase === "over") vx = 0;
      st.pvx = vx; st.px = clampX(st.px + vx * dt);
      if (vx) st.dir = vx > 0 ? 1 : -1;
      st.ft += dt; if (st.ft > 0.11) { st.ft = 0; st.frame++; }
      if (st.phase !== "play") return;
      if (st.pauseT > 0) { st.pauseT -= dt; return; }
      // ของขวัญ
      st.spawnT -= dt;
      const narrow = W < 520;
      const every = Math.max(0.45, 0.95 - st.caught * 0.02) * (narrow ? 1.45 : 1);
      const maxOn = narrow ? 3 : 5;
      if (st.spawnT <= 0 && st.gifts.length < maxOn) { spawn(); st.spawnT = every; }
      const catchTop = groundY - ph() - S * 2, catchL = st.px - S, catchR = st.px + pw() + S;
      for (const o of st.gifts.slice()) {
        o.y += o.vy * dt;
        const overlap = Math.min(o.x + o.w, catchR) - Math.max(o.x, catchL);
        if (o.y + o.h >= catchTop && o.y < catchTop + S * 10 && overlap >= Math.min(o.w, catchR - catchL) * 0.4) { catchGift(o); if (st.over) return; continue; }
        if (o.y > groundY) {
          st.gifts = st.gifts.filter((x) => x !== o);
          if (o.correct) { st.combo = 0; floatText("พลาด!", o.x + o.w / 2, groundY - S * 4, "#cfe0ff"); }
        }
      }
    }

    // ---------- input ----------
    const onKey = (e, down) => {
      if (["ArrowLeft", "a", "A"].includes(e.key)) { st.keys.l = down; st.ptarget = null; e.preventDefault(); }
      if (["ArrowRight", "d", "D"].includes(e.key)) { st.keys.r = down; st.ptarget = null; e.preventDefault(); }
      if (down && e.key === "Escape" && !st.over) opts.onQuit && opts.onQuit();
    };
    const kd = (e) => onKey(e, true), ku = (e) => onKey(e, false);
    addEventListener("keydown", kd); addEventListener("keyup", ku);
    const pointer = (e) => { if (st.over) return; const r = canvas.getBoundingClientRect(); st.ptarget = e.clientX - r.left; };
    canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); pointer(e); });
    canvas.addEventListener("pointermove", (e) => { if (e.buttons || e.pointerType === "mouse") pointer(e); });
    root.querySelector("#mgQuit").addEventListener("click", () => opts.onQuit && opts.onQuit());
    const onVis = () => { paused = document.hidden; last = performance.now(); };
    document.addEventListener("visibilitychange", onVis);
    const ro = new ResizeObserver(layout); ro.observe(stage);

    layout(); hearts(); newTarget();
    if (opts.mission) $("#mgMission").textContent = opts.mission;
    raf = requestAnimationFrame(tick);

    return {
      destroy() { cancelAnimationFrame(raf); removeEventListener("keydown", kd); removeEventListener("keyup", ku); document.removeEventListener("visibilitychange", onVis); ro.disconnect(); },
      _state: st,
    };
  }

  window.WUMiniGame = { start };
})();
