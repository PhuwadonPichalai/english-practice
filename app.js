(function () {
  "use strict";

  // ---------------- config ----------------
  const LEVELS = [
    { id: "A1", name: "A1", desc: "เริ่มต้น" },
    { id: "A2", name: "A2", desc: "พื้นฐาน" },
    { id: "B1", name: "B1", desc: "กลาง" },
    { id: "B2", name: "B2", desc: "กลาง-สูง" },
    { id: "C1", name: "C1", desc: "สูง" },
    { id: "ALL", name: "ทุกระดับ", desc: "" },
  ];

  const MODES = [
    { id: "flash", icon: "", title: "แฟลชการ์ด", desc: "ดูคำศัพท์ พลิกดูความหมาย แล้วบอกว่าจำได้ไหม" },
    { id: "en2th", icon: "", title: "เลือกความหมาย", desc: "เห็นคำอังกฤษ เลือกความหมายภาษาไทยที่ถูก" },
    { id: "th2en", icon: "", title: "เลือกคำศัพท์", desc: "เห็นความหมายไทย เลือกคำภาษาอังกฤษที่ถูก" },
    { id: "spell", icon: "", title: "พิมพ์สะกดคำ", desc: "เห็นความหมายไทย พิมพ์คำภาษาอังกฤษให้ถูก" },
    { id: "listen", icon: "", title: "ฟังแล้วตอบ", desc: "ฟังเสียงคำศัพท์ แล้วเลือกความหมายที่ถูก" },
    { id: "blank", icon: "", title: "เติมคำในประโยค", desc: "เลือกคำที่เหมาะกับช่องว่างในประโยค" },
  ];

  const ICONS = {flash: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="6" width="14" height="14" rx="2"/><path d="M7 6V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-2"/></svg>`, en2th: `<span class="dual"><b>EN</b><i>ไทย</i></span>`, th2en: `<span class="dual"><i>ไทย</i><b>EN</b></span>`, spell: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/></svg>`, listen: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>`, blank: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 12h4M17 12h4"/><rect x="9" y="9" width="6" height="6" rx="1.5" fill="currentColor" stroke="none" opacity=".35"/></svg>`};
  const COUNTS = [10, 20, 30];

  // ---------------- data ----------------
  const ALL_WORDS = [];
  Object.keys(window.WORDS).forEach((level) => {
    window.WORDS[level].forEach(([word, pos, th, ex, exTh]) => {
      ALL_WORDS.push({ word, pos, th, ex, exTh: exTh || "", level });
    });
  });

  // ---------------- storage (แยกตามบัญชี) ----------------
  const GUEST_KEY = "wu-progress-v1";
  const LAST_UID = "wu-last-uid";
  const readKey = (k) => { try { return JSON.parse(localStorage.getItem(k)) || null; } catch (e) { return null; } };
  const writeKey = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const DEFAULTS = () => ({ words: {}, best: {}, streak: { last: null, count: 0 }, settings: { level: "A1", count: 10, learnCount: 5, autoNext: 3 }, totalAnswered: 0, xp: 0, daily: null, badges: [], sound: true, bestCombo: 0 });
  const cloudOn = () => !!(window.WU_FIREBASE_CONFIG);
  let storeKey = GUEST_KEY;
  // ถ้าเคยล็อกอินไว้ ให้โหลดข้อมูลที่แคชของบัญชีนั้นก่อน ระหว่างรอยืนยันตัวตน
  try { const u = localStorage.getItem(LAST_UID); if (u && cloudOn()) storeKey = "wu-progress-u-" + u; } catch (e) {}
  const data = DEFAULTS();
  function fillData(obj) {
    Object.keys(data).forEach((k) => delete data[k]);
    const d = DEFAULTS();
    Object.assign(data, d, obj || {});
    data.settings = Object.assign(d.settings, (obj && obj.settings) || {});
    migrate();
  }
  const store = { save(d) { writeKey(storeKey, d); } };
  const persist = () => { store.save(data); scheduleCloudSave(); };
  let cloudTimer = null;
  const sync = { state: "idle" };
  function setSync(state) {
    sync.state = state; sync.at = Date.now();
    // อัปเดตเฉพาะป้ายสถานะ ไม่แตะปุ่มรูปโปรไฟล์
    document.querySelectorAll(".sync-text").forEach((el) => { el.textContent = syncText() || "เชื่อมต่อกับบัญชีแล้ว"; el.dataset.sync = state; });
    const ab = document.getElementById("accountBtn");
    if (ab) ab.dataset.sync = state;
  }
  function syncText() {
    return { idle: "", loading: "กำลังโหลดความคืบหน้า…", saving: "กำลังบันทึก…", saved: "บันทึกลงบัญชีแล้ว", error: "บันทึกไม่สำเร็จ จะลองใหม่อัตโนมัติ" }[sync.state] || "";
  }
  function scheduleCloudSave() {
    const C = window.WUCloud;
    if (!C || !C.user || !C.save) return;
    clearTimeout(cloudTimer);
    setSync("saving");
    cloudTimer = setTimeout(cloudSaveNow, 1200);
  }
  async function cloudSaveNow() {
    const C = window.WUCloud;
    if (!C || !C.user || !C.save) return;
    clearTimeout(cloudTimer);
    setSync("saving");
    try {
      const before = JSON.stringify(data);
      const merged = await C.save(JSON.parse(before), mergeProgress);
      if (merged && JSON.stringify(merged) !== before) applyRemote(merged, true);
      setSync("saved");
    }
    catch (e) { console.error(e); setSync("error"); cloudTimer = setTimeout(cloudSaveNow, 15000); }
  }
  window.addEventListener("online", () => { if (sync.state === "error") cloudSaveNow(); });

  // รับความคืบหน้าจากเครื่องอื่น แล้วรวมเข้ากับของเครื่องนี้
  let unwatch = null;
  function applyRemote(remote, merged) {
    const before = JSON.stringify(data);
    const next = merged ? remote : mergeProgress(data, remote);
    if (JSON.stringify(next) === before) return;
    fillData(next);
    store.save(data);
    refreshAfterSync();
  }
  function refreshAfterSync() {
    if (typeof renderHUD === "function") renderHUD();
    const busy = document.body.classList.contains("in-session") || document.body.classList.contains("sheet-open") ||
      (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName));
    if (!busy && typeof renderPage === "function") renderPage();
  }
  function startWatch() {
    stopWatch();
    const C = window.WUCloud;
    if (C && C.user && C.watch) unwatch = C.watch((remote) => {
      applyRemote(remote);
      // ถ้าเครื่องนี้มีอะไรที่คลาวด์ยังไม่มี ให้ส่งกลับขึ้นไปด้วย
      if (JSON.stringify(mergeProgress(remote, data)) !== JSON.stringify(mergeProgress(remote, remote))) scheduleCloudSave();
      else setSync("saved");
    });
  }
  function stopWatch() { if (unwatch) { unwatch(); unwatch = null; } }

  const hasProgress = (g) => !!g && ((g.totalAnswered || 0) > 0 || Object.keys(g.words || {}).length > 0);
  const ymd = (s) => { if (!s) return 0; const [y, m, d] = s.split("-").map(Number); return y * 10000 + m * 100 + d; };
  // รวมความคืบหน้า 2 ชุดเข้าด้วยกัน โดยเก็บค่าที่ดีกว่าของแต่ละอย่าง
  function mergeProgress(a, b) {
    a = a || {}; b = b || {};
    const out = Object.assign(DEFAULTS(), a);
    out.settings = Object.assign(DEFAULTS().settings, b.settings || {}, a.settings || {});
    const words = Object.assign({}, a.words || {});
    Object.entries(b.words || {}).forEach(([k, v]) => {
      const o = words[k];
      if (!o || (v.r || 0) + (v.x || 0) > (o.r || 0) + (o.x || 0)) words[k] = v;
    });
    out.words = words;
    out.best = Object.assign({}, a.best || {});
    Object.entries(b.best || {}).forEach(([k, v]) => { out.best[k] = Math.max(out.best[k] ?? -1, v); });
    ["xp", "totalAnswered", "bestCombo"].forEach((k) => { out[k] = Math.max(a[k] || 0, b[k] || 0); });
    out.badges = [...new Set([...(a.badges || []), ...(b.badges || [])])];
    const sa = a.streak || {}, sb = b.streak || {};
    out.streak = ymd(sb.last) > ymd(sa.last) ? sb : ymd(sa.last) > ymd(sb.last) ? sa : { last: sa.last || sb.last || null, count: Math.max(sa.count || 0, sb.count || 0) };
    const da = a.daily, db = b.daily;
    out.daily = da && db && da.date === db.date ? { date: da.date, count: Math.max(da.count, db.count) } : (ymd(db && db.date) > ymd(da && da.date) ? db : da) || null;
    out.sound = a.sound ?? b.sound ?? true;
    const ga = a.xmasGame || {}, gb = b.xmasGame || {};
    if (a.xmasGame || b.xmasGame) {
      const ta = ga.today || {}, tb = gb.today || {};
      out.xmasGame = {
        best: Math.max(ga.best || 0, gb.best || 0),
        plays: Math.max(ga.plays || 0, gb.plays || 0),
        days: [...new Set([...(ga.days || []), ...(gb.days || [])])],
        today: ta.date === tb.date ? { date: ta.date, count: Math.max(ta.count || 0, tb.count || 0) } : (ymd(tb.date) > ymd(ta.date) ? tb : ta),
      };
    }
    return out;
  }

  // ---------------- spaced repetition (Leitner boxes) ----------------
  // box 0 = ต้องทบทวนวันนี้, 1..6 = เว้นช่วงทบทวนนานขึ้นเรื่อยๆ
  const INTERVALS = [0, 1, 3, 7, 14, 30, 60];
  const MASTER_BOX = 4;
  const dayNum = (d = new Date()) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);
  // ย้ายข้อมูลรุ่นเก่า (มีแค่ r/x) ให้เข้าระบบทบทวน
  function migrate() {
    Object.keys(data.words || {}).forEach((k) => {
      const st = data.words[k];
      if (st.box == null) {
        st.box = st.r >= 3 && st.r >= st.x * 2 ? 3 : Math.min(st.r || 0, 2);
        st.due = dayNum();
      }
    });
  }
  fillData(readKey(storeKey) || (storeKey !== GUEST_KEY ? null : null));
  function wordStat(w) { return data.words[w] || { r: 0, x: 0 }; }
  function status(w) {
    const s = data.words[w];
    if (!s) return "new";
    return s.box >= MASTER_BOX ? "mastered" : "learning";
  }
  const isDue = (w) => { const s = data.words[w]; return !!s && s.due <= dayNum(); };
  const dueWords = () => ALL_WORDS.filter((w) => isDue(w.word));
  const learnedCount = () => Object.keys(data.words).length;
  function nextReviewText(w) {
    const s = data.words[w];
    if (!s) return "";
    const d = s.due - dayNum();
    return d <= 0 ? "ทบทวนวันนี้" : d === 1 ? "ทบทวนพรุ่งนี้" : `ทบทวนอีก ${d} วัน`;
  }
  function record(w, ok) {
    const now = dayNum();
    const s = data.words[w] || { r: 0, x: 0, box: 0, due: now };
    if (ok) {
      s.r++;
      // เลื่อนขั้นเฉพาะตอนถึงเวลาทบทวน ตอบถูกซ้ำในวันเดียวกันไม่นับเพิ่ม
      if (s.due <= now) { s.box = Math.min(s.box + 1, INTERVALS.length - 1); s.due = now + INTERVALS[s.box]; }
    } else {
      s.x++;
      s.box = 0; s.due = now;
    }
    data.words[w] = s;
    data.totalAnswered = (data.totalAnswered || 0) + 1;
    if (!data.daily || data.daily.date !== today()) data.daily = { date: today(), count: 0 };
    data.daily.count++;
    persist();
  }
  function today() {
    const d = new Date();
    return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
  }
  function bumpStreak() {
    const t = today();
    const y = new Date(); y.setDate(y.getDate() - 1);
    const yStr = y.getFullYear() + "-" + (y.getMonth() + 1) + "-" + y.getDate();
    if (data.streak.last === t) return;
    data.streak.count = data.streak.last === yStr ? data.streak.count + 1 : 1;
    data.streak.last = t;
    persist();
  }
  function currentStreak() {
    const t = today();
    const y = new Date(); y.setDate(y.getDate() - 1);
    const yStr = y.getFullYear() + "-" + (y.getMonth() + 1) + "-" + y.getDate();
    return data.streak.last === t || data.streak.last === yStr ? data.streak.count : 0;
  }

  // ---------------- helpers ----------------
  const $app = document.getElementById("app");
  // เล่นอนิเมชั่นเข้าหน้าเบาๆ ทุกครั้งที่เนื้อหาใน #app ถูกแทนที่ทั้งหน้า
  new MutationObserver((muts) => {
    if (!muts.some((m) => m.target === $app && m.addedNodes.length && m.removedNodes.length)) return;
    $app.classList.remove("enter"); void $app.offsetWidth; $app.classList.add("enter");
    clearTimeout($app._enterT);
    $app._enterT = setTimeout(() => $app.classList.remove("enter"), 700);
  }).observe($app, { childList: true });
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const poolFor = (level) => (level === "ALL" ? ALL_WORDS : ALL_WORDS.filter((w) => w.level === level));

  // ----- บทเรียน: แต่ละระดับแบ่งเป็นบทตามหัวข้อ (data/units.js) -----
  const UNITS = {};      // level -> [{ id, level, no, title, words: [wordObj] }]
  const UNIT_BY_ID = {};
  LEVELS.filter((l) => l.id !== "ALL").forEach((l) => {
    const byWord = new Map(poolFor(l.id).map((w) => [w.word, w]));
    const used = new Set();
    const list = ((window.UNITS || {})[l.id] || []).map((u, i) => {
      const words = u.words.trim().split(/\s+/).map((k) => byWord.get(k)).filter((w) => w && !used.has(w.word) && used.add(w.word));
      return { id: l.id + "-" + (i + 1), level: l.id, no: i + 1, title: u.title, special: u.special || "", words };
    });
    const rest = poolFor(l.id).filter((w) => !used.has(w.word));
    if (rest.length) list.push({ id: l.id + "-" + (list.length + 1), level: l.id, no: list.length + 1, title: "คำอื่นๆ", words: rest });
    UNITS[l.id] = list;
    list.forEach((u) => { UNIT_BY_ID[u.id] = u; u.words.forEach((w) => { w.unit = u.id; }); });
  });
  const unitOf = (id) => (id && UNIT_BY_ID[id]) || null;
  // คำในขอบเขตที่เลือก: บทเดียว หรือ ทั้งระดับ
  const scopePool = (level, unit) => { const u = unitOf(unit); return u && (level === u.level) ? u.words : poolFor(level); };
  const unitStats = (u) => {
    const n = u.words.length;
    const learned = u.words.filter((w) => data.words[w.word]).length;
    const mastered = u.words.filter((w) => status(w.word) === "mastered").length;
    return { n, learned, mastered, fresh: n - learned };
  };
  // บทถัดไปที่ควรเรียน = บทแรกที่ยังมีคำที่ไม่เคยเรียน
  const nextUnit = (level) => (UNITS[level] || []).find((u) => !u.special && unitStats(u).fresh > 0) || null;
  const scopeName = (level, unit) => { const u = unitOf(unit); return u ? `${u.level} บทที่ ${u.no} ${u.title}` : `ระดับ ${levelName(level)}`; };

  // คำที่ตอบผิดบ่อย / ยังไม่ค่อยเห็น จะถูกสุ่มมาก่อน
  function pickWords(level, n, unit) {
    const pool = scopePool(level, unit);
    const scored = pool.map((w) => {
      const s = data.words[w.word];
      const score = !s ? 4 : (isDue(w.word) ? -6 : 0) + s.box * 2 - s.x + Math.random() * 3;
      return { w, score };
    });
    scored.sort((a, b) => a.score - b.score);
    return shuffle(scored.slice(0, Math.min(n, pool.length)).map((x) => x.w));
  }

  function distractors(target, field, k = 3) {
    let pool = poolFor(target.level).filter((w) => w.word !== target.word && w[field] !== target[field]);
    const samePos = shuffle(pool.filter((w) => w.pos === target.pos));
    const other = shuffle(pool.filter((w) => w.pos !== target.pos));
    const out = [];
    const seen = new Set([target[field]]);
    for (const w of samePos.concat(other)) {
      if (!seen.has(w[field])) { out.push(w); seen.add(w[field]); }
      if (out.length >= k) break;
    }
    return out;
  }

  // ---------------- speech ----------------
  // เสียงที่มีให้เลือกขึ้นอยู่กับเครื่องและเบราว์เซอร์ จึงเก็บค่าที่เลือกไว้ในเครื่องนี้ ไม่ sync ข้ามเครื่อง
  const VOICE_KEY = "wu-voice";
  const ACCENTS = [["US", "สำเนียงอเมริกัน"], ["GB", "สำเนียงอังกฤษ"], ["AU", "สำเนียงออสเตรเลีย"], ["CA", "สำเนียงแคนาดา"], ["IE", "สำเนียงไอร์แลนด์"], ["NZ", "สำเนียงนิวซีแลนด์"], ["IN", "สำเนียงอินเดีย"], ["ZA", "สำเนียงแอฟริกาใต้"]];
  const accentOf = (v) => { const m = /^en[-_]([a-z]{2})/i.exec(v.lang); return m ? m[1].toUpperCase() : ""; };
  function englishVoices() {
    if (!("speechSynthesis" in window)) return [];
    const order = ACCENTS.map((a) => a[0]);
    const rank = (v) => { const i = order.indexOf(accentOf(v)); return i < 0 ? 99 : i; };
    return speechSynthesis.getVoices().filter((v) => /^en/i.test(v.lang))
      .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  }
  const voiceLabel = (v) => v.name.replace(/^(Microsoft|Google)\s+/i, "").replace(/\s*[-–]\s*English.*$/i, "").replace(/\s*\(.*?\)\s*$/, (m) => (/natural/i.test(m) ? " (เสียงธรรมชาติ)" : "")).replace(/\s+Online\b/i, "").trim() || v.name;
  let voice = null;
  function pickVoice() {
    if (!("speechSynthesis" in window)) return;
    const vs = englishVoices();
    let want = null; try { want = localStorage.getItem(VOICE_KEY); } catch (e) {}
    voice = (want && vs.find((v) => v.voiceURI === want)) ||
      vs.find((v) => /en-US/i.test(v.lang) && /Google|Samantha|Microsoft/i.test(v.name)) || vs[0] || null;
  }
  if ("speechSynthesis" in window) {
    pickVoice();
    speechSynthesis.onvoiceschanged = () => {
      pickVoice();
      // รายชื่อเสียงมักโหลดมาทีหลัง ถ้าเปิดหน้าบัญชีอยู่ให้อัปเดตตัวเลือก
      const sel = document.getElementById("voiceSel");
      if (sel && !sel.matches(":focus")) sel.outerHTML = voiceSelectHTML();
      bindVoiceSelect();
    };
  }
  function voiceSelectHTML() {
    const vs = englishVoices();
    let want = ""; try { want = localStorage.getItem(VOICE_KEY) || ""; } catch (e) {}
    if (want && !vs.some((v) => v.voiceURI === want)) want = "";
    if (!vs.length) return `<select class="filter voice-sel" id="voiceSel" disabled><option>ไม่พบเสียงภาษาอังกฤษในเครื่องนี้</option></select>`;
    const groups = {};
    vs.forEach((v) => { const k = accentOf(v); (groups[k] = groups[k] || []).push(v); });
    const label = (k) => (ACCENTS.find((a) => a[0] === k) || [k, "สำเนียงอื่นๆ"])[1];
    return `<select class="filter voice-sel" id="voiceSel" aria-label="เสียงผู้พูด">
      <option value="" ${!want ? "selected" : ""}>อัตโนมัติ (${esc(voice ? voiceLabel(voice) : "ค่าเริ่มต้น")})</option>
      ${Object.keys(groups).map((k) => `<optgroup label="${esc(label(k))}">${groups[k].map((v) => `<option value="${esc(v.voiceURI)}" ${want === v.voiceURI ? "selected" : ""}>${esc(voiceLabel(v))}</option>`).join("")}</optgroup>`).join("")}
    </select>`;
  }
  function bindVoiceSelect() {
    const sel = document.getElementById("voiceSel");
    if (!sel || sel._bound) return;
    sel._bound = true;
    sel.addEventListener("change", () => {
      try { if (sel.value) localStorage.setItem(VOICE_KEY, sel.value); else localStorage.removeItem(VOICE_KEY); } catch (e) {}
      pickVoice();
      speak("Hello! This is how I sound.");
    });
  }
  function speak(text, rate) {
    if (rate == null) rate = (data.settings && data.settings.voiceRate) || 0.9;
    if (!("speechSynthesis" in window)) return false;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = voice ? voice.lang : "en-US"; u.rate = rate;
    if (voice) { try { u.voice = voice; } catch (e) {} }
    speechSynthesis.speak(u);
    return true;
  }
  const canSpeak = "speechSynthesis" in window;

  let S = null;
  // ---------------- game layer: XP, daily goal, badges, sound ----------------
  const DAILY_GOAL = 20;
  function levelInfo(xp) {
    let lv = 1, need = 100, acc = 0;
    while (xp >= acc + need) { acc += need; lv++; need = 100 + (lv - 1) * 50; }
    return { lv, into: xp - acc, need };
  }
  const dailyCount = () => (data.daily && data.daily.date === today() ? data.daily.count : 0);

  const BADGES = [
    { id: "first", mark: "1", color: "#ffe45c", name: "ก้าวแรก", desc: "เล่นจบ 1 รอบ" },
    { id: "combo10", mark: "×10", color: "#ffb39b", name: "ไฟลุก", desc: "ตอบถูกติดกัน 10 ข้อ" },
    { id: "perfect", mark: "100", color: "#9fe0b8", name: "เพอร์เฟกต์", desc: "ถูกทุกข้อใน 1 รอบ" },
    { id: "goal", mark: "20", color: "#a9d2ff", name: "ครบเป้า", desc: "ทำครบเป้าหมายรายวัน" },
    { id: "streak3", mark: "3", color: "#d6c1ff", name: "สามวันติด", desc: "ฝึก 3 วันติดต่อกัน" },
    { id: "speed15", mark: "60", color: "#ffd0e4", name: "มือไว", desc: "ถูก 15 ข้อใน 60 วินาที" },
    { id: "master25", mark: "25", color: "#b8ece6", name: "นักสะสมคำ", desc: "จำได้แล้ว 25 คำ" },
    { id: "lv5", mark: "Lv5", color: "#ffd98a", name: "เลเวล 5", desc: "สะสม XP ถึงเลเวล 5" },
  ];
  function checkBadges(ctx) {
    const have = new Set(data.badges || []);
    const earned = [];
    const mastered = ALL_WORDS.filter((w) => status(w.word) === "mastered").length;
    const cond = {
      first: true,
      combo10: (data.bestCombo || 0) >= 10,
      perfect: ctx.perfect,
      goal: dailyCount() >= DAILY_GOAL,
      streak3: currentStreak() >= 3,
      speed15: ctx.speedScore >= 15,
      master25: mastered >= 25,
      lv5: levelInfo(data.xp || 0).lv >= 5,
    };
    BADGES.forEach((b) => { if (cond[b.id] && !have.has(b.id)) { have.add(b.id); earned.push(b); } });
    data.badges = [...have];
    persist();
    return earned;
  }
  function badgeHTML(b, on) {
    return `<div class="badge ${on ? "on" : ""}" title="${esc(b.desc)}">
      <span class="medal" style="--mc:${b.color}">${b.mark}</span>
      <span class="badge-name">${b.name}</span><span class="badge-desc">${b.desc}</span>
    </div>`;
  }

  let actx = null;
  function ac() {
    if (!data.sound) return null;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === "suspended") actx.resume();
      return actx;
    } catch (e) { return null; }
  }
  // โน้ตสั้นๆ ต่อกัน (freqs เล่นห่างกัน gap วินาที)
  function tone(freqs, dur = 0.1, type = "sine", gap = 0.07, vol = 0.07, delay = 0) {
    const a = ac(); if (!a) return;
    try {
      const t0 = a.currentTime + 0.01 + delay;
      freqs.forEach((f, i) => {
        const o = a.createOscillator(), g = a.createGain();
        o.type = type; o.frequency.value = f;
        const st = t0 + i * gap;
        g.gain.setValueAtTime(0.0001, st);
        g.gain.exponentialRampToValueAtTime(vol, st + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, st + dur);
        o.connect(g).connect(a.destination);
        o.start(st); o.stop(st + dur + 0.03);
      });
    } catch (e) {}
  }
  // เสียงไล่ระดับ (pitch slide) เช่นเสียงป๊อป
  function slide(f1, f2, dur = 0.12, type = "sine", vol = 0.06, delay = 0) {
    const a = ac(); if (!a) return;
    try {
      const st = a.currentTime + 0.01 + delay;
      const o = a.createOscillator(), g = a.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f1, st);
      o.frequency.exponentialRampToValueAtTime(f2, st + dur);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(vol, st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, st + dur);
      o.connect(g).connect(a.destination);
      o.start(st); o.stop(st + dur + 0.03);
    } catch (e) {}
  }
  // เสียงลม (noise ผ่าน filter) สำหรับพลิกการ์ด/เปลี่ยนหน้า
  let noiseBuf = null;
  function whoosh(f1 = 600, f2 = 2400, dur = 0.18, vol = 0.05, delay = 0) {
    const a = ac(); if (!a) return;
    try {
      if (!noiseBuf) {
        noiseBuf = a.createBuffer(1, a.sampleRate * 0.5, a.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      const st = a.currentTime + 0.01 + delay;
      const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
      src.buffer = noiseBuf;
      f.type = "bandpass"; f.Q.value = 1.2;
      f.frequency.setValueAtTime(f1, st);
      f.frequency.exponentialRampToValueAtTime(f2, st + dur);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(vol, st + dur * 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, st + dur);
      src.connect(f).connect(g).connect(a.destination);
      src.start(st); src.stop(st + dur + 0.02);
    } catch (e) {}
  }
  const sfx = {
    // ตอบ
    ok: (c) => { const k = Math.pow(1.06, Math.min(c, 10)); tone([660 * k, 990 * k], 0.12); },
    bad: () => tone([233, 175], 0.18, "triangle", 0.1, 0.06),
    combo: (c) => { const k = Math.pow(1.06, Math.min(c, 10)); tone([1320 * k, 1568 * k, 1976 * k], 0.09, "sine", 0.05, 0.035, 0.14); },
    // ผลลัพธ์
    win: () => { tone([523, 659, 784, 1047], 0.16, "sine", 0.09); if (festiveOn()) sfx.jingle(0.38); },
    // กระดิ่งเลื่อนหิมะ: โน้ตสูงสั่นถี่ๆ
    jingle: (delay = 0) => { for (let i = 0; i < 7; i++) tone([2637 + (i % 2) * 300, 3136], 0.12, "triangle", 0.03, 0.018, delay + i * 0.055); },
    done: () => tone([523, 659, 784], 0.14, "sine", 0.1, 0.05),
    level: () => tone([523, 784, 1047, 1319, 1568], 0.18, "triangle", 0.08, 0.06),
    badge: () => { tone([1568, 2093, 2637], 0.22, "sine", 0.07, 0.04, 0.55); tone([784], 0.4, "triangle", 0, 0.03, 0.55); },
    record: () => tone([784, 988, 1175, 1568], 0.14, "square", 0.08, 0.025, 0.4),
    goal: () => tone([659, 880, 1109, 1319], 0.2, "triangle", 0.09, 0.05, 0.2),
    // ปุ่มและหน้า
    tap: () => slide(900, 620, 0.05, "sine", 0.035),
    select: () => slide(700, 1050, 0.07, "sine", 0.045),
    page: () => whoosh(500, 1800, 0.16, 0.035),
    open: () => { whoosh(400, 1600, 0.2, 0.03); slide(420, 760, 0.12, "sine", 0.03); },
    close: () => slide(700, 380, 0.1, "sine", 0.03),
    toggle: () => tone([520, 780], 0.06, "square", 0.05, 0.018),
    // ระหว่างเล่น
    start: () => tone([392, 523, 659, 784], 0.12, "triangle", 0.06, 0.05),
    flip: () => whoosh(900, 3200, 0.14, 0.05),
    next: () => whoosh(1200, 500, 0.12, 0.025),
    key: () => tone([1800 + Math.random() * 400], 0.025, "square", 0, 0.012),
    tick: () => tone([1200], 0.04, "square", 0, 0.02),
    tock: () => tone([900], 0.05, "square", 0, 0.025),
    timeup: () => tone([440, 330, 220], 0.22, "sawtooth", 0.14, 0.04),
    skip: () => slide(600, 1200, 0.1, "triangle", 0.04),
    speak: () => slide(500, 700, 0.05, "sine", 0.025),
  };
  // เสียงคลิกปุ่มทั่วทั้งเว็บ (ปุ่มที่มีเสียงของตัวเองจะถูกข้าม)
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button, summary");
    if (!b || b.disabled) return;
    if (b.closest(".option, .flash, .flash-actions, #nextRow, .learn-actions, [data-go], #soundToggle, #themeToggle, [data-speak], .big-speak, #goStart, #again, #retryWrong, #closeSetup, #startBtn, [data-mode], #quickSpeed, .study-btn, #quit, #spellForm, [data-snd]")) return;
    if (b.matches(".opt, .pill, .seg button, .filter, [data-lib], [data-tab], [data-pl], [data-pm], [data-pc], [data-plc], [data-auto], [data-rate], [data-theme-set], summary")) sfx.select();
    else sfx.tap();
  }, true);

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function confetti() {
    if (reduceMotion) return;
    const c = document.createElement("canvas");
    c.className = "confetti";
    document.body.appendChild(c);
    const dpr = window.devicePixelRatio || 1;
    const W = innerWidth, H = innerHeight;
    c.width = W * dpr; c.height = H * dpr;
    const x = c.getContext("2d"); x.scale(dpr, dpr);
    const cols = festiveOn() ? ["#e63946", "#2a9d5c", "#f4c430", "#ffffff", "#e63946", "#7cc4ff"] : ["#ffe45c", "#7cc4ff", "#ff8fa3", "#7fdca4", "#c9a7ff", "#ffb86b"];
    const P = Array.from({ length: 140 }, () => ({
      x: W / 2 + (Math.random() - .5) * 120, y: H * .35,
      vx: (Math.random() - .5) * 14, vy: -Math.random() * 13 - 4,
      r: Math.random() * Math.PI, vr: (Math.random() - .5) * .3,
      w: 6 + Math.random() * 6, h: 8 + Math.random() * 8, c: cols[(Math.random() * cols.length) | 0],
    }));
    const t0 = performance.now();
    (function frame(t) {
      x.clearRect(0, 0, W, H);
      P.forEach((p) => {
        p.vy += .35; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2))); x.restore();
      });
      if (t - t0 < 2600) requestAnimationFrame(frame); else c.remove();
    })(t0);
  }

  function floatText(text, anchor, cls = "") {
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    const el = document.createElement("div");
    el.className = "float-xp " + cls;
    el.textContent = text;
    el.style.left = r.left + r.width / 2 + "px";
    el.style.top = r.top + window.scrollY + r.height * 0.3 + "px";
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1000);
  }

  function renderHUD() {
    const li = levelInfo(data.xp || 0);
    const hud = document.getElementById("hud");
    if (!hud) return;
    hud.innerHTML = `<span class="lv">Lv ${li.lv}</span><span class="xpbar"><span style="width:${(li.into / li.need) * 100}%"></span></span>`;
    hud.title = `${li.into} / ${li.need} XP ถึงเลเวลถัดไป`;
    const st = document.getElementById("soundToggle");
    if (st) { st.classList.toggle("muted", !data.sound); st.setAttribute("aria-pressed", String(!!data.sound)); }
  }
  function gainXP(n) {
    const before = levelInfo(data.xp || 0).lv;
    data.xp = (data.xp || 0) + n;
    persist();
    const after = levelInfo(data.xp).lv;
    renderHUD();
    const hud = document.getElementById("hud");
    if (hud) { hud.classList.remove("bump"); void hud.offsetWidth; hud.classList.add("bump"); }
    return after > before ? after : 0;
  }
  document.getElementById("soundToggle").addEventListener("click", () => {
    data.sound = !data.sound; persist(); renderHUD(); if (data.sound) sfx.toggle();
  });

  // ---------------- theme ----------------
  // ----- เปลี่ยนธีมแบบนุ่มนวล: วงกลมขยายออกจากปุ่มที่กด (ถ้าเบราว์เซอร์รองรับ) ไม่งั้นค่อยๆ เฟดสี -----
  const motionOK = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;
  function smoothTheme(change, fromEl) {
    const root = document.documentElement;
    const before = root.dataset.theme;
    if (!motionOK()) { change(); return; }
    if (document.startViewTransition) {
      const r = fromEl ? fromEl.getBoundingClientRect() : { left: innerWidth / 2, top: 0, width: 0, height: 0 };
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const rad = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      root.classList.add("vt-theme");
      const t = document.startViewTransition(() => { change(); });
      t.ready.then(() => {
        if (root.dataset.theme === before) return;
        root.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${rad}px at ${x}px ${y}px)`] },
          { duration: 650, easing: "cubic-bezier(.65,0,.35,1)", pseudoElement: "::view-transition-new(root)" }
        );
      }).catch(() => {});
      t.finished.finally(() => root.classList.remove("vt-theme"));
      return;
    }
    root.classList.add("theme-fade");
    change();
    clearTimeout(smoothTheme.t);
    smoothTheme.t = setTimeout(() => root.classList.remove("theme-fade"), 500);
  }
  document.getElementById("themeToggle").addEventListener("click", (e) => {
    sfx.toggle();
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    smoothTheme(() => {
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem("wu-theme", next); } catch (e) {}
    }, e.currentTarget);
  });

  // ---------------- navigation ----------------
  let keyHandler = null;
  document.addEventListener("keydown", (e) => { if (keyHandler) keyHandler(e); });
  document.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => go(b.dataset.go)));

  // ---------------- routing ----------------
  const PAGES = ["home", "practice", "library", "progress", "account"];
  function currentPage() {
    const h = location.hash.replace("#", "");
    return PAGES.includes(h) ? h : "home";
  }
  function stopSession() {
    keyHandler = null;
    clearAutoNext();
    if (S && S.timer) { clearInterval(S.timer); S.timer = null; }
    if (canSpeak) speechSynthesis.cancel();
  }
  // ================= เทศกาลคริสต์มาส =================
  // เปิดอัตโนมัติ 1 ธ.ค. ถึง 6 ม.ค. ปิดได้ในหน้าตั้งค่า
  const isXmasSeason = (d = new Date()) => d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6);
  const festiveOn = () => isXmasSeason() && data.settings.festive !== false;
  const XMAS_UNIT = "A2-6";
  const XMAS_ART = `<svg class="xmas-art" viewBox="0 0 320 190" preserveAspectRatio="xMidYMid slice" role="img" aria-label="ต้นคริสต์มาสกับกล่องของขวัญกลางหิมะ">
    <defs>
      <linearGradient id="xsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f2547"/><stop offset="1" stop-color="#23497e"/></linearGradient>
      <linearGradient id="xtree" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3fb36b"/><stop offset="1" stop-color="#1d7a46"/></linearGradient>
      <radialGradient id="xglow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffe9a3" stop-opacity=".9"/><stop offset="1" stop-color="#ffe9a3" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="320" height="190" rx="18" fill="url(#xsky)"/>
    <g fill="#fff" opacity=".85"><circle cx="24" cy="22" r="1.6"/><circle cx="62" cy="48" r="1.2"/><circle cx="96" cy="18" r="1.8"/><circle cx="250" cy="26" r="1.5"/><circle cx="288" cy="54" r="1.2"/><circle cx="214" cy="60" r="1"/><circle cx="40" cy="92" r="1.3"/><circle cx="300" cy="104" r="1.6"/><circle cx="270" cy="12" r="1"/><circle cx="130" cy="40" r="1"/></g>
    <circle cx="272" cy="40" r="15" fill="#fdf3cf"/><circle cx="279" cy="35" r="13" fill="url(#xsky)"/>
    <path d="M0 160 Q80 140 160 152 T320 148 V190 H0Z" fill="#e8f1fb"/>
    <path d="M0 172 Q90 158 170 168 T320 164 V190 H0Z" fill="#ffffff"/>
    <circle cx="160" cy="40" r="34" fill="url(#xglow)"/>
    <rect x="152" y="128" width="16" height="30" rx="2" fill="#7a4a2a"/>
    <path d="M160 46 L116 102 H134 L104 136 H216 L186 102 H204 Z" fill="url(#xtree)"/>
    <path d="M160 46 L128 88 H192 Z" fill="#46c077" opacity=".55"/>
    <path d="M120 120 Q160 108 200 118" stroke="#f4c430" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <path d="M134 94 Q160 86 184 92" stroke="#f4c430" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <g class="xa-balls"><circle cx="142" cy="104" r="5" fill="#e63946"/><circle cx="176" cy="100" r="5" fill="#7cc4ff"/><circle cx="160" cy="76" r="4.5" fill="#e63946"/><circle cx="128" cy="128" r="5" fill="#f4c430"/><circle cx="192" cy="126" r="5" fill="#e63946"/><circle cx="160" cy="122" r="5" fill="#7cc4ff"/></g>
    <path class="xa-star" d="M160 30 l4.7 9.6 10.6 1.5-7.7 7.5 1.8 10.5-9.4-5-9.4 5 1.8-10.5-7.7-7.5 10.6-1.5z" fill="#f4c430" stroke="#fff3c4" stroke-width="1"/>
    <g><rect x="64" y="134" width="34" height="26" rx="3" fill="#e63946"/><rect x="78" y="134" width="6" height="26" fill="#f4c430"/><rect x="64" y="142" width="34" height="5" fill="#f4c430"/><path d="M81 134 q-9 -10 -14 -3 q4 5 14 3 q9 -10 14 -3 q-4 5 -14 3" fill="#f4c430"/></g>
    <g><rect x="222" y="138" width="30" height="22" rx="3" fill="#7cc4ff"/><rect x="234" y="138" width="6" height="22" fill="#fff"/><rect x="222" y="146" width="30" height="5" fill="#fff"/></g>
    <g><rect x="198" y="146" width="22" height="16" rx="2" fill="#2a9d5c"/><rect x="207" y="146" width="4" height="16" fill="#e63946"/></g>
    <g class="xa-snowman"><circle cx="40" cy="152" r="14" fill="#fff"/><circle cx="40" cy="130" r="10" fill="#fff"/><circle cx="37" cy="128" r="1.3" fill="#1c1e22"/><circle cx="43" cy="128" r="1.3" fill="#1c1e22"/><path d="M40 131 l7 2 -7 1z" fill="#f08a24"/><path d="M31 137 h18" stroke="#e63946" stroke-width="4" stroke-linecap="round"/></g>
  </svg>`;
  const HAT_SVG = `<svg class="santa-hat" viewBox="0 0 40 34" aria-hidden="true"><path d="M5 26 C8 12 18 3 30 6 C35 7 37 12 36 17 L30 13 C26 17 22 21 20 27 Z" fill="#e63946"/><path d="M3 24 Q20 19 25 27 Q14 32 3 29 Z" fill="#fff"/><circle cx="36.5" cy="18.5" r="4" fill="#fff"/></svg>`;

  let snow = null;
  function startSnow() {
    if (snow || reduceMotion) return;
    const c = document.createElement("canvas");
    c.className = "snow"; c.setAttribute("aria-hidden", "true");
    document.body.appendChild(c);
    const x = c.getContext("2d");
    let W = 0, H = 0, dpr = 1, flakes = [];
    const size = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
      c.width = W * dpr; c.height = H * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(Math.min(90, (W * H) / 16000));
      flakes = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 2.2 + .8, s: Math.random() * .5 + .25, d: Math.random() * Math.PI * 2 }));
    };
    size();
    let last = performance.now(), raf = 0;
    const tick = (t) => {
      const dt = Math.min(50, t - last) / 16.7; last = t;
      x.clearRect(0, 0, W, H);
      const dark = document.documentElement.dataset.theme === "dark";
      x.fillStyle = dark ? "rgba(255,255,255,.75)" : "rgba(150,190,235,.85)";
      x.beginPath();
      for (const f of flakes) {
        f.d += .01 * dt; f.y += f.s * dt * (1 + f.r * .25); f.x += Math.sin(f.d) * .35 * dt;
        if (f.y > H + 5) { f.y = -5; f.x = Math.random() * W; }
        x.moveTo(f.x + f.r, f.y); x.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      }
      x.fill();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const onVis = () => { if (document.hidden) cancelAnimationFrame(raf); else { last = performance.now(); raf = requestAnimationFrame(tick); } };
    addEventListener("resize", size); document.addEventListener("visibilitychange", onVis);
    snow = { stop() { cancelAnimationFrame(raf); removeEventListener("resize", size); document.removeEventListener("visibilitychange", onVis); c.remove(); snow = null; } };
  }
  function applyFestive() {
    const on = festiveOn();
    document.documentElement.classList.toggle("xmas", on);
    const brand = document.querySelector(".brand-mark");
    const hat = brand && brand.querySelector(".santa-hat");
    if (on && brand && !hat) brand.insertAdjacentHTML("beforeend", HAT_SVG);
    if (!on && hat) hat.remove();
    let lights = document.querySelector(".xmas-lights");
    if (on && !lights) {
      const cols = ["#e63946", "#f4c430", "#2a9d5c", "#7cc4ff"];
      document.querySelector(".topbar").insertAdjacentHTML("beforeend",
        `<div class="xmas-lights" aria-hidden="true">${Array.from({ length: 40 }, (_, i) => `<i style="--c:${cols[i % 4]};--d:${(i * 0.37) % 2}s"></i>`).join("")}</div>`);
    }
    if (!on && lights) lights.remove();
    if (on) startSnow(); else if (snow) snow.stop();
  }
  function xmasBanner() {
    if (!festiveOn()) return "";
    const u = unitOf(XMAS_UNIT);
    const st = u ? unitStats(u) : null;
    return `<section class="xmas-banner">
      ${XMAS_ART}
      <div class="xb-text">
        <span class="xb-kicker">อัปเดตคริสต์มาส</span>
        <h2>Merry Christmas!</h2>
        <p>บทพิเศษ "คริสต์มาสและฤดูหนาว" 20 คำ เช่น <i>reindeer</i>, <i>wreath</i>, <i>sleigh</i> เรียนได้ถึง 6 มกราคม${st && st.learned ? ` (เรียนแล้ว ${st.learned}/${st.n})` : ""}</p>
        <div class="xb-actions">
          <button class="btn xb-go" id="xmasGo">${st && !st.fresh ? "ฝึกบทคริสต์มาส" : "เรียนบทคริสต์มาส"}</button>
          <button class="btn ghost" id="xmasNews">มีอะไรใหม่</button>
        </div>
      </div>
    </section>`;
  }
  function bindXmasBanner() {
    const g = $app.querySelector("#xmasGo");
    if (g) g.addEventListener("click", () => { const st = unitStats(unitOf(XMAS_UNIT)); openSetup({ level: "A2", unit: XMAS_UNIT, mode: st.fresh ? "learn" : "en2th" }); });
    const n = $app.querySelector("#xmasNews");
    if (n) n.addEventListener("click", () => openPatchNotes());
  }

  // ================= มินิเกมคริสต์มาส: เก็บของขวัญ =================
  const MISSION_GOAL = 15;
  const REWARDS = [
    { id: "scarf", need: 1, name: "ผ้าพันคอคริสต์มาส" },
    { id: "antlers", need: 3, name: "เขากวางเรนเดียร์" },
    { id: "santa", need: 7, name: "ชุดซานต้า" },
  ];
  const xg = () => { data.xmasGame = data.xmasGame || { best: 0, plays: 0, days: [], today: null }; return data.xmasGame; };
  const missionToday = () => { const t = xg().today; return t && t.date === today() ? t.count : 0; };
  const missionDays = () => (xg().days || []).length;
  const unlocked = (id) => { const r = REWARDS.find((x) => x.id === id); return !r || missionDays() >= r.need; };
  let mg = null;
  function miniPool() {
    const xmas = (unitOf(XMAS_UNIT) || { words: [] }).words;
    const lv = data.settings.level === "ALL" ? "A2" : data.settings.level;
    const learned = poolFor(lv).filter((w) => data.words[w.word] && !xmas.includes(w));
    const rest = shuffle(poolFor(lv).filter((w) => !xmas.includes(w) && !learned.includes(w)));
    return [...xmas, ...shuffle(learned).slice(0, 15), ...rest.slice(0, Math.max(0, 20 - learned.length))]
      .map((w) => ({ word: w.word, thai: w.th.split(",")[0].trim() }));
  }
  function startMiniGame() {
    if (!window.WUMiniGame) return;
    if (player) { player.destroy(); player = null; }
    if (mg) { mg.destroy(); mg = null; }
    stopSession();
    document.body.classList.add("in-session");
    window.scrollTo(0, 0);
    const done = missionToday() >= MISSION_GOAL;
    mg = window.WUMiniGame.start($app, {
      words: miniPool(),
      color: data.settings.avatarColor || AVATAR_COLORS[0],
      outfit: unlocked(data.settings.outfit) ? data.settings.outfit || "" : "",
      kind: data.settings.avatarKind || "boy",
      mission: done ? "สำเร็จแล้ว" : `${missionToday()}/${MISSION_GOAL} กล่อง`,
      missionBase: done ? 0 : missionToday(), missionGoal: done ? 0 : MISSION_GOAL,
      sfx,
      onEnd(r) {
        const G = xg();
        const before = missionDays();
        const prevBest = G.best || 0;
        G.best = Math.max(prevBest, r.score);
        G.plays = (G.plays || 0) + 1;
        const t = today();
        G.today = { date: t, count: (G.today && G.today.date === t ? G.today.count : 0) + r.caught };
        G.days = G.days || [];
        const missionDone = G.today.count >= MISSION_GOAL;
        if (missionDone && !G.days.includes(t)) G.days.push(t);
        const newly = REWARDS.filter((x) => before < x.need && G.days.length >= x.need);
        if (newly.length) data.settings.outfit = newly[newly.length - 1].id;
        const xp = r.caught * 2;
        if (xp) gainXP(xp); else persist();
        return { best: G.best, isBest: r.score > prevBest && r.score > 0, xp, missionCount: Math.min(G.today.count, MISSION_GOAL), missionGoal: MISSION_GOAL, missionDone, unlocked: newly.map((x) => x.name) };
      },
      onAgain() { startMiniGame(); },
      onQuit() { if (mg) { mg.destroy(); mg = null; } document.body.classList.remove("in-session"); if (currentPage() === "home") renderPage(); else go("home"); },
    });
  }
  const GIFT_ICON = `<svg viewBox="0 0 16 16" width="44" height="44" shape-rendering="crispEdges" aria-hidden="true"><rect x="1" y="5" width="14" height="10" fill="#1c1e22"/><rect x="2" y="6" width="12" height="8" fill="#e63946"/><rect x="7" y="6" width="2" height="8" fill="#f4c430"/><rect x="2" y="8" width="12" height="2" fill="#f4c430"/><rect x="3" y="2" width="4" height="3" fill="#1c1e22"/><rect x="9" y="2" width="4" height="3" fill="#1c1e22"/><rect x="4" y="3" width="2" height="2" fill="#f4c430"/><rect x="10" y="3" width="2" height="2" fill="#f4c430"/><rect x="7" y="4" width="2" height="2" fill="#f4c430"/></svg>`;
  function miniCard() {
    if (!isXmasSeason()) return "";
    const cnt = Math.min(missionToday(), MISSION_GOAL), days = missionDays(), done = cnt >= MISSION_GOAL;
    const G = xg();
    return `<section class="mg-entry">
      <div class="mge-main">
        <span class="mge-icon">${GIFT_ICON}</span>
        <div class="mge-text">
          <span class="mge-k">มินิเกมประจำสัปดาห์คริสต์มาส</span>
          <h2>เก็บของขวัญ</h2>
          <p>คำไทยขึ้นด้านบน รับกล่องที่เขียนคำอังกฤษความหมายตรงกัน หลบกล่องผิด มี 3 หัวใจ${G.best ? ` · สถิติสูงสุด ${G.best}` : ""}</p>
        </div>
        <button class="btn mge-play" id="mgPlay">${PLAY.replace(/34/g, "18")} เล่นเลย</button>
      </div>
      <div class="mge-bottom">
        <div class="mge-mission ${done ? "done" : ""}">
          <div class="mge-row"><b>ภารกิจวันนี้</b><span>${done ? "สำเร็จแล้ว พรุ่งนี้มาใหม่นะ" : `รับของขวัญถูก ${cnt}/${MISSION_GOAL} กล่อง`}</span></div>
          <span class="xpbar big"><span style="width:${(cnt / MISSION_GOAL) * 100}%"></span></span>
        </div>
        <ol class="mge-track" aria-label="รางวัลสะสมจากภารกิจ">
          ${REWARDS.map((r) => `<li class="${days >= r.need ? "got" : ""}"><span class="mge-dot">${days >= r.need ? "✓" : r.need}</span><span>${r.name}<small>${days >= r.need ? "ปลดล็อกแล้ว" : `ภารกิจ ${r.need} วัน`}</small></span></li>`).join("")}
        </ol>
      </div>
    </section>`;
  }
  function bindMiniCard() { const b = $app.querySelector("#mgPlay"); if (b) b.addEventListener("click", startMiniGame); }

  // ================= มีอะไรใหม่ (patch notes) =================
  const PATCHES = [
    { v: "1.8", date: "19 ธ.ค. 2026", title: "มินิเกมเก็บของขวัญ", tag: "xmas", items: [
      ["gift", "มินิเกมเก็บของขวัญ", "คำไทยขึ้นด้านบน รับกล่องที่เขียนคำอังกฤษความหมายตรงกัน หลบกล่องผิด มี 3 หัวใจ ยิ่งรับต่อเนื่องคอมโบยิ่งสูง"],
      ["bell", "ภารกิจรายวัน", "รับของขวัญถูกให้ครบ 15 กล่องต่อวัน นับรวมทุกรอบในวันนั้น"],
      ["player", "ชุดแต่งตัวละคร", "ทำภารกิจครบ 1, 3 และ 7 วัน ปลดล็อกผ้าพันคอ เขากวางเรนเดียร์ และชุดซานต้า"],
      ["snow", "เล่นได้ถึง 6 มกราคม", "ทางเข้าอยู่ที่หน้าแรกและหน้าฝึก"],
      ["player", "ตัวละครผู้หญิง", "เลือกตัวละครผู้ชายหรือผู้หญิงได้ที่ปุ่มสีบนการ์ดตัวละคร และตัวละครคมขึ้นด้วยเงาผม เงาหน้า เงาเสื้อ"],
    ] },
    { v: "1.7", date: "19 ธ.ค. 2026", title: "อัปเดตคริสต์มาส", items: [
      ["player", "ตัวละครของคุณ", "การ์ดตัวละคร pixel art บนสุดของหน้าแรก เดินเล่น กระโดด คุยด้วยได้ แตะพื้นให้เดินไปหา และเลือกสีเสื้อได้"],
      ["gift", "บทพิเศษคริสต์มาส", "คำใหม่ 20 คำเกี่ยวกับคริสต์มาสและฤดูหนาว อยู่ในระดับ A2 บทที่ 6"],
      ["snow", "ธีมคริสต์มาส", "หิมะตก ไฟประดับ หมวกซานต้า และพลุสีแดง เขียว ทอง ตอนจบรอบ"],
      ["bell", "เสียงกระดิ่ง", "เสียงกระดิ่งเลื่อนหิมะเมื่อทำได้ดี"],
      ["toggle", "ปิดเอฟเฟกต์ได้", "ตั้งค่าได้ในหน้าบัญชี ส่วนการแสดงผล เปิดอัตโนมัติถึง 6 มกราคม"],
    ] },
    { v: "1.5", date: "23 พ.ย. 2026", title: "บทเรียนและเสียงผู้พูด", items: [
      ["book", "บทเรียน", "แบ่งคำศัพท์เป็นบทตามหัวข้อ บทละ 20 คำ"],
      ["voice", "เสียงผู้พูด", "เลือกเสียงและสำเนียงได้ในหน้าตั้งค่า"],
      ["login", "หน้าเข้าสู่ระบบ", "เข้าสู่ระบบ หรือกดลองใช้ก่อนโดยไม่ต้องสมัคร"],
      ["sync", "Sync ข้ามเครื่อง", "ความคืบหน้าอัปเดตทุกเครื่องแบบเรียลไทม์"],
    ] },
    { v: "1.4", date: "22 พ.ย. 2026", title: "หน้าตาใหม่", items: [
      ["theme", "ธีมใหม่", "ปรับธีมสว่างและมืด เปลี่ยนธีมแบบวงกลมขยาย อนิเมชั่นนุ่มขึ้น"],
      ["sound", "เสียงเอฟเฟกต์", "เสียงครบทุกจังหวะ"],
    ] },
  ];
  const PATCH_KEY = "wu-patch-seen";
  const PIC = {
    gift: '<path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-2-4-6-4-6-1 0 2 6 1 6 1zm0 0c2-4 6-4 6-1 0 2-6 1-6 1z"/>',
    snow: '<path d="M12 2v20M4.9 6l14.2 12M19.1 6 4.9 18M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0"/>',
    toggle: '<rect x="2" y="7" width="20" height="10" rx="5"/><circle cx="16" cy="12" r="3"/>',
    news: '<path d="M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M8 9h5M8 13h5"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5"/>',
    voice: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M18 6a4 4 0 0 1 0 6"/>',
    login: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"/>',
    sync: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5M3 21v-5h5"/>',
    theme: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18a9 9 0 0 0 0-18z" fill="currentColor"/>',
    sound: '<path d="M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7"/>',
    player: '<rect x="7" y="2" width="10" height="9" rx="1"/><path d="M5 22v-6a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v6M10 7h.01M14 7h.01"/>',
  };
  const pic = (k) => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${PIC[k] || PIC.news}</svg>`;
  function openPatchNotes() {
    let dlg = document.getElementById("patch");
    if (!dlg) {
      dlg = document.createElement("dialog");
      dlg.id = "patch"; dlg.className = "sheet patch-sheet";
      dlg.setAttribute("aria-labelledby", "patchTitle");
      document.body.appendChild(dlg);
      const close = () => {
        if (!dlg.open || dlg.classList.contains("closing")) return;
        if (!motionOK()) { dlg.close(); return; }
        dlg.classList.add("closing");
        setTimeout(() => { dlg.classList.remove("closing"); dlg.close(); }, 200);
      };
      dlg._close = close;
      dlg.addEventListener("click", (e) => { if (e.target === dlg) close(); });
      dlg.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
      dlg.addEventListener("close", () => { document.body.classList.remove("sheet-open"); sfx.close(); });
    }
    const [cur, ...old] = PATCHES;
    const xmas = cur.tag === "xmas" && isXmasSeason();
    dlg.innerHTML = `
      <div class="sheet-inner">
        <header class="patch-hero ${xmas ? "is-xmas" : ""}">
          ${xmas ? XMAS_ART : ""}
          <div class="ph-text">
            <span class="ph-chip">มีอะไรใหม่ · เวอร์ชัน ${cur.v}</span>
            <h2 id="patchTitle">${esc(cur.title)}</h2>
            <span class="ph-date">${cur.date}</span>
          </div>
          <button class="back patch-x" id="patchClose" aria-label="ปิด"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
        </header>
        <div class="sheet-body patch-body">
          <ul class="patch-list">${cur.items.map(([k, t, d], i) => `<li style="--i:${i}"><span class="pi pi-${k}">${pic(k)}</span><div><b>${esc(t)}</b><span>${esc(d)}</span></div></li>`).join("")}</ul>
          <details class="patch-old"><summary>อัปเดตก่อนหน้า</summary>
            <ol class="patch-timeline">${old.map((p) => `<li><div class="pt-head"><b>${esc(p.title)}</b><small>v${p.v} · ${p.date}</small></div>
              <p>${p.items.map(([, t]) => esc(t)).join(" · ")}</p></li>`).join("")}</ol>
          </details>
        </div>
        <div class="sheet-foot">
          ${xmas ? `<button class="btn ghost" id="patchOk">ไว้ทีหลัง</button><button class="btn big-start" id="patchGo">${cur.v === "1.8" ? "เล่นเก็บของขวัญ" : "เรียนบทคริสต์มาส"}</button>`
                 : `<span></span><button class="btn big-start" id="patchOk">เข้าใจแล้ว</button>`}
        </div>
      </div>`;
    dlg.querySelector("#patchClose").addEventListener("click", () => dlg._close());
    dlg.querySelector("#patchOk").addEventListener("click", () => dlg._close());
    const go = dlg.querySelector("#patchGo");
    if (go) go.addEventListener("click", () => {
      dlg.close();
      if (cur.v === "1.8") { startMiniGame(); return; }
      const st = unitStats(unitOf(XMAS_UNIT));
      openSetup({ level: "A2", unit: XMAS_UNIT, mode: st.fresh ? "learn" : "en2th" });
    });
    try { localStorage.setItem(PATCH_KEY, cur.v); } catch (e) {}
    document.body.classList.add("sheet-open");
    sfx.open();
    if (xmas) sfx.jingle(0.15);
    if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
    requestAnimationFrame(() => { if (dlg.open && dlg.getBoundingClientRect().height < 40) { dlg.style.display = "block"; dlg.style.overflow = "auto"; } });
  }
  // แจ้งอัปเดตครั้งเดียวต่อเวอร์ชัน เฉพาะคนที่เคยใช้มาก่อน (คนใหม่ไม่ต้องเห็น patch note)
  function maybeShowPatch() {
    let seen = null; try { seen = localStorage.getItem(PATCH_KEY); } catch (e) { return; }
    if (seen === PATCHES[0].v) return;
    const veteran = seen || (data.totalAnswered || 0) > 0 || Object.keys(data.words || {}).length > 0;
    if (!veteran) { try { localStorage.setItem(PATCH_KEY, PATCHES[0].v); } catch (e) {} return; }
    if (document.body.classList.contains("gated") || document.body.classList.contains("in-session") || document.body.classList.contains("sheet-open")) return;
    openPatchNotes();
  }

  // ----- หน้าแรกสุด: เข้าสู่ระบบ หรือ ลองใช้ก่อน -----
  const GUEST_OK = "wu-guest-ok";
  function needGate() {
    const C = window.WUCloud;
    if (!cloudOn() || (C && C.loadError)) return false;
    if (C && C.user) return false;
    try { if (localStorage.getItem(GUEST_OK)) return false; } catch (e) { return false; }
    // เคยล็อกอินไว้และยังรอยืนยันตัวตนอยู่: ไม่ต้องโชว์หน้าล็อกอินให้กระพริบ
    if ((!C || !C.ready) && storeKey !== GUEST_KEY) return false;
    return true;
  }
  function renderWelcome() {
    const C = window.WUCloud || { enabled: false };
    document.body.classList.add("gated");
    $app.innerHTML = `
      <section class="welcome">
        <div class="welcome-intro">
          <h1>ฝึกศัพท์อังกฤษ<br>วันละนิด จำได้นาน</h1>
          <p>เรียนคำใหม่ ทบทวนตามรอบที่ช่วยให้จำ และเล่นเกมฝึกศัพท์ 500 คำ ตั้งแต่ระดับ A1 ถึง C1</p>
          <p class="welcome-sample">I want to <mark class="hl hl-anim">improve</mark> my English.</p>
          <ul class="perks">
            <li><span class="perk-ic">${IC.devices}</span><div><b>เล่นต่อได้ทุกเครื่อง</b><span>เริ่มบนมือถือ แล้วไปต่อบนคอมได้ทันที</span></div></li>
            <li><span class="perk-ic">${IC.cloud}</span><div><b>ความคืบหน้าไม่หาย</b><span>เก็บไว้ในบัญชี เปลี่ยนเครื่องก็ยังอยู่ครบ</span></div></li>
          </ul>
        </div>
        <div class="welcome-side">
          <div class="auth-box">${authFormHTML(C)}</div>
          <div class="guest-box">
            <button class="btn ghost guest-btn" id="tryGuest">ลองใช้ก่อน ไม่ต้องสมัคร</button>
            <span>ความคืบหน้าจะเก็บไว้ในเบราว์เซอร์นี้ และรวมเข้าบัญชีให้เมื่อสมัครภายหลัง</span>
          </div>
        </div>
      </section>`;
    bindAuth(C, renderWelcome);
    $app.querySelector("#tryGuest").addEventListener("click", () => {
      try { localStorage.setItem(GUEST_OK, "1"); } catch (e) {}
      document.body.classList.remove("gated");
      if (!location.hash || location.hash === "#account") location.hash = "home"; else renderPage();
    });
  }

  function renderPage() {
    if (player) { player.destroy(); player = null; }
    if (mg) { mg.destroy(); mg = null; }
    stopSession();
    document.body.classList.remove("in-session");
    if (needGate()) { renderWelcome(); return; }
    document.body.classList.remove("gated");
    if (!renderPage._patchChecked) { renderPage._patchChecked = true; setTimeout(maybeShowPatch, 900); }
    document.querySelectorAll(".confetti, .float-xp").forEach((el) => el.remove());
    const page = currentPage();
    document.querySelectorAll("[data-go]").forEach((n) => {
      if (n.classList.contains("navlink") || n.classList.contains("tab")) {
        n.classList.toggle("active", n.dataset.go === page);
        if (n.dataset.go === page) n.setAttribute("aria-current", "page"); else n.removeAttribute("aria-current");
      }
    });
    ({ home: renderHome, practice: renderPractice, library: renderLibrary, progress: renderProgress, account: renderAccount })[page]();
    document.getElementById("accountBtn").classList.toggle("active", page === "account");
    renderHUD();
    window.scrollTo(0, 0);
  }
  function go(view) {
    sfx.page();
    if (currentPage() === view && location.hash) renderPage();
    else location.hash = view;
  }
  window.addEventListener("hashchange", renderPage);
  const setNav = () => {};

  // ---------------- shared bits ----------------
  let wotdOffset = 0, homeAnimated = false;
  function wordOfDay() {
    const d = new Date();
    const seed = d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate();
    return ALL_WORDS[(seed * 7919 + wotdOffset) % ALL_WORDS.length];
  }
  function highlight(sentence, word, cls) {
    const re = new RegExp("\\b(" + word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")\\b", "i");
    return esc(sentence).replace(re, `<mark class="hl ${cls || ""}">$1</mark>`);
  }
  const CHEV = '<svg class="chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>';
  const SPK = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg>';
  const CLOCK = '<svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/></svg>';
  const PLAY = '<svg width="34" height="34" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>';
const BOOK = '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6.5C10 5 7 4.5 3 5v13c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V5c-4-.5-7 0-9 1.5z"/><path d="M12 6.5V19"/></svg>';
  const REPEAT = '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/></svg>';
  const levelName = (id) => LEVELS.find((l) => l.id === id).name;
  const modeTitle = (id) => ({ speed: "ท้าทาย 60 วินาที", learn: "เรียนคำใหม่", review: "ทบทวนคำ" }[id] || (MODES.find((m) => m.id === id) || MODES[1]).title);
  const masteredIn = (id) => poolFor(id).filter((x) => status(x.word) === "mastered").length;
  const levelPct = (id) => Math.round((masteredIn(id) / poolFor(id).length) * 100);

  // ---------------- การ์ดตัวละครผู้เล่น (pixel art) ----------------
  const AVATAR_COLORS = ["#6cb8ff", "#ef5b5b", "#57c27a", "#a98bff", "#ffa94d", "#4a4f5a"];
  const levelTitle = (lv) => lv >= 11 ? "ปรมาจารย์ศัพท์" : lv >= 8 ? "ผู้เชี่ยวชาญ" : lv >= 5 ? "นักท่องศัพท์" : lv >= 3 ? "นักเรียนขยัน" : "มือใหม่";
  let player = null, lastXpSeen = null;
  const playerName = () => { const C = window.WUCloud; const n = C && C.user && (C.user.name || (C.user.email || "").split("@")[0]); return n || "ผู้เล่น"; };
  function playerState() {
    const li = levelInfo(data.xp || 0);
    const due = dueWords().length, daily = dailyCount(), streak = currentStreak();
    const w = wordOfDay();
    const nu = data.settings.level === "ALL" ? null : nextUnit(data.settings.level);
    const h = new Date().getHours();
    const hi = h < 11 ? "อรุณสวัสดิ์" : h < 17 ? "สวัสดี" : h < 21 ? "สวัสดีตอนเย็น" : "ดึกแล้วนะ";
    const m = [];
    if (due) m.push(`มีคำรอทบทวน ${due} คำ ไปทบทวนกัน!`);
    m.push(daily >= DAILY_GOAL ? "ครบเป้าวันนี้แล้ว เก่งมาก!" : `วันนี้ทำไป ${daily}/${DAILY_GOAL} ข้อ อีก ${DAILY_GOAL - daily} ข้อครบเป้า`);
    m.push(`คำวันนี้: ${w.word} แปลว่า ${w.th}`);
    m.push(`อีก ${li.need - li.into} XP จะถึง Lv ${li.lv + 1}`);
    if (streak) m.push(`ฝึกต่อเนื่อง ${streak} วันแล้ว อย่าให้ขาดนะ`);
    if (nu) m.push(`บทต่อไป: ${nu.title}`);
    if (festiveOn()) m.push("Merry Christmas! ลองบทคริสต์มาสดูไหม");
    m.push("Practice makes perfect!", "Let's learn some words!", "แตะพื้นเพื่อให้ฉันเดินไปตรงนั้นได้นะ");
    return {
      color: data.settings.avatarColor || AVATAR_COLORS[0],
      outfit: unlocked(data.settings.outfit) ? data.settings.outfit || "" : "",
      kind: data.settings.avatarKind || "boy",
      xmas: festiveOn(),
      dark: document.documentElement.dataset.theme === "dark",
      messages: m,
      greeting: `${hi} ${playerName()}! ${due ? `มีคำรอทบทวน ${due} คำ` : daily >= DAILY_GOAL ? "วันนี้ครบเป้าแล้ว" : "มาฝึกศัพท์กัน"}`,
      wakeLine: "หาวว... ตื่นแล้ว! มาฝึกกันต่อ",
    };
  }
  function playerCard() {
    const li = levelInfo(data.xp || 0);
    const color = data.settings.avatarColor || AVATAR_COLORS[0];
    return `<section class="player-card" aria-label="ตัวละครของคุณ">
      <div class="pc-stage">
        <canvas role="img" aria-label="ตัวละครของคุณกำลังเดินเล่น แตะตัวละครเพื่อคุยด้วย หรือแตะพื้นเพื่อให้เดินไป"></canvas>
        <div class="pc-bubble" role="status" aria-live="polite"></div>
      </div>
      <div class="pc-info">
        <div class="pc-id">
          <canvas class="pc-face" width="16" height="14" aria-hidden="true"></canvas>
          <div><b>${esc(playerName())}</b><span>${levelTitle(li.lv)}</span></div>
        </div>
        <div class="pc-xp">
          <div class="pc-xp-top"><span class="pc-lv">Lv ${li.lv}</span><span>${li.into} / ${li.need} XP</span></div>
          <span class="xpbar big"><span style="width:${(li.into / li.need) * 100}%"></span></span>
        </div>
        <div class="pc-color-wrap">
          <button class="pc-color" id="pcColor" aria-label="เปลี่ยนสีเสื้อตัวละคร" aria-expanded="false" style="--sw:${color}"><span></span></button>
          <div class="pc-colors" role="group" aria-label="แต่งตัวละคร">
            <p class="pcp-h">ตัวละคร</p>
            <div class="pcp-kinds">
              ${[["boy", "ผู้ชาย"], ["girl", "ผู้หญิง"]].map(([k, n]) => `<button class="pcp-kind ${(data.settings.avatarKind || "boy") === k ? "on" : ""}" data-kind="${k}"><canvas width="16" height="14" data-face="${k}" aria-hidden="true"></canvas>${n}</button>`).join("")}
            </div>
            <p class="pcp-h">สีเสื้อ</p>
            <div class="pcp-sw">${AVATAR_COLORS.map((c) => `<button class="${c === color ? "on" : ""}" data-avc="${c}" style="--sw:${c}" aria-label="สี ${c}"></button>`).join("")}</div>
            ${isXmasSeason() || missionDays() ? `<p class="pcp-h">ชุดแต่งตัว</p>
            <div class="pcp-outfits">
              <button class="pcp-of ${!data.settings.outfit ? "on" : ""}" data-outfit="">ไม่ใส่</button>
              ${REWARDS.map((r) => `<button class="pcp-of ${data.settings.outfit === r.id && unlocked(r.id) ? "on" : ""}" data-outfit="${r.id}" ${unlocked(r.id) ? "" : `disabled title="ทำภารกิจมินิเกมให้ครบ ${r.need} วันเพื่อปลดล็อก"`}>${r.name}${unlocked(r.id) ? "" : `<small>ภารกิจ ${r.need} วัน</small>`}</button>`).join("")}
            </div>` : ""}
          </div>
        </div>
      </div>
    </section>`;
  }
  function drawFace() {
    const f = $app.querySelector(".pc-face");
    if (!f || !window.WUPlayer) return;
    const spr = window.WUPlayer.sprite("idle", { color: data.settings.avatarColor || AVATAR_COLORS[0], hat: festiveOn(), blink: false, up: false, outfit: unlocked(data.settings.outfit) ? data.settings.outfit || "" : "", kind: data.settings.avatarKind || "boy" });
    const g = f.getContext("2d"); g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, 16, 14); g.drawImage(spr, 0, 0, 16, 14, 0, 0, 16, 14);
  }
  function mountPlayer() {
    const el = $app.querySelector(".player-card");
    if (!el || !window.WUPlayer) return;
    player = window.WUPlayer.mount(el, playerState);
    drawFace();
    const btn = el.querySelector("#pcColor"), pop = el.querySelector(".pc-colors");
    btn.addEventListener("click", () => { const open = !pop.classList.contains("open"); pop.classList.toggle("open", open); btn.setAttribute("aria-expanded", open); });
    el.querySelectorAll("[data-avc]").forEach((b) => b.addEventListener("click", () => {
      data.settings.avatarColor = b.dataset.avc; persist();
      el.querySelectorAll("[data-avc]").forEach((x) => x.classList.toggle("on", x === b));
      btn.style.setProperty("--sw", b.dataset.avc);
      pop.classList.remove("open"); btn.setAttribute("aria-expanded", "false");
      player.refresh(); drawFace(); player.celebrate(); player.say("เสื้อใหม่ สวยไหม?");
    }));
    el.querySelectorAll("[data-face]").forEach((c) => {
      const spr = window.WUPlayer.sprite("idle", { color: data.settings.avatarColor || AVATAR_COLORS[0], hat: false, kind: c.dataset.face });
      const g2 = c.getContext("2d"); g2.imageSmoothingEnabled = false; g2.drawImage(spr, 0, 3, 16, 14, 0, 0, 16, 14);
    });
    el.querySelectorAll("[data-kind]").forEach((b) => b.addEventListener("click", () => {
      data.settings.avatarKind = b.dataset.kind; persist();
      el.querySelectorAll("[data-kind]").forEach((x) => x.classList.toggle("on", x === b));
      player.refresh(); drawFace(); player.celebrate(); player.say(b.dataset.kind === "girl" ? "สวัสดีค่ะ! มาฝึกศัพท์กัน" : "สวัสดีครับ! มาฝึกศัพท์กัน");
    }));
    el.querySelectorAll("[data-outfit]").forEach((b) => b.addEventListener("click", () => {
      data.settings.outfit = b.dataset.outfit; persist();
      el.querySelectorAll("[data-outfit]").forEach((x) => x.classList.toggle("on", x === b));
      pop.classList.remove("open"); btn.setAttribute("aria-expanded", "false");
      player.refresh(); drawFace(); player.celebrate(); player.say(b.dataset.outfit ? "ชุดใหม่ เท่ไหม?" : "กลับมาชุดเดิมแล้ว");
    }));
    document.addEventListener("pointerdown", function closePop(e) { if (!el.isConnected) { document.removeEventListener("pointerdown", closePop); return; } if (!e.target.closest(".pc-color-wrap")) { pop.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); } });
    el._onPoke = () => sfx.select();
    // กลับมาหน้าแรกหลังเล่นได้ XP: ตัวละครดีใจ
    const xp = data.xp || 0;
    if (lastXpSeen != null && xp > lastXpSeen) setTimeout(() => { player.celebrate(); player.say(`เย้! ได้ +${xp - lastXpSeen} XP`); }, 700);
    lastXpSeen = xp;
  }

  function todayPanel() {
    const streak = currentStreak();
    const daily = dailyCount();
    const goalPct = Math.min(1, daily / DAILY_GOAL);
    const li = levelInfo(data.xp || 0);
    const mastered = ALL_WORDS.filter((w) => status(w.word) === "mastered").length;
    const C = 2 * Math.PI * 27;
    return `<section class="today">
        <div class="goal">
          <svg class="ring" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
            <circle cx="32" cy="32" r="27" fill="none" style="stroke:var(--ring-track, var(--paper))" stroke-width="7"/>
            <circle cx="32" cy="32" r="27" fill="none" style="stroke:var(--ink)" stroke-width="7" stroke-linecap="round"
              stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - goalPct)}" transform="rotate(-90 32 32)"/>
          </svg>
          <div><b>${Math.min(daily, DAILY_GOAL)} / ${DAILY_GOAL}</b><span>${daily >= DAILY_GOAL ? "ครบเป้าวันนี้แล้ว" : "เป้าหมายวันนี้ (ข้อ)"}</span></div>
        </div>
        <div class="today-item"><b>${streak} <small>วัน</small></b><span>ฝึกต่อเนื่อง</span></div>
        <div class="today-item"><b>${learnedCount()} <small>/ ${ALL_WORDS.length}</small></b><span>คำที่เรียนแล้ว</span></div>
      </section>`;
  }

  function studyBlock() {
    const due = dueWords().length;
    const level = data.settings.level;
    const fresh = poolFor(level).filter((w) => !data.words[w.word]).length;
    const nu = level === "ALL" ? null : nextUnit(level);
    return `<section class="study">
        <button class="study-btn review ${due ? "has-due" : ""}" id="reviewBtn" ${due ? "" : "disabled"}>
          <span class="quick-icon">${REPEAT}</span>
          <span><b>ทบทวนวันนี้${due ? ` <em class="due-count">${due}</em>` : ""}</b>
          <span>${due ? "คำที่ถึงเวลาทบทวนแล้ว ทบทวนก่อนจะลืม" : learnedCount() ? "ทบทวนครบแล้ว พรุ่งนี้ค่อยกลับมาใหม่" : "เรียนคำใหม่ก่อน แล้วคำจะมารอให้ทบทวนที่นี่"}</span></span>
        </button>
        <button class="study-btn learn" id="learnBtn">
          <span class="quick-icon">${BOOK}</span>
          <span><b>เรียนคำใหม่</b><span>${nu ? `ต่อที่ ${level} บทที่ ${nu.no} ${esc(nu.title)}, เหลือ ${unitStats(nu).fresh} คำ` : fresh ? `ระดับ ${levelName(level)} เหลือคำใหม่อีก ${fresh} คำ` : `เรียนครบทุกคำในระดับ ${levelName(level)} แล้ว ลองเลือกระดับอื่น`}</span></span>
        </button>
      </section>`;
  }
  function bindStudy() {
    const r = $app.querySelector("#reviewBtn");
    if (r) r.addEventListener("click", () => startSession("review"));
    const l = $app.querySelector("#learnBtn");
    if (l) l.addEventListener("click", () => { const nu = nextUnit(data.settings.level); openSetup({ mode: "learn", unit: nu ? nu.id : null }); });
  }

  // ---------------- page: home ----------------
  function renderHome() {
    const w = wordOfDay();
    const anim = homeAnimated ? "" : "hl-anim";
    homeAnimated = true;
    const streak = currentStreak();
    const first = (data.totalAnswered || 0) === 0;
    const lastMode = data.settings.lastMode || "en2th";
    const level = data.settings.level;
    const title = first ? "ยินดีต้อนรับสู่ WordUp" : streak > 0 ? `ฝึกต่อเนื่อง ${streak} วันแล้ว` : "กลับมาฝึกต่อกัน";
    const speedBest = data.best[level + ":speed"];

    $app.innerHTML = `
      ${playerCard()}
      <h1 class="page-title">${title}</h1>
      <p class="page-sub">${first ? "เริ่มจาก \"เรียนคำใหม่\" วันละ 5 คำ แล้วกลับมาทบทวนตามที่ระบบนัด จะจำศัพท์ได้นานขึ้นมาก" : "ทำให้ครบเป้าวันละ " + DAILY_GOAL + " ข้อ เพื่อรักษาสถิติฝึกต่อเนื่อง"}</p>
      ${xmasBanner()}
      ${miniCard()}

      ${todayPanel()}

      <h2 class="block-title">เรียนและทบทวน</h2>
      ${studyBlock()}

      <h2 class="block-title">เกมฝึกศัพท์</h2>
      <section class="quick">
        <button class="quick-btn primary" id="startBtn">
          <span class="quick-icon">${PLAY}</span>
          <span><b>เริ่มฝึก</b><span>เลือกระดับ วิธีฝึก และจำนวนข้อที่อยากเล่น</span></span>
        </button>
        <button class="quick-btn challenge-btn" id="quickSpeed">
          <span class="quick-icon">${CLOCK}</span>
          <span><b>ท้าทาย 60 วินาที</b><span>${speedBest != null ? `สถิติของคุณ ${speedBest} ข้อ` : "ตอบให้ได้มากที่สุดก่อนหมดเวลา"}</span></span>
        </button>
        ${first ? "" : `<button class="quick-link" id="continue">ฝึกต่อแบบเดิม: ${modeTitle(lastMode)} ${esc(scopeName(level, data.settings.unit))}, ${data.settings.count} ข้อ ${CHEV}</button>`}
      </section>

      <section class="wotd card-soft">
        <div class="tags"><span class="tag">คำประจำวัน</span><span class="tag">${w.level}</span></div>
        <h2 class="headword">${esc(w.word)}</h2>
        <div class="entry-line"><span class="pos-i">${esc(w.pos)}</span><span>${esc(w.th)}</span></div>
        <p class="example">${highlight(w.ex, w.word, anim)}</p>
        <div class="entry-actions">
          ${canSpeak ? `<button class="btn ghost" data-speak="${esc(w.word)}">${SPK} ฟังเสียง</button>` : ""}
          <button class="btn ghost" id="nextWord">สุ่มคำอื่น</button>
        </div>
      </section>
    `;
    bindSpeak();
    $app.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => go(b.dataset.go)));
    bindStudy();
    bindXmasBanner();
    bindMiniCard();
    mountPlayer();
    $app.querySelector("#startBtn").addEventListener("click", () => openSetup());
    $app.querySelector("#quickSpeed").addEventListener("click", () => openSetup({ mode: "speed" }));
    const cont = $app.querySelector("#continue");
    if (cont) cont.addEventListener("click", () => startSession(lastMode));
    $app.querySelector("#nextWord").addEventListener("click", () => { wotdOffset += 1; homeAnimated = false; renderHome(); });
  }

  // ---------------- units (บทเรียน) ----------------
  let unitLevel = null;
  function unitsSection() {
    if (!unitLevel || unitLevel === "ALL") unitLevel = data.settings.level === "ALL" ? "A1" : data.settings.level;
    const units = UNITS[unitLevel] || [];
    const nu = nextUnit(unitLevel);
    return `<section class="section units">
      <div class="section-head">
        <div><h2>บทเรียน</h2><p>เลือกบทไหนก่อนก็ได้ บทที่มีป้าย "บทถัดไป" คือบทที่ควรเรียนต่อ</p></div>
        <div class="seg" role="group" aria-label="ระดับของบทเรียน">${LEVELS.filter((l) => l.id !== "ALL").map((l) => `<button class="${l.id === unitLevel ? "active" : ""}" data-ulv="${l.id}">${l.name}</button>`).join("")}</div>
      </div>
      <div class="unit-cards">
        ${units.map((u) => {
          const st = unitStats(u);
          const done = st.n && st.mastered === st.n;
          const isNext = nu && nu.id === u.id;
          return `<button class="unit-card ${done ? "done" : ""} ${isNext ? "next" : ""} ${u.special ? "special-" + u.special : ""}" data-unit="${u.id}">
            <span class="unit-top"><span class="u-no">${u.no}</span>${isNext ? `<span class="u-tag">บทถัดไป</span>` : done ? `<span class="u-tag done">จำได้ครบ</span>` : st.fresh === 0 ? `<span class="u-tag seen">เรียนครบแล้ว</span>` : ""}</span>
            <b class="u-title">${esc(u.title)}</b>
            <span class="u-sample">${u.words.slice(0, 4).map((w) => esc(w.word)).join(", ")}…</span>
            <span class="u-bar" title="จำได้ ${st.mastered}, เรียนแล้ว ${st.learned} จาก ${st.n} คำ"><span class="seg-m" style="width:${(st.mastered / st.n) * 100}%"></span><span class="seg-l" style="width:${((st.learned - st.mastered) / st.n) * 100}%"></span></span>
            <span class="u-meta">เรียนแล้ว ${st.learned}/${st.n} คำ</span>
          </button>`;
        }).join("")}
      </div>
    </section>`;
  }
  function bindUnits(rerender) {
    $app.querySelectorAll("[data-ulv]").forEach((b) => b.addEventListener("click", () => { unitLevel = b.dataset.ulv; rerender(); }));
    $app.querySelectorAll("[data-unit]").forEach((b) => b.addEventListener("click", () => {
      const u = unitOf(b.dataset.unit);
      openSetup({ level: u.level, unit: u.id, mode: unitStats(u).fresh ? "learn" : (data.settings.lastMode || "en2th") });
    }));
  }

  // ---------------- page: practice ----------------
  function renderPractice() {
    const level = data.settings.level;
    const speedBest = data.best[level + ":speed"];
    $app.innerHTML = `
      <h1 class="page-title">ฝึก</h1>
      <p class="page-sub">เรียนคำใหม่และทบทวนตามรอบเพื่อให้จำได้นาน แล้วใช้เกมด้านล่างฝึกให้แม่นขึ้น</p>

      <h2 class="block-title">เรียนและทบทวน</h2>
      ${studyBlock()}

      ${unitsSection()}

      <h2 class="block-title">เกมฝึกศัพท์</h2>
      ${miniCard()}
      <button class="quick-btn primary wide" id="startBtn">
        <span class="quick-icon">${PLAY}</span>
        <span><b>เริ่มฝึก</b><span>ตอนนี้ตั้งไว้ที่ ${esc(scopeName(level, data.settings.unit))}, ${data.settings.count} ข้อต่อรอบ</span></span>
      </button>

      <section class="section">
        <div class="section-head"><div><h2>โหมดทั้งหมด</h2><p>คะแนนดีที่สุดที่แสดงเป็นของระดับ ${levelName(level)}</p></div></div>
        <button class="challenge" data-mode="speed">
          <span class="challenge-clock" aria-hidden="true">${CLOCK}</span>
          <span class="challenge-text"><b>ท้าทาย 60 วินาที</b><span>ตอบให้ถูกมากที่สุดก่อนหมดเวลา ยิ่งตอบถูกติดกันยิ่งได้ XP เยอะ</span></span>
          <span class="challenge-best">${speedBest != null ? `สถิติ <b>${speedBest}</b> ข้อ` : "ยังไม่มีสถิติ"}</span>
        </button>
        <div class="mode-list">
          ${MODES.map((m) => {
            const best = data.best[level + ":" + m.id];
            return `<button class="mode-row" data-mode="${m.id}">
              <span class="glyph g-${m.id}">${ICONS[m.id]}</span>
              <span><span class="mode-title">${m.title}</span><span class="mode-desc">${m.desc}</span></span>
              <span class="mode-best">${best != null ? `ดีที่สุด <b>${best}%</b>` : "ยังไม่เคยเล่น"}</span>
              ${CHEV}
            </button>`;
          }).join("")}
        </div>
      </section>
    `;
    bindStudy();
    bindUnits(renderPractice);
    bindMiniCard();
    $app.querySelector("#startBtn").addEventListener("click", () => openSetup());
    $app.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => openSetup({ mode: b.dataset.mode })));
  }

  // ---------------- setup sheet (choose level, mode, count) ----------------
  const ALL_MODES = () => [{ id: "learn", title: "เรียนคำใหม่" }, { id: "speed", title: "ท้าทาย 60 วินาที", desc: "แข่งกับเวลา" }].concat(MODES);
  const LEARN_COUNTS = [5, 10, 15];
  // ปิดหน้าต่างตั้งค่าแบบมีอนิเมชั่นเลื่อนลง (fast = ปิดเร็วตอนกดเริ่มเล่น)
  function closeSheet(fast) {
    const dlg = document.getElementById("setup");
    if (!dlg || !dlg.open || dlg.classList.contains("closing")) return;
    if (fast || !motionOK()) { dlg.close(); return; }
    dlg.classList.add("closing");
    setTimeout(() => { dlg.classList.remove("closing"); dlg.close(); }, 200);
  }
  function openSetup(preset = {}) {
    const startLevel = preset.level || data.settings.level;
    const draft = {
      level: startLevel,
      unit: preset.unit !== undefined ? preset.unit : (unitOf(data.settings.unit) && unitOf(data.settings.unit).level === startLevel ? data.settings.unit : null),
      mode: preset.mode || data.settings.lastMode || "en2th",
      count: data.settings.count,
      learnCount: data.settings.learnCount || 5,
    };
    let dlg = document.getElementById("setup");
    if (!dlg) {
      dlg = document.createElement("dialog");
      dlg.id = "setup";
      dlg.className = "sheet";
      dlg.setAttribute("aria-labelledby", "setupTitle");
      document.body.appendChild(dlg);
      dlg.addEventListener("click", (e) => { if (e.target === dlg) closeSheet(); });
      dlg.addEventListener("cancel", (e) => { e.preventDefault(); closeSheet(); });
      dlg.addEventListener("close", () => { document.body.classList.remove("sheet-open"); if (!dlg._starting) sfx.close(); dlg._starting = false; });
    }
    const draw = () => {
      const prevBody = dlg.querySelector(".sheet-body");
      const keepScroll = prevBody ? prevBody.scrollTop : 0;
      const speed = draft.mode === "speed";
      const learn = draft.mode === "learn";
      const n = scopePool(draft.level, draft.unit).length;
      const fresh = scopePool(draft.level, draft.unit).filter((w) => !data.words[w.word]).length;
      const units = UNITS[draft.level] || [];
      const nu = nextUnit(draft.level);
      dlg.innerHTML = `
        <div class="sheet-inner">
          <div class="sheet-head">
            <h2 id="setupTitle">ตั้งค่าก่อนเริ่มฝึก</h2>
            <button class="back" id="closeSetup" aria-label="ปิด"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
          </div>
          <div class="sheet-body">
            <fieldset class="pick">
              <legend><span class="step-no">1</span>เลือกระดับ</legend>
              <div class="level-grid">
                ${LEVELS.map((l) => {
                  const p = poolFor(l.id);
                  const m = p.filter((x) => status(x.word) === "mastered").length;
                  return `<button type="button" class="opt ${draft.level === l.id ? "on" : ""}" data-pl="${l.id}" aria-pressed="${draft.level === l.id}">
                    <b>${l.name}</b><span>${l.desc || "สุ่มจากทุกระดับ"}</span><small>จำได้ ${m}/${p.length}</small>
                  </button>`;
                }).join("")}
              </div>
            </fieldset>
            ${units.length ? `<fieldset class="pick">
              <legend><span class="step-no">2</span>เลือกบท</legend>
              <div class="unit-grid">
                <button type="button" class="opt unit-opt ${!draft.unit ? "on" : ""}" data-pu="" aria-pressed="${!draft.unit}"><b>ทั้งระดับ</b><small>${poolFor(draft.level).length} คำ</small></button>
                ${units.map((u) => { const st = unitStats(u); return `<button type="button" class="opt unit-opt ${draft.unit === u.id ? "on" : ""} ${nu && nu.id === u.id ? "is-next" : ""}" data-pu="${u.id}" aria-pressed="${draft.unit === u.id}">
                  <b><span class="u-no">${u.no}</span>${esc(u.title)}</b><small>เรียนแล้ว ${st.learned}/${st.n}${st.n && st.mastered === st.n ? " · จำได้ครบ" : ""}</small>
                </button>`; }).join("")}
              </div>
            </fieldset>` : ""}
            <fieldset class="pick">
              <legend><span class="step-no">${units.length ? 3 : 2}</span>เลือกวิธีฝึก</legend>
              <div class="mode-grid">
                ${ALL_MODES().map((m) => `<button type="button" class="opt mode-opt ${draft.mode === m.id ? "on" : ""} ${m.id === "speed" || m.id === "learn" ? "is-speed" : ""}" data-pm="${m.id}" aria-pressed="${draft.mode === m.id}">
                  <span class="glyph g-${m.id}">${m.id === "speed" ? CLOCK.replace(/36/g, "22") : m.id === "learn" ? BOOK.replace(/30/g, "22") : ICONS[m.id]}</span><b>${m.title}</b>
                </button>`).join("")}
              </div>
            </fieldset>
            <fieldset class="pick">
              <legend><span class="step-no">${units.length ? 4 : 3}</span>${learn ? "จำนวนคำใหม่" : "จำนวนข้อ"}</legend>
              ${learn
                ? (fresh
                  ? `<div class="seg big" role="group" aria-label="จำนวนคำใหม่">${LEARN_COUNTS.map((c) => `<button type="button" class="${draft.learnCount === c ? "active" : ""}" data-plc="${c}">${c} คำ</button>`).join("")}</div>
                     <p class="pick-note">${draft.unit ? "บทนี้" : "ระดับนี้"}เหลือคำที่ยังไม่เคยเรียน ${fresh} คำ${!draft.unit && nu ? ` ระบบจะเริ่มจากบทที่ ${nu.no} ${esc(nu.title)} ก่อน` : ""} สอนทีละคำ แล้วทดสอบจนตอบถูกครบทุกคำ</p>`
                  : `<p class="pick-note warn">เรียนครบทุกคำใน${draft.unit ? "บทนี้" : "ระดับนี้"}แล้ว ลองเลือก${draft.unit ? "บท" : "ระดับ"}อื่น หรือเล่นเกมเพื่อทบทวน</p>`)
                : speed
                ? `<p class="pick-note">โหมดนี้ไม่จำกัดจำนวนข้อ ตอบได้เรื่อยๆ จนครบ 60 วินาที</p>`
                : `<div class="seg big" role="group" aria-label="จำนวนข้อ">${COUNTS.map((c) => `<button type="button" class="${draft.count === c ? "active" : ""}" data-pc="${c}">${c} ข้อ</button>`).join("")}</div>
                   ${draft.count > n ? `<p class="pick-note">${draft.unit ? "บทนี้" : "ระดับนี้"}มี ${n} คำ จะได้เล่น ${n} ข้อ</p>` : ""}`}
            </fieldset>
          </div>
          <div class="sheet-foot">
            <p class="summary">${modeTitle(draft.mode)}<br><span>${esc(scopeName(draft.level, draft.unit))}, ${speed ? "60 วินาที" : learn ? Math.min(draft.learnCount, fresh) + " คำใหม่" : Math.min(draft.count, n) + " ข้อ"}</span></p>
            <button class="btn big-start" id="goStart" ${learn && !fresh ? "disabled" : ""}>${PLAY.replace(/34/g, "18")} เริ่มฝึก</button>
          </div>
        </div>`;
      dlg.querySelector(".sheet-body").scrollTop = keepScroll;
      dlg.querySelector("#closeSetup").addEventListener("click", () => closeSheet());
      dlg.querySelectorAll("[data-pu]").forEach((b) => b.addEventListener("click", () => { draft.unit = b.dataset.pu || null; draw(); dlg.querySelector(`[data-pu="${draft.unit || ""}"]`).focus({ preventScroll: true }); }));
      dlg.querySelectorAll("[data-pl]").forEach((b) => b.addEventListener("click", () => { if (draft.level !== b.dataset.pl) draft.unit = null; draft.level = b.dataset.pl; draw(); dlg.querySelector(`[data-pl="${draft.level}"]`).focus({ preventScroll: true }); }));
      dlg.querySelectorAll("[data-pm]").forEach((b) => b.addEventListener("click", () => { draft.mode = b.dataset.pm; draw(); dlg.querySelector(`[data-pm="${draft.mode}"]`).focus({ preventScroll: true }); }));
      dlg.querySelectorAll("[data-plc]").forEach((b) => b.addEventListener("click", () => { draft.learnCount = +b.dataset.plc; draw(); dlg.querySelector(`[data-plc="${draft.learnCount}"]`).focus({ preventScroll: true }); }));
      dlg.querySelectorAll("[data-pc]").forEach((b) => b.addEventListener("click", () => { draft.count = +b.dataset.pc; draw(); dlg.querySelector(`[data-pc="${draft.count}"]`).focus({ preventScroll: true }); }));
      dlg.querySelector("#goStart").addEventListener("click", () => {
        data.settings.level = draft.level;
        data.settings.unit = draft.unit || null;
        data.settings.count = draft.count;
        data.settings.learnCount = draft.learnCount;
        persist();
        dlg._starting = true;
        closeSheet(true);
        startSession(draft.mode);
      });
    };
    draw();
    document.body.classList.add("sheet-open");
    sfx.open();
    if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
    // กันพลาด: ถ้าเบราว์เซอร์ไหนวาดหน้าต่างออกมาสูง 0 (เหลือแต่พื้นหลังเบลอ) ให้บังคับแสดงแบบปกติ
    requestAnimationFrame(() => {
      if (dlg.open && dlg.getBoundingClientRect().height < 40) { dlg.style.display = "block"; dlg.style.overflow = "auto"; }
    });
    dlg.querySelector(".sheet-body").scrollTop = 0;
    dlg.querySelector("#goStart").focus({ preventScroll: true });
  }

  // ---------------- page: progress ----------------
  function renderProgress() {
    const li = levelInfo(data.xp || 0);
    const lvls = LEVELS.filter((l) => l.id !== "ALL");
    const modes = MODES.map((m) => ({ id: m.id, title: m.title })).concat([{ id: "speed", title: "ท้าทาย 60 วินาที" }]);
    const have = data.badges || [];
    $app.innerHTML = `
      <h1 class="page-title">ความสำเร็จ</h1>
      <p class="page-sub">ดูพัฒนาการ สถิติ และเหรียญรางวัลของคุณ</p>

      ${todayPanel()}

      <section class="section">
        <div class="section-head"><div><h2>ภาพรวม</h2></div></div>
        <div class="stat-grid">
          <div><b>${data.xp || 0}</b><span>XP สะสม</span></div>
          <div><b>${learnedCount()}</b><span>คำที่เรียนแล้ว</span></div>
          <div><b>${dueWords().length}</b><span>ต้องทบทวนวันนี้</span></div>
          <div><b>${data.totalAnswered || 0}</b><span>ข้อที่ทำทั้งหมด</span></div>
          <div><b>×${data.bestCombo || 0}</b><span>คอมโบสูงสุด</span></div>
          <div><b>${have.length} / ${BADGES.length}</b><span>เหรียญรางวัล</span></div>
        </div>
      </section>

      <section class="section">
        <div class="section-head"><div><h2>ความคืบหน้าแต่ละระดับ</h2><p>คำจะนับว่า "จำได้แล้ว" เมื่อทบทวนตามรอบผ่านมาแล้ว ${MASTER_BOX} ครั้ง (ใช้เวลาประมาณ 10 วันขึ้นไป)</p></div></div>
        <div class="level-bars">
          ${lvls.map((l) => {
            const p = poolFor(l.id), n = p.length;
            const m = p.filter((x) => status(x.word) === "mastered").length;
            const g = p.filter((x) => status(x.word) === "learning").length;
            return `<div class="lbar">
              <span class="lbar-name">${l.name}</span>
              <span class="lbar-track" title="จำได้ ${m}, กำลังเรียนรู้ ${g}, ยังไม่เคยฝึก ${n - m - g}">
                <span class="seg-m" style="width:${(m / n) * 100}%"></span><span class="seg-l" style="width:${(g / n) * 100}%"></span>
              </span>
              <span class="lbar-num">${m}/${n}</span>
            </div>`;
          }).join("")}
          <div class="legend"><span><i class="dot mastered"></i> จำได้แล้ว</span><span><i class="dot learning"></i> กำลังเรียนรู้</span><span><i class="dot"></i> ยังไม่เคยเรียน</span></div>
        </div>
      </section>

      <section class="section">
        <div class="section-head"><div><h2>คะแนนดีที่สุด</h2><p>เปอร์เซ็นต์ที่ตอบถูกในแต่ละโหมด ส่วนโหมด 60 วินาทีนับเป็นจำนวนข้อ</p></div></div>
        <div class="scroll">
          <table class="best-table">
            <thead><tr><th>โหมด</th>${lvls.map((l) => `<th>${l.name}</th>`).join("")}<th>รวม</th></tr></thead>
            <tbody>
              ${modes.map((m) => `<tr><td>${m.title}</td>${lvls.concat([{ id: "ALL" }]).map((l) => {
                const v = data.best[l.id + ":" + m.id];
                return `<td class="${v == null ? "na" : ""}">${v == null ? "–" : m.id === "speed" ? v : v + "%"}</td>`;
              }).join("")}</tr>`).join("")}
            </tbody>
          </table>
        </div>
      </section>

      <section class="section">
        <div class="section-head"><div><h2>เหรียญรางวัล</h2><p>ได้แล้ว ${have.length} จาก ${BADGES.length} เหรียญ</p></div></div>
        <div class="badges">${BADGES.map((b) => badgeHTML(b, have.includes(b.id))).join("")}</div>
      </section>
    `;
  }

  // ---------------- session ----------------

  function startSession(mode) {
    if (player) { player.destroy(); player = null; }
    stopSession();
    document.body.classList.add("in-session");
    if (!["speed", "learn", "review"].includes(mode)) { data.settings.lastMode = mode; persist(); }
    const level = data.settings.level;
    const unit = unitOf(data.settings.unit) && unitOf(data.settings.unit).level === level ? data.settings.unit : null;
    const speed = mode === "speed";
    let words;
    if (speed) words = shuffle(scopePool(level, unit));
    else if (mode === "learn") {
      // ไม่ได้เลือกบท: เรียงตามบท เรียนบทที่ค้างอยู่ให้จบก่อนขึ้นบทถัดไป
      const ordered = unit ? scopePool(level, unit) : level === "ALL" ? shuffle(ALL_WORDS) : (UNITS[level] || []).flatMap((u) => u.words);
      words = ordered.filter((w) => !data.words[w.word]).slice(0, data.settings.learnCount || 5);
      words = shuffle(words);
    }
    else if (mode === "review") words = shuffle(dueWords().sort((a, b) => data.words[a.word].due - data.words[b.word].due).slice(0, 20));
    else words = pickWords(level, data.settings.count, unit);
    if (!words.length) { document.body.classList.remove("in-session"); return renderPage(); }
    S = { mode, level, unit, words, i: 0, correct: 0, wrong: [], answered: false, combo: 0, maxCombo: 0, xp: 0, levelUp: 0, answeredN: 0,
      requeue: mode === "learn" || mode === "review", retry: [], set: words.slice(), skipped: [] };
    sfx.start();
    if (mode === "learn") { S.phase = "intro"; S.introI = 0; renderLearnIntro(); window.scrollTo(0, 0); return; }
    if (speed) {
      S.endAt = Date.now() + 60000;
      S.timer = setInterval(() => {
        const left = Math.max(0, S.endAt - Date.now());
        const bar = $app.querySelector(".progress > span");
        const ct = $app.querySelector("#timeLeft");
        if (bar) bar.style.width = (left / 60000) * 100 + "%";
        if (ct) ct.textContent = Math.ceil(left / 1000) + " วิ";
        if (left <= 10000 && bar) bar.parentElement.classList.add("hurry");
        const sec = Math.ceil(left / 1000);
        if (left > 0 && sec <= 10 && sec !== S.lastTick) { S.lastTick = sec; sec <= 3 ? sfx.tock() : sfx.tick(); }
        if (left <= 0) { clearInterval(S.timer); S.timer = null; sfx.timeup(); renderResult(); }
      }, 100);
    }
    renderQuestion();
    window.scrollTo(0, 0);
  }

  function sessionHead() {
    const speed = S.mode === "speed";
    const pct = speed ? (Math.max(0, S.endAt - Date.now()) / 60000) * 100 : (S.i / S.words.length) * 100;
    const combo = S.combo >= 2 ? `<span class="combo-chip">คอมโบ ×${S.combo}</span>` : "";
    return `<div class="session-head ${speed ? "speed" : ""}">
      <button class="back" id="quit" aria-label="ออก">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
      </button>
      <div class="progress ${speed && pct <= 16.7 ? "hurry" : ""}"><span style="width:${pct}%"></span></div>
      <div class="counter">${speed ? `<span id="timeLeft">${Math.ceil(Math.max(0, S.endAt - Date.now()) / 1000)} วิ</span> <b class="score-chip">${S.correct}</b>` : `${S.i + 1} / ${S.words.length}`}</div>
    </div>
    <div class="combo-row" id="comboRow">${combo}</div>`;
  }

  function bindQuit() {
    $app.querySelector("#quit").addEventListener("click", () => { sfx.close(); renderPage(); });
  }

  function renderQuestion() {
    S.answered = false;
    const w = S.words[S.i];
    let mode = S.mode;
    if (mode === "speed") mode = Math.random() < 0.5 ? "en2th" : "th2en";
    else if (mode === "learn") mode = S.i % 2 ? "th2en" : "en2th";
    else if (mode === "review") {
      const st = data.words[w.word] || { box: 0 };
      const pool = ["en2th", "th2en", "blank"].concat(canSpeak ? ["listen"] : []).concat(st.box >= 2 ? ["spell", "spell"] : []);
      mode = pool[Math.floor(Math.random() * pool.length)];
    }
    switch (mode) {
      case "flash": return renderFlash(w);
      case "en2th": return renderChoice(w, {
        label: "คำนี้แปลว่าอะไร?",
        prompt: `<p class="prompt-word">${esc(w.word)}</p><span class="pos">${esc(w.pos)}</span>${S.mode === "speed" ? "" : speakBtn(w.word)}`,
        field: "th",
      });
      case "th2en": return renderChoice(w, {
        label: "คำภาษาอังกฤษของคำนี้คือ?",
        prompt: `<p class="prompt-thai">${esc(w.th)}</p><span class="pos">${esc(w.pos)}</span>`,
        field: "word",
      });
      case "listen": return renderChoice(w, {
        label: "ฟังแล้วเลือกความหมายที่ถูกต้อง",
        prompt: `<button class="speak-big" id="bigSpeak" aria-label="ฟังอีกครั้ง"><svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg></button><div class="hint">${canSpeak ? "กดเพื่อฟังอีกครั้ง" : "เบราว์เซอร์นี้ไม่รองรับเสียง"}</div>`,
        field: "th",
        autoSpeak: true,
      });
      case "blank": return renderChoice(w, {
        label: "เลือกคำที่เติมลงในช่องว่างได้ถูกต้อง",
        prompt: `<p class="prompt-sentence">${blankSentence(w)}</p>`,
        field: "word",
      });
      case "spell": return renderSpell(w);
    }
  }

  function speakBtn(text) {
    return canSpeak ? `<div><button class="speak" data-speak="${esc(text)}">${SPK} ฟังเสียง</button></div>` : "";
  }
  function bindSpeak(root = $app) {
    root.querySelectorAll("[data-speak]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); speak(b.dataset.speak); }));
  }

  function blankSentence(w) {
    const re = new RegExp("\\b" + w.word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i");
    const parts = w.ex.split(re);
    if (parts.length < 2) return esc(w.ex) + ` <span class="blank"></span>`;
    return esc(parts[0]) + `<span class="blank"></span>` + esc(parts.slice(1).join(w.word));
  }

  function feedbackDetail(w) {
    return `<div class="fb-detail"><span class="w">${esc(w.word)}</span> <span class="pos-i" style="font:italic 14px var(--serif);color:var(--muted)">${esc(w.pos)}</span>&nbsp; ${esc(w.th)}<span class="ex">${highlight(w.ex, w.word)}</span>${w.exTh ? `<span class="ex-th">${esc(w.exTh)}</span>` : ""}</div>`;
  }

  // ----- multiple choice -----
  function renderChoice(w, cfg) {
    const opts = shuffle([w].concat(distractors(w, cfg.field)));
    $app.innerHTML = `
      ${sessionHead()}
      <div class="card">
        <div class="prompt-label">${cfg.label}</div>
        ${cfg.prompt}
      </div>
      <div class="options">
        ${opts.map((o, idx) => `<button class="option ${cfg.field === "word" ? "en" : ""}" data-idx="${idx}"><span class="key">${idx + 1}</span><span>${esc(o[cfg.field])}</span></button>`).join("")}
      </div>
      <div class="feedback" id="fb"></div>
      <div class="next-row" id="nextRow"></div>
      <div class="kbd-hint">กด <kbd>1</kbd>–<kbd>4</kbd> เพื่อเลือก${S.mode === "speed" ? "" : " แล้วกด <kbd>Enter</kbd> ไปข้อถัดไป"}</div>
    `;
    bindQuit(); bindSpeak();
    const big = $app.querySelector("#bigSpeak");
    if (big) big.addEventListener("click", () => speak(w.word, ((data.settings.voiceRate) || 0.9) - 0.05));
    if (cfg.autoSpeak) setTimeout(() => speak(w.word, ((data.settings.voiceRate) || 0.9) - 0.05), 250);

    const buttons = [...$app.querySelectorAll(".option")];
    const choose = (idx) => {
      if (S.answered) return;
      S.answered = true;
      const picked = opts[idx];
      const ok = picked.word === w.word;
      buttons.forEach((b, j) => {
        b.disabled = true;
        if (opts[j].word === w.word) b.classList.add("correct");
        else if (j === idx) b.classList.add("wrong");
      });
      answer(w, ok);
    };
    buttons.forEach((b) => b.addEventListener("click", () => choose(+b.dataset.idx)));
    keyHandler = (e) => {
      if (/^[1-4]$/.test(e.key) && !S.answered) { const n = +e.key - 1; if (n < opts.length) choose(n); }
      else if (e.key === "Enter" && S.answered) next();
    };
  }

  // ----- spelling -----
  function renderSpell(w) {
    const hint = w.word[0] + " " + "_ ".repeat(w.word.length - 1).trim();
    $app.innerHTML = `
      ${sessionHead()}
      <div class="card">
        <div class="prompt-label">พิมพ์คำภาษาอังกฤษของคำนี้</div>
        <p class="prompt-thai">${esc(w.th)}</p>
        <span class="pos">${esc(w.pos)}</span>
        <div class="spell-hint">${esc(hint)}</div>
      </div>
      <form class="answer-row" id="spellForm" autocomplete="off">
        <input class="text-input" id="spellInput" placeholder="พิมพ์คำตอบ…" autocapitalize="off" autocorrect="off" spellcheck="false" />
        <button class="btn" type="submit">ตรวจคำตอบ</button>
      </form>
      <div class="feedback" id="fb"></div>
      <div class="next-row" id="nextRow"></div>
      <div class="kbd-hint">กด <kbd>Enter</kbd> เพื่อตรวจ และกดอีกครั้งเพื่อไปข้อถัดไป</div>
    `;
    bindQuit();
    const input = $app.querySelector("#spellInput");
    input.focus();
    input.addEventListener("input", () => { if (!S.answered) sfx.key(); });
    $app.querySelector("#spellForm").addEventListener("submit", (e) => {
      e.preventDefault();
      if (S.answered) return next();
      const v = input.value.trim().toLowerCase();
      if (!v) return;
      S.answered = true;
      const ok = v === w.word.toLowerCase();
      input.classList.add(ok ? "correct" : "wrong");
      input.readOnly = true;
      $app.querySelector("#spellForm .btn").style.display = "none";
      answer(w, ok);
    });
    keyHandler = (e) => { if (e.key === "Enter" && S.answered && document.activeElement !== input) next(); };
  }

  // ----- flashcards -----
  function renderFlash(w) {
    $app.innerHTML = `
      ${sessionHead()}
      <div class="flash" id="flash">
        <div class="flash-inner">
          <div class="flash-face">
            <div class="prompt-label">คำศัพท์</div>
            <p class="prompt-word">${esc(w.word)}</p>
            <span class="pos">${esc(w.pos)}</span>
            ${speakBtn(w.word)}
            <div class="hint">แตะการ์ดเพื่อดูความหมาย</div>
          </div>
          <div class="flash-face flash-back">
            <div class="prompt-label">ความหมาย</div>
            <p class="prompt-thai">${esc(w.th)}</p>
            <div class="flash-example">${highlight(w.ex, w.word)}</div>
            ${w.exTh ? `<div class="flash-example-th">${esc(w.exTh)}</div>` : ""}
            ${speakBtn(w.ex)}
          </div>
        </div>
      </div>
      <div class="flash-actions">
        <button class="btn ghost" id="fNo">ยังจำไม่ได้</button>
        <button class="btn hl-btn" id="fYes">จำได้แล้ว</button>
      </div>
      <div class="kbd-hint"><kbd>Space</kbd> พลิกการ์ด, <kbd>1</kbd> ยังจำไม่ได้, <kbd>2</kbd> จำได้แล้ว</div>
    `;
    bindQuit(); bindSpeak();
    const card = $app.querySelector("#flash");
    const flip = () => { card.classList.toggle("flipped"); sfx.flip(); };
    card.addEventListener("click", flip);
    const mark = (ok) => {
      if (S.answered) return;
      S.answered = true;
      scoreAnswer(w, ok, 5);
      setTimeout(next, 260);
    };
    $app.querySelector("#fNo").addEventListener("click", () => mark(false));
    $app.querySelector("#fYes").addEventListener("click", () => mark(true));
    keyHandler = (e) => {
      if (e.key === " ") { e.preventDefault(); flip(); }
      else if (e.key === "1") mark(false);
      else if (e.key === "2") mark(true);
    };
  }

  // ----- shared answer/next -----
  function scoreAnswer(w, ok, base = 10) {
    record(w.word, ok);
    S.answeredN++;
    if (ok) {
      S.correct++; S.combo++;
      S.maxCombo = Math.max(S.maxCombo, S.combo);
      if (S.combo > (data.bestCombo || 0)) { data.bestCombo = S.combo; persist(); }
      const gain = base + Math.min(S.combo - 1, 5) * 2;
      S.xp += gain;
      const lv = gainXP(gain);
      if (lv) { S.levelUp = lv; sfx.level(); } else { sfx.ok(S.combo); if (S.combo >= 3 && (S.combo === 3 || S.combo % 5 === 0)) sfx.combo(S.combo); }
      if (dailyCount() === DAILY_GOAL) sfx.goal();
      floatText("+" + gain + " XP", $app.querySelector(".card, .flash"));
    } else {
      if (!S.wrong.includes(w)) S.wrong.push(w);
      if (S.requeue && !S.retry.includes(w)) S.retry.push(w);
      S.combo = 0;
      sfx.bad();
    }
    const card = $app.querySelector(".card, .flash");
    if (card && !reduceMotion) { card.classList.remove("pop", "shake"); void card.offsetWidth; card.classList.add(ok ? "pop" : "shake"); }
    const row = $app.querySelector("#comboRow");
    if (row) row.innerHTML = S.combo >= 2 ? `<span class="combo-chip bump">คอมโบ ×${S.combo}</span>` : "";
    const sc = $app.querySelector(".score-chip");
    if (sc) sc.textContent = S.correct;
  }

  function answer(w, ok) {
    scoreAnswer(w, ok);
    if (S.mode === "speed") {
      setTimeout(() => { if (S && S.mode === "speed" && S.timer) next(); }, ok ? 380 : 900);
      return;
    }
    const blank = $app.querySelector(".blank");
    if (blank) { blank.textContent = w.word; blank.classList.add("filled"); }
    const fb = $app.querySelector("#fb");
    fb.className = "feedback show " + (ok ? "good" : "bad");
    fb.innerHTML = `<div class="fb-title">${ok ? "ถูกต้อง" : "ยังไม่ถูก คำตอบที่ถูกคือ"}</div>` + feedbackDetail(w);
    const last = S.i === S.words.length - 1;
    $app.querySelector("#nextRow").innerHTML = `<button class="btn" id="nextBtn">${last ? "ดูผลลัพธ์" : "ข้อถัดไป"}</button>`;
    const nb = $app.querySelector("#nextBtn");
    nb.addEventListener("click", next);
    const secs = data.settings.autoNext ?? 3;
    if (secs > 0) startAutoNext(ok ? secs : secs + 2, last);
    if (S.mode !== "spell") nb.focus({ preventScroll: true });
    if (S.mode === "en2th" || S.mode === "listen" || !ok) speak(w.word);
  }

  // ----- นับถอยหลังไปข้อถัดไปอัตโนมัติ -----
  let autoT = null, autoI = null;
  function clearAutoNext() { clearTimeout(autoT); clearInterval(autoI); autoT = autoI = null; }
  function startAutoNext(sec, last) {
    clearAutoNext();
    const nb = $app.querySelector("#nextBtn");
    const row = $app.querySelector("#nextRow");
    if (!nb || !row) return;
    const label = last ? "ดูผลลัพธ์" : "ข้อถัดไป";
    let left = sec;
    nb.classList.add("counting");
    nb.style.setProperty("--cd", sec + "s");
    nb.innerHTML = `<span class="cd-fill"></span><span class="cd-label">${label} <span class="cd-num">${left}</span></span>`;
    const hold = document.createElement("button");
    hold.className = "btn ghost"; hold.id = "holdBtn"; hold.textContent = "หยุดรอ";
    row.insertBefore(hold, nb);
    hold.addEventListener("click", () => {
      clearAutoNext(); sfx.close();
      nb.classList.remove("counting");
      nb.textContent = label;
      hold.remove();
      nb.focus({ preventScroll: true });
    });
    autoI = setInterval(() => { left--; const n = nb.querySelector(".cd-num"); if (n) n.textContent = Math.max(left, 0); if (left > 0 && left <= 3) sfx.tick(); }, 1000);
    autoT = setTimeout(() => { clearAutoNext(); if (S && S.answered && $app.contains(nb)) next(); }, sec * 1000);
  }

  function next() {
    clearAutoNext();
    if (S.mode !== "speed") sfx.next();
    S.i++;
    if (S.mode === "speed") {
      if (S.i >= S.words.length) { S.words = shuffle(S.words); S.i = 0; }
      return renderQuestion();
    }
    if (S.i >= S.words.length && S.requeue && S.retry.length) {
      // คำที่ตอบผิดจะวนกลับมาถามอีกจนกว่าจะตอบถูก
      S.words = S.words.concat(shuffle(S.retry));
      S.retry = [];
    }
    if (S.i >= S.words.length) return renderResult();
    renderQuestion();
  }

  // ----- learn: introduce new words before quizzing -----
  function renderLearnIntro() {
    const w = S.words[S.introI];
    const n = S.words.length;
    $app.innerHTML = `
      <div class="session-head">
        <button class="back" id="quit" aria-label="ออก"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
        <div class="progress"><span style="width:${(S.introI / n) * 50}%"></span></div>
        <div class="counter">คำใหม่ ${S.introI + 1} / ${n}</div>
      </div>
      <div class="learn-card">
        <div class="tags"><span class="tag">คำใหม่</span><span class="tag">${w.level}</span></div>
        <h2 class="headword">${esc(w.word)}</h2>
        <div class="entry-line"><span class="pos-i">${esc(w.pos)}</span><span>${esc(w.th)}</span></div>
        <p class="example">${highlight(w.ex, w.word)}</p>
        ${w.exTh ? `<p class="example-th">${esc(w.exTh)}</p>` : ""}
        ${canSpeak ? `<div class="entry-actions"><button class="btn ghost" data-speak="${esc(w.word)}">${SPK} ฟังคำ</button><button class="btn ghost" data-speak="${esc(w.ex)}">${SPK} ฟังประโยค</button></div>` : ""}
      </div>
      <div class="learn-actions">
        <button class="btn ghost" id="knowIt">รู้จักคำนี้แล้ว ข้ามไป</button>
        <button class="btn" id="gotIt">${S.introI === n - 1 ? "ไปทดสอบเลย" : "คำถัดไป"}</button>
      </div>
      <div class="kbd-hint">กด <kbd>Enter</kbd> ไปคำถัดไป</div>
    `;
    bindQuit(); bindSpeak();
    setTimeout(() => speak(w.word), 200);
    const advance = () => {
      sfx.next();
      S.introI++;
      if (S.introI >= S.words.length) {
        if (!S.words.length) return renderResult();
        S.phase = "quiz"; S.words = shuffle(S.words); S.i = 0;
        return renderQuestion();
      }
      renderLearnIntro();
    };
    $app.querySelector("#gotIt").addEventListener("click", advance);
    $app.querySelector("#knowIt").addEventListener("click", () => {
      sfx.skip();
      // คำที่รู้แล้ว: ตั้งให้ทบทวนอีก 7 วัน แล้วดึงคำใหม่มาแทน
      data.words[w.word] = { r: 1, x: 0, box: 3, due: dayNum() + INTERVALS[3] };
      persist();
      S.skipped.push(w);
      const cand = (S.unit ? scopePool(S.level, S.unit) : S.level === "ALL" ? ALL_WORDS : (UNITS[S.level] || []).flatMap((u) => u.words))
        .filter((x) => !data.words[x.word] && !S.words.includes(x));
      const fresh = S.unit || S.level === "ALL" ? shuffle(cand)[0] : cand[0];
      if (fresh) { S.words[S.introI] = fresh; S.set = S.words.slice(); renderLearnIntro(); }
      else { S.words.splice(S.introI, 1); S.set = S.words.slice(); S.introI--; advance(); }
    });
    keyHandler = (e) => { if (e.key === "Enter") { e.preventDefault(); advance(); } };
  }

  // ---------------- result ----------------
  function renderResult() {
    keyHandler = null;
    document.body.classList.remove("in-session");
    if (S.timer) { clearInterval(S.timer); S.timer = null; }
    bumpStreak();
    if (S.mode === "learn" || S.mode === "review") return renderStudyResult();
    const speed = S.mode === "speed";
    const total = speed ? S.answeredN : S.words.length;
    const pct = total ? Math.round((S.correct / total) * 100) : 0;
    const key = S.level + ":" + S.mode;
    const prevBest = data.best[key];
    const val = speed ? S.correct : pct;
    const isBest = prevBest == null || val > prevBest;
    if (isBest) { data.best[key] = val; persist(); }
    const newBadges = checkBadges({ perfect: !speed && S.correct === total && total >= 10, speedScore: speed ? S.correct : 0 });
    const great = speed ? S.correct >= 12 : pct >= 80;
    const msg = speed
      ? (S.correct >= 20 ? "เร็วสุดๆ!" : S.correct >= 12 ? "มือไวมาก!" : S.correct >= 6 ? "กำลังดี ลองอีกรอบ" : "อุ่นเครื่องแล้ว ลุยอีกรอบ")
      : (pct === 100 ? "เพอร์เฟกต์ ถูกทุกข้อ" : pct >= 80 ? "เก่งมาก!" : pct >= 50 ? "ดีขึ้นเรื่อยๆ" : "ฝึกต่ออีกนิด สู้ๆ");
    const modeTitle = speed ? "ท้าทาย 60 วินาที" : MODES.find((m) => m.id === S.mode).title;
    const levelName = LEVELS.find((l) => l.id === S.level).name;
    const recordNote = isBest && prevBest != null ? `<span class="new-record">สถิติใหม่! (เดิม ${prevBest}${speed ? " ข้อ" : "%"})</span>` : "";

    $app.innerHTML = `
      <div class="result">
        ${S.levelUp ? `<div class="levelup">เลเวลอัป! ตอนนี้คุณอยู่ Lv ${S.levelUp}</div>` : ""}
        <div class="score-big">${S.correct}<small>${speed ? " ข้อ" : " / " + total}</small></div>
        <h2>${msg}</h2>
        <p>${modeTitle} ระดับ ${levelName}${speed ? `, ตอบไป ${total} ข้อ ถูก ${pct}%` : ""}</p>
        ${recordNote}
        <div class="earned">
          <div><b>+${S.xp}</b><span>XP ที่ได้</span></div>
          <div><b>×${S.maxCombo}</b><span>คอมโบสูงสุด</span></div>
          <div><b>${Math.min(dailyCount(), DAILY_GOAL)}/${DAILY_GOAL}</b><span>เป้าวันนี้</span></div>
        </div>
        ${newBadges.length ? `<div class="new-badges"><h3>ได้เหรียญใหม่</h3><div class="badges">${newBadges.map((b) => badgeHTML(b, true)).join("")}</div></div>` : ""}
        <div class="result-actions">
          <button class="btn" id="again">เล่นอีกรอบ</button>
          ${S.wrong.length && !speed ? `<button class="btn ghost" id="retryWrong">ฝึกเฉพาะคำที่ผิด (${S.wrong.length})</button>` : ""}
          <button class="btn ghost" id="home">เลือกโหมดอื่น</button>
        </div>
        ${S.wrong.length ? `
          <div class="review">
            <h3>คำที่ควรทบทวน</h3>
            <div class="word-list">
              ${S.wrong.map((w) => `<div class="word-row"><i class="dot ${status(w.word)}"></i><div><div class="w">${esc(w.word)}<small>${esc(w.pos)}</small></div><div class="t">${esc(w.th)}</div></div>${canSpeak ? `<button class="mini-speak" data-speak="${esc(w.word)}" aria-label="ฟังเสียง">${SPK}</button>` : "<span></span>"}</div>`).join("")}
            </div>
          </div>` : ""}
      </div>
    `;
    if (great || S.levelUp || newBadges.length) { confetti(); sfx.win(); } else sfx.done();
    if (newBadges.length) sfx.badge();
    if (isBest && prevBest != null) sfx.record();
    $app.querySelector("#again").addEventListener("click", () => startSession(S.mode));
    $app.querySelector("#home").addEventListener("click", () => go("practice"));
    const rw = $app.querySelector("#retryWrong");
    if (rw) rw.addEventListener("click", () => {
      S = { mode: S.mode, level: S.level, words: shuffle(S.wrong), i: 0, correct: 0, wrong: [], answered: false, combo: 0, maxCombo: 0, xp: 0, levelUp: 0, answeredN: 0 };
      renderQuestion();
    });
    keyHandler = (e) => { if (e.key === "Enter") startSession(S.mode); };
    bindSpeak();
    window.scrollTo(0, 0);
  }

  function renderStudyResult() {
    const learn = S.mode === "learn";
    const set = S.set;
    const firstTry = set.filter((w) => !S.wrong.includes(w)).length;
    const newBadges = checkBadges({ perfect: false, speedScore: 0 });
    const left = dueWords().length;
    const title = learn ? `เรียนคำใหม่ ${set.length} คำแล้ว` : `ทบทวนครบ ${set.length} คำ`;
    const sub = learn
      ? "คำเหล่านี้จะกลับมาให้ทบทวนพรุ่งนี้ ยิ่งจำได้ ระยะห่างก็จะยิ่งนานขึ้น"
      : left ? `ยังเหลือคำที่ต้องทบทวนวันนี้อีก ${left} คำ` : "วันนี้ไม่มีคำที่ต้องทบทวนแล้ว";
    $app.innerHTML = `
      <div class="result">
        ${S.levelUp ? `<div class="levelup">เลเวลอัป! ตอนนี้คุณอยู่ Lv ${S.levelUp}</div>` : ""}
        <div class="score-big">${set.length}<small> คำ</small></div>
        <h2>${title}</h2>
        <p>${sub}</p>
        <div class="earned">
          <div><b>${firstTry}/${set.length}</b><span>ถูกตั้งแต่ครั้งแรก</span></div>
          <div><b>+${S.xp}</b><span>XP ที่ได้</span></div>
          <div><b>${Math.min(dailyCount(), DAILY_GOAL)}/${DAILY_GOAL}</b><span>เป้าวันนี้</span></div>
        </div>
        ${newBadges.length ? `<div class="new-badges"><h3>ได้เหรียญใหม่</h3><div class="badges">${newBadges.map((b) => badgeHTML(b, true)).join("")}</div></div>` : ""}
        <div class="result-actions">
          ${learn ? `<button class="btn" id="again">เรียนคำใหม่อีก ${data.settings.learnCount || 5} คำ</button>` : left ? `<button class="btn" id="again">ทบทวนต่อ (${left} คำ)</button>` : ""}
          <button class="btn ${learn || left ? "ghost" : ""}" id="home">กลับหน้าแรก</button>
        </div>
        <div class="review">
          <h3>${learn ? "คำที่เพิ่งเรียน" : "คำที่ทบทวนรอบนี้"}</h3>
          <div class="word-list">
            ${set.concat(S.skipped).map((w) => `<div class="word-row"><i class="dot ${status(w.word)}"></i><div><div class="w">${esc(w.word)}<small>${esc(w.pos)}</small></div><div class="t">${esc(w.th)}</div></div><span class="due-chip">${nextReviewText(w.word)}</span></div>`).join("")}
          </div>
        </div>
      </div>`;
    if (firstTry === set.length || S.levelUp || newBadges.length) { confetti(); sfx.win(); } else sfx.done();
    if (newBadges.length) sfx.badge();
    const again = $app.querySelector("#again");
    if (again) again.addEventListener("click", () => startSession(S.mode));
    $app.querySelector("#home").addEventListener("click", () => go("home"));
    keyHandler = (e) => { if (e.key === "Enter" && again) startSession(S.mode); };
    window.scrollTo(0, 0);
  }

  // ---------------- toast ----------------
  function toast(msg) {
    const t = document.createElement("div");
    t.className = "toast"; t.setAttribute("role", "status"); t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.classList.add("out"), 3200);
    setTimeout(() => t.remove(), 3700);
  }

  // ---------------- account: auth state ----------------
  const PERSON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>';
  function avatarHTML(u, size = 28) {
    if (!u) return PERSON;
    if (u.photo) return `<img src="${esc(u.photo)}" alt="" width="${size}" height="${size}" referrerpolicy="no-referrer">`;
    return `<span class="initial">${esc((u.name || "?").trim().charAt(0).toUpperCase())}</span>`;
  }
  function updateAccountButton() {
    const b = document.getElementById("accountBtn");
    const u = window.WUCloud && window.WUCloud.user;
    b.innerHTML = avatarHTML(u);
    b.classList.toggle("signed-in", !!u);
    b.title = u ? `บัญชี: ${u.name}` : "บัญชีและการตั้งค่า";
  }
  let authBusy = false;
  async function onAuthChange(user) {
    if (user) {
      const userKey = "wu-progress-u-" + user.uid;
      setSync("loading");
      let cloud = null, cloudOk = true;
      try { cloud = await window.WUCloud.load(); } catch (e) { cloudOk = false; console.error(e); }
      let merged = mergeProgress(cloud || {}, readKey(userKey) || {});
      const guest = readKey(GUEST_KEY);
      const mergedGuest = hasProgress(guest);
      if (mergedGuest) { merged = mergeProgress(merged, guest); try { localStorage.removeItem(GUEST_KEY); } catch (e) {} }
      storeKey = userKey;
      try { localStorage.setItem(LAST_UID, user.uid); } catch (e) {}
      fillData(merged);
      store.save(data);
      if (cloudOk) await cloudSaveNow(); else setSync("error");
      startWatch();
      if (authBusy) toast(mergedGuest ? "รวมความคืบหน้าในเครื่องนี้เข้ากับบัญชีแล้ว" : `ยินดีต้อนรับ ${user.name}`);
    } else {
      stopWatch();
      try { localStorage.removeItem(LAST_UID); } catch (e) {}
      const wasUser = storeKey !== GUEST_KEY;
      if (wasUser) { storeKey = GUEST_KEY; fillData(readKey(GUEST_KEY)); }
      setSync("idle");
      if (!wasUser && currentPage() !== "account" && !document.body.classList.contains("gated")) { authBusy = false; updateAccountButton(); return; }
    }
    authBusy = false;
    updateAccountButton();
    renderHUD();
    if (!document.body.classList.contains("in-session") && !$app.querySelector(".result")) renderPage();
  }

  // ---------------- page: account ----------------
  const IC = {
    tree: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2 6 10h3l-4 6h14l-4-6h3z"/><path d="M12 16v5"/></svg>',
    news: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M8 9h5M8 13h5"/></svg>',
    speaker: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M18 6a4 4 0 0 1 0 6M20.5 3.5a7.5 7.5 0 0 1 0 11"/></svg>',
    play: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg>',
    timer: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/></svg>',
    sound: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
    voice: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v1a7 7 0 0 1-14 0v-1M12 18v4"/></svg>',
    theme: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3v18" /><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg>',
    trash: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>',
    cloud: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19a4.5 4.5 0 1 0-1.4-8.8A6 6 0 0 0 4.3 12 3.5 3.5 0 0 0 6.5 19z"/></svg>',
    devices: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="14" height="10" rx="2"/><path d="M6 18h6"/><rect x="17" y="8" width="5" height="12" rx="1.5"/></svg>',
    merge: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3v6a6 6 0 0 0 6 6h6"/><path d="m15 12 3 3-3 3"/><circle cx="6" cy="3" r="0"/></svg>',
  };
  const themePref = () => { try { return localStorage.getItem("wu-theme") || "system"; } catch (e) { return "system"; } };
  function applyTheme(pref) {
    try { localStorage.setItem("wu-theme", pref); } catch (e) {}
    document.documentElement.dataset.theme = pref === "system" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : pref;
  }
  function settingRow(icon, title, desc, control, cls = "") {
    return `<div class="set-row ${cls}"><span class="set-ic">${icon}</span><div class="set-text"><b>${title}</b><span>${desc}</span></div><div class="set-ctl">${control}</div></div>`;
  }
  const segCtl = (label, items, current, attr) =>
    `<div class="seg" role="group" aria-label="${label}">${items.map(([v, t]) => `<button class="${String(current) === String(v) ? "active" : ""}" ${attr}="${v}" aria-pressed="${String(current) === String(v)}">${t}</button>`).join("")}</div>`;

  let authTab = "signin";
  function renderAccount() {
    const C = window.WUCloud || { enabled: false };
    const u = C.user;
    const autoNext = data.settings.autoNext ?? 3;
    const li = levelInfo(data.xp || 0);
    let top;

    if (u) {
      top = `
        <section class="profile-hero">
          <div class="ph-main">
            <span class="avatar big">${avatarHTML(u, 72)}</span>
            <div class="ph-id">
              <h2>${esc(u.name)}</h2>
              <span class="ph-mail">${esc(u.email)}</span>
              <span class="sync-pill sync-text" data-sync="${sync.state}">${esc(syncText() || "เชื่อมต่อกับบัญชีแล้ว")}</span>
            </div>
            <div class="ph-actions">
              <button class="btn ghost" id="syncNow">${IC.cloud} บันทึกตอนนี้</button>
              <button class="btn ghost" id="signOut">ออกจากระบบ</button>
            </div>
          </div>
          <div class="ph-level">
            <span class="lv-badge">Lv ${li.lv}</span>
            <span class="xpbar big"><span style="width:${(li.into / li.need) * 100}%"></span></span>
            <span class="ph-xp">${li.into} / ${li.need} XP</span>
          </div>
          <div class="ph-stats">
            <div><b>${learnedCount()}</b><span>คำที่เรียนแล้ว</span></div>
            <div><b>${currentStreak()}</b><span>วันติดต่อกัน</span></div>
            <div><b>${data.totalAnswered || 0}</b><span>ข้อที่ทำ</span></div>
            <div><b>${(data.badges || []).length}/${BADGES.length}</b><span>เหรียญ</span></div>
          </div>
        </section>`;
    } else {
      const form = authFormHTML(C);
      top = `
        <section class="auth-split">
          <div class="auth-pitch">
            <h2>เก็บความคืบหน้าไว้ในบัญชี</h2>
            <ul class="perks">
              <li><span class="perk-ic">${IC.devices}</span><div><b>เล่นต่อได้ทุกเครื่อง</b><span>เริ่มบนมือถือ แล้วไปต่อบนคอมได้ทันที</span></div></li>
              <li><span class="perk-ic">${IC.cloud}</span><div><b>ข้อมูลไม่หาย</b><span>ล้างเบราว์เซอร์หรือเปลี่ยนเครื่องก็ยังอยู่ครบ</span></div></li>
              <li><span class="perk-ic">${IC.merge}</span><div><b>ไม่ต้องเริ่มใหม่</b><span>สิ่งที่เล่นไว้ในเครื่องนี้ (Lv ${li.lv}, ${learnedCount()} คำ) จะถูกรวมเข้าบัญชีให้</span></div></li>
            </ul>
          </div>
          <div class="auth-box">${form}</div>
        </section>`;
    }

    const tp = themePref();
    $app.innerHTML = `
      <h1 class="page-title">บัญชี</h1>
      <p class="page-sub">${u ? "ข้อมูลบัญชีและการตั้งค่าการเล่นของคุณ" : "เข้าสู่ระบบเพื่อเซฟความคืบหน้า หรือปรับการตั้งค่าการเล่นด้านล่าง"}</p>
      ${top}

      <h2 class="block-title">การตั้งค่า</h2>
      <section class="set-group">
        <h3>การเล่น</h3>
        ${settingRow(IC.timer, "นับถอยหลังไปข้อถัดไป", "หลังตอบจะไปข้อถัดไปเองเมื่อครบเวลา ถ้าตอบผิดจะได้เวลาอ่านเฉลยเพิ่มอีก 2 วินาที",
          segCtl("นับถอยหลัง", [[0, "ปิด"], [2, "2 วิ"], [3, "3 วิ"], [5, "5 วิ"]], autoNext, "data-auto"))}
        ${settingRow(IC.sound, "เสียงเอฟเฟกต์", "เสียงตอนตอบถูก ตอบผิด และเลเวลอัป",
          segCtl("เสียงเอฟเฟกต์", [[1, "เปิด"], [0, "ปิด"]], data.sound ? 1 : 0, "data-snd"))}
        ${canSpeak ? settingRow(IC.speaker, "เสียงผู้พูด", "เลือกเสียงและสำเนียงที่ใช้อ่านคำศัพท์ เสียงที่มีให้เลือกขึ้นอยู่กับเครื่องและเบราว์เซอร์ จึงตั้งแยกกันในแต่ละเครื่อง",
          `<div class="voice-ctl">${voiceSelectHTML()}<button class="btn ghost voice-try" id="voiceTry" type="button" aria-label="ลองฟังเสียง">${IC.play} ลองฟัง</button></div>`, "voice-row") : ""}
        ${settingRow(IC.voice, "ความเร็วเสียงอ่าน", "ความเร็วตอนอ่านออกเสียงคำศัพท์และประโยค",
          segCtl("ความเร็วเสียงอ่าน", [[0.7, "ช้า"], [0.9, "ปกติ"], [1.1, "เร็ว"]], data.settings.voiceRate ?? 0.9, "data-rate"))}
      </section>
      <section class="set-group">
        <h3>การแสดงผล</h3>
        ${settingRow(IC.theme, "ธีม", "เลือก \"ตามเครื่อง\" เพื่อให้เปลี่ยนตามการตั้งค่าของอุปกรณ์",
          segCtl("ธีม", [["light", "สว่าง"], ["dark", "มืด"], ["system", "ตามเครื่อง"]], tp, "data-theme-set"))}
        ${isXmasSeason() ? settingRow(IC.tree, "เอฟเฟกต์คริสต์มาส", "หิมะตก ไฟประดับ หมวกซานต้า และแบนเนอร์บทพิเศษ เปิดอัตโนมัติถึง 6 มกราคม",
          segCtl("เอฟเฟกต์คริสต์มาส", [[1, "เปิด"], [0, "ปิด"]], data.settings.festive === false ? 0 : 1, "data-fest")) : ""}
        ${settingRow(IC.news, "มีอะไรใหม่", `เวอร์ชัน ${PATCHES[0].v}: ${PATCHES[0].title}`, `<button class="btn ghost" id="openNews">ดูรายละเอียด</button>`)}
      </section>
      <section class="set-group danger">
        <h3>ข้อมูล</h3>
        ${settingRow(IC.trash, "ล้างความคืบหน้าทั้งหมด", u ? "ลบคำที่เรียน สถิติ XP และเหรียญทั้งหมดในบัญชีนี้ ย้อนกลับไม่ได้" : "ลบคำที่เรียน สถิติ XP และเหรียญทั้งหมดในเบราว์เซอร์นี้ ย้อนกลับไม่ได้",
          `<button class="btn ghost danger-btn" id="reset">ล้างข้อมูล</button>`)}
      </section>
    `;

    $app.querySelectorAll("[data-fest]").forEach((b) => b.addEventListener("click", () => { data.settings.festive = b.dataset.fest === "1"; persist(); applyFestive(); renderAccount(); if (data.settings.festive) sfx.jingle(); }));
    const on2 = $app.querySelector("#openNews"); if (on2) on2.addEventListener("click", () => openPatchNotes());
    $app.querySelectorAll("[data-auto]").forEach((b) => b.addEventListener("click", () => { data.settings.autoNext = +b.dataset.auto; persist(); renderAccount(); }));
    $app.querySelectorAll("[data-snd]").forEach((b) => b.addEventListener("click", () => { data.sound = b.dataset.snd === "1"; persist(); renderHUD(); renderAccount(); if (data.sound) sfx.toggle(); }));
    $app.querySelectorAll("[data-rate]").forEach((b) => b.addEventListener("click", () => { data.settings.voiceRate = +b.dataset.rate; persist(); renderAccount(); speak("Hello, this is the reading speed."); }));
    $app.querySelectorAll("[data-theme-set]").forEach((b) => b.addEventListener("click", () => { smoothTheme(() => { applyTheme(b.dataset.themeSet); renderAccount(); }, b); }));
    const on = (id, fn) => { const el = $app.querySelector(id); if (el) el.addEventListener("click", fn); };
    bindVoiceSelect();
    on("#voiceTry", () => speak("Hello! This is how I sound."));
    on("#signOut", async () => { try { localStorage.removeItem(GUEST_OK); } catch (e) {} await C.signOut(); toast("ออกจากระบบแล้ว"); });
    on("#syncNow", () => cloudSaveNow());
    bindAuth(C, renderAccount);
    const resetBtn = $app.querySelector("#reset");
    resetBtn.addEventListener("click", () => {
      if (resetBtn.dataset.armed) {
        const keep = { settings: data.settings, sound: data.sound };
        fillData(keep);
        persist(); renderHUD(); renderAccount();
        toast("ล้างความคืบหน้าทั้งหมดแล้ว");
      } else {
        resetBtn.dataset.armed = "1";
        resetBtn.textContent = "กดอีกครั้งเพื่อยืนยัน";
        resetBtn.classList.add("armed");
        setTimeout(() => { if (resetBtn.isConnected && resetBtn.dataset.armed) { delete resetBtn.dataset.armed; resetBtn.textContent = "ล้างข้อมูล"; resetBtn.classList.remove("armed"); } }, 4000);
      }
    });
  }
  function authFormHTML(C) {
      if (!cloudOn() || C.loadError) {
        return `<div class="notice">${C.loadError ? "โหลดระบบบัญชีไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตแล้วรีเฟรชหน้าเว็บ" : "ระบบบัญชียังไม่ได้เปิดใช้งาน ความคืบหน้าถูกเก็บไว้ในเบราว์เซอร์นี้เท่านั้น"}</div>`;
      } else if (!C.ready) {
        return `<div class="notice">กำลังตรวจสอบบัญชี…</div>`;
      } else {
        return `
          <h2 class="auth-title">${authTab === "signup" ? "สร้างบัญชีใหม่" : "เข้าสู่ระบบ"}</h2>
          <button class="btn google-btn" id="google"><svg width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg> ดำเนินการต่อด้วย Google</button>
          <div class="or"><span>หรือใช้อีเมล</span></div>
          <form class="auth-form" id="authForm" novalidate>
            ${authTab === "signup" ? `<label>ชื่อที่แสดง<input class="field" name="name" autocomplete="nickname" maxlength="40" placeholder="เช่น John"></label>` : ""}
            <label>อีเมล<input class="field" name="email" type="email" autocomplete="email" required placeholder="you@example.com"></label>
            <label><span class="lbl-row">รหัสผ่าน${authTab === "signin" ? `<button type="button" class="link-btn" id="forgot">ลืมรหัสผ่าน?</button>` : ""}</span><input class="field" name="pass" type="password" autocomplete="${authTab === "signup" ? "new-password" : "current-password"}" required minlength="6" placeholder="อย่างน้อย 6 ตัวอักษร"></label>
            ${authTab === "signup" ? `<label>ยืนยันรหัสผ่าน<input class="field" name="pass2" type="password" autocomplete="new-password" required minlength="6" placeholder="พิมพ์รหัสผ่านอีกครั้ง"></label>` : ""}
            <label class="show-pass"><input type="checkbox" id="showPass"> แสดงรหัสผ่าน</label>
            <p class="form-msg" id="formMsg" role="alert"></p>
            <button class="btn" type="submit">${authTab === "signup" ? "สมัครสมาชิก" : "เข้าสู่ระบบ"}</button>
          </form>
          <p class="switch-auth">${authTab === "signup" ? `มีบัญชีอยู่แล้ว? <button class="link-btn strong" data-tab="signin">เข้าสู่ระบบ</button>` : `ยังไม่มีบัญชี? <button class="link-btn strong" data-tab="signup">สมัครสมาชิกฟรี</button>`}</p>`;
      }
  }
  function bindAuth(C, rerender) {
    const on = (id, fn) => { const el = $app.querySelector(id); if (el) el.addEventListener("click", fn); };
    on("#google", async (e) => {
      e.currentTarget.disabled = true; authBusy = true;
      const r = await C.signInGoogle();
      if (!r.ok) { authBusy = false; showFormMsg(r.error); const g = $app.querySelector("#google"); if (g) g.disabled = false; }
    });
    $app.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => { authTab = b.dataset.tab; rerender(); const f = $app.querySelector(".auth-form .field"); if (f) f.focus(); }));
    on("#forgot", async () => {
      const email = $app.querySelector('[name="email"]').value.trim();
      if (!email) return showFormMsg("ใส่อีเมลก่อน แล้วกด \"ลืมรหัสผ่าน?\" อีกครั้ง");
      const r = await C.resetPassword(email);
      showFormMsg(r.ok ? "ส่งลิงก์ตั้งรหัสผ่านใหม่ไปที่อีเมลแล้ว" : r.error, r.ok);
    });
    const form = $app.querySelector("#authForm");
    const sp = $app.querySelector("#showPass");
    if (sp) sp.addEventListener("change", () => form.querySelectorAll('[name="pass"], [name="pass2"]').forEach((i) => { i.type = sp.checked ? "text" : "password"; }));
    // บอกทันทีถ้ารหัสผ่านสองช่องไม่ตรงกัน
    const p2 = form && form.querySelector('[name="pass2"]');
    if (p2) p2.addEventListener("input", () => {
      const p1 = form.querySelector('[name="pass"]').value;
      const bad = p2.value && !p1.startsWith(p2.value);
      p2.classList.toggle("invalid", !!bad);
      showFormMsg(bad ? "รหัสผ่านทั้งสองช่องไม่ตรงกัน" : "");
    });
    if (form) form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = new FormData(form);
      const email = String(f.get("email") || "").trim(), pass = String(f.get("pass") || "");
      if (!email || !pass) return showFormMsg("กรุณาใส่อีเมลและรหัสผ่าน");
      if (authTab === "signup") {
        if (pass.length < 6) return showFormMsg("รหัสผ่านต้องยาวอย่างน้อย 6 ตัวอักษร");
        if (pass !== String(f.get("pass2") || "")) { showFormMsg("รหัสผ่านทั้งสองช่องไม่ตรงกัน"); const p2 = form.querySelector('[name="pass2"]'); p2.focus(); p2.select(); return; }
      }
      const btn = form.querySelector('[type="submit"]');
      btn.disabled = true; authBusy = true;
      const r = authTab === "signup" ? await C.signUpEmail(String(f.get("name") || "").trim(), email, pass) : await C.signInEmail(email, pass);
      if (!r.ok) { authBusy = false; btn.disabled = false; showFormMsg(r.error); }
    });
  }
  function showFormMsg(msg, good) {
    const el = $app.querySelector("#formMsg");
    if (el) { el.textContent = msg; el.classList.toggle("good", !!good); } else toast(msg);
  }

  // ---------------- library ----------------
  let libLevel = null, libQuery = "", libFilter = "all", libUnit = "";
  function renderLibrary() {
    setNav("library");
    keyHandler = null;
    if (!libLevel) libLevel = data.settings.level;
    $app.innerHTML = `
      <h1 class="page-title">คลังคำศัพท์</h1>
      <p class="page-sub">ดูคำทั้งหมดในแต่ละระดับ แตะที่คำเพื่อดูประโยคตัวอย่างและคำแปล</p>
      <div class="seg" style="margin-bottom:14px;flex-wrap:wrap">
        ${LEVELS.map((l) => `<button class="${l.id === libLevel ? "active" : ""}" data-lib="${l.id}">${l.name}</button>`).join("")}
      </div>
      <div class="lib-toolbar">
        <input class="search" id="q" placeholder="ค้นหาคำศัพท์หรือความหมาย…" value="${esc(libQuery)}" />
        ${libLevel !== "ALL" ? `<select class="filter" id="u" aria-label="กรองตามบท">
          <option value="">ทุกบท</option>
          ${(UNITS[libLevel] || []).map((u) => `<option value="${u.id}" ${libUnit === u.id ? "selected" : ""}>บทที่ ${u.no} ${esc(u.title)}</option>`).join("")}
        </select>` : ""}
        <select class="filter" id="f" aria-label="กรองตามสถานะ">
          ${[["all", "ทุกสถานะ"], ["new", "ยังไม่เคยเรียน"], ["learning", "กำลังเรียนรู้"], ["mastered", "จำได้แล้ว"], ["due", "ถึงเวลาทบทวน"]].map(([v, t]) => `<option value="${v}" ${libFilter === v ? "selected" : ""}>${t}</option>`).join("")}
        </select>
      </div>
      <div class="legend">
        <span><i class="dot"></i> ยังไม่เคยเรียน</span>
        <span><i class="dot learning"></i> กำลังเรียนรู้</span>
        <span><i class="dot mastered"></i> จำได้แล้ว (ทบทวนผ่าน ${MASTER_BOX} รอบ)</span>
      </div>
      <div class="word-list" id="list"></div>
    `;
    const draw = () => {
      const q = libQuery.trim().toLowerCase();
      const list = scopePool(libLevel, libUnit).filter((w) => (!q || w.word.toLowerCase().includes(q) || w.th.includes(q))
        && (libFilter === "all" || (libFilter === "due" ? isDue(w.word) : status(w.word) === libFilter)));
      $app.querySelector("#list").innerHTML = (list.length ? `<p class="list-count">${list.length} คำ</p>` : "") + (list.length
        ? list.map((w) => `<details class="word-item">
            <summary class="word-row">
              <i class="dot ${status(w.word)}"></i>
              <div><div class="w">${esc(w.word)}<small>${esc(w.pos)}${libLevel === "ALL" ? ", " + w.level : ""}</small></div><div class="t">${esc(w.th)}</div></div>
              <span class="row-end">${data.words[w.word] ? `<span class="due-chip ${isDue(w.word) ? "now" : ""}">${nextReviewText(w.word)}</span>` : ""}${canSpeak ? `<button class="mini-speak" data-speak="${esc(w.word)}" aria-label="ฟังเสียง">${SPK}</button>` : ""}</span>
            </summary>
            <div class="word-more"><p class="ex">${highlight(w.ex, w.word)}</p>${w.exTh ? `<p class="ex-th">${esc(w.exTh)}</p>` : ""}</div>
          </details>`).join("")
        : `<div class="empty">ไม่พบคำที่ตรงกับเงื่อนไข</div>`);
      bindSpeak($app.querySelector("#list"));
    };
    draw();
    $app.querySelectorAll("[data-lib]").forEach((b) => b.addEventListener("click", () => { libLevel = b.dataset.lib; libUnit = ""; renderLibrary(); }));
    const us = $app.querySelector("#u");
    if (us) us.addEventListener("change", (e) => { libUnit = e.target.value; draw(); });
    $app.querySelector("#q").addEventListener("input", (e) => { libQuery = e.target.value; draw(); });
    $app.querySelector("#f").addEventListener("change", (e) => { libFilter = e.target.value; draw(); });
  }

  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (themePref() === "system") smoothTheme(() => applyTheme("system")); });

  // ---------------- boot ----------------
  applyFestive();
  const foot = document.querySelector(".footer");
  if (foot) {
    foot.insertAdjacentHTML("beforeend", `<button class="link-btn" id="footNews">มีอะไรใหม่ (v${PATCHES[0].v})</button>`);
    foot.querySelector("#footNews").addEventListener("click", () => openPatchNotes());
  }
  updateAccountButton();
  renderHUD();
  const hookCloud = () => window.WUCloud.onAuth(onAuthChange);
  if (window.WUCloud) hookCloud(); else window.addEventListener("wu-cloud-ready", hookCloud, { once: true });
  renderPage();
})();
