// Booba Survivors. One front-door import. Art is the existing Sprite Maker set
// (hero, imps, shamblers, slash, gems, and the 12-frame upgrade strips).
import {
  createEngine, clamp, dist, norm,
  clearFrame, drawTiledFloor, drawSprite, drawSpriteFrame, drawBar, drawRect,
  drawStrokeRect, nameTag, loadAssets,
} from "./vendor/newmann.js";

const VIEW_W = 960, VIEW_H = 540, WORLD = 2200, SEED = 42;
const CARD_FW = 288, CARD_FH = 216, CARD_N = 12, CARD_PING = CARD_N * 2 - 2;

const E = createEngine({
  canvas: "c", seed: SEED, viewW: VIEW_W, viewH: VIEW_H, debug: false, lighting: false,
  input: [
    "action left KeyA ArrowLeft",
    "action right KeyD ArrowRight",
    "action up KeyW ArrowUp",
    "action down KeyS ArrowDown",
    "action restart KeyR",
    "action one Digit1",
    "action two Digit2",
    "action three Digit3",
  ].join("\n"),
  audio: [
    "snd swing square f 196 a 0.005 d 0.09 v 0.28",
    "snd hit noise f 640 a 0.004 d 0.07 v 0.34",
    "snd gem sine f 740 a 0.008 d 0.16 v 0.22",
    "snd hurt square f 110 a 0.01 d 0.14 v 0.25",
  ].join("\n"),
  camera: { mode: "free", x: WORLD / 2, y: WORLD / 2, bounds: { x: 0, y: 0, w: WORLD, h: WORLD } },
});
const { ctx, input, camera: cam, fx, loop } = E;

const ART = {
  floor: "./assets/floor-stone-a.png",
  hero: "./assets/hero.png",
  imp: "./assets/enemy-imp.png",
  shambler: "./assets/enemy-shambler.png",
  gem: "./assets/xp-gem-gold.png",
  slash: "./assets/slash-arc.png",
  shadow: "./assets/shadow.png",
  bolt: "./assets/scarlet-bolt.png",
  sigil: "./assets/blood-sigil.png",
  cardCleave: "./assets/card-cleave-strip.png",
  cardSigil: "./assets/card-sigil-strip.png",
  cardBolt: "./assets/card-bolt-strip.png",
  cardHaste: "./assets/card-haste-strip.png",
  cardHeart: "./assets/card-heart-strip.png",
  cardMagnet: "./assets/card-magnet-strip.png",
  cardElixir: "./assets/card-elixir-strip.png",
};
let IMG = {};

const UPS = [
  { id: "cleave", name: "CRIMSON CLEAVE", art: "cardCleave", max: 5, line: "Wider arc. Harder cut." },
  { id: "sigil", name: "BLOOD SIGIL", art: "cardSigil", max: 5, line: "Another orbiting sigil." },
  { id: "bolt", name: "SCARLET BOLT", art: "cardBolt", max: 4, line: "Lances at the nearest foe." },
  { id: "haste", name: "HASTE BOOTS", art: "cardHaste", max: 4, line: "She crosses the stone faster." },
  { id: "heart", name: "SANGUINE HEART", art: "cardHeart", max: 4, line: "More blood, and a little back." },
  { id: "magnet", name: "SOUL MAGNET", art: "cardMagnet", max: 3, line: "Gems travel farther to her." },
  { id: "elixir", name: "BLOOD ELIXIR", art: "cardElixir", max: 99, line: "Heal now." },
];

let state, qa = null, touch = new Set(), cardRenders = 0;

function blankStacks() {
  const s = {};
  for (const u of UPS) s[u.id] = 0;
  return s;
}
function readBest() {
  try { return JSON.parse(localStorage.getItem("booba-best") || "{}"); } catch { return {}; }
}
function writeBest() {
  try {
    const prev = readBest();
    const best = { kills: Math.max(prev.kills || 0, state.kills), time: Math.max(prev.time || 0, state.t) };
    localStorage.setItem("booba-best", JSON.stringify(best));
    state.best = best;
  } catch { /* private mode */ }
}
function reset() {
  fx.clear();
  state = {
    mode: "title", t: 0, kills: 0, xp: 0, next: 6, level: 1,
    slashCd: 0.2, slashT: 0, slashAng: 0, boltCd: 0.4, sigilAng: 0,
    iframes: 0, spawnIn: 1.1, offer: [], bolts: [],
    stacks: blankStacks(),
    best: readBest(),
    hero: { x: WORLD / 2, y: WORLD / 2, hp: 100, max: 100, facing: 1 },
    foes: [], gems: [],
  };
}
function unlock() {
  if (E.audio && typeof E.audio.unlock === "function") { try { E.audio.unlock(); } catch { /* headless */ } }
}
function play(name) { if (E.audio && state.mode === "play") { try { E.audio.play(name); } catch { /* no device */ } } }
function held(action, codes) {
  if (qa) return codes.some((c) => qa.has(c));
  if (codes.some((c) => touch.has(c))) return true;
  return !!(input && input.down(action));
}
function pressed(action) { return !!(input && input.pressed(action)); }
function bounds(x, y, pad) {
  return { x: clamp(x, pad, WORLD - pad), y: clamp(y, pad, WORLD - pad) };
}
function stack(id) { return state.stacks[id] || 0; }
function reach() { return 118 + stack("cleave") * 16; }
function speed() { return 210 * (1 + stack("haste") * 0.08); }
function magnet() { return 180 * (1 + stack("magnet") * 0.4); }

function spawnPack() {
  const edge = Math.floor(E.rng() * 4);
  const n = 2 + Math.min(4, Math.floor(state.t / 22));
  for (let i = 0; i < n && state.foes.length < 42; i++) {
    const along = 80 + E.rng() * (WORLD - 160);
    const pos = edge === 0 ? { x: along, y: 50 } : edge === 1 ? { x: WORLD - 50, y: along } : edge === 2 ? { x: along, y: WORLD - 50 } : { x: 50, y: along };
    const brute = state.t > 18 && E.rng() < 0.28;
    state.foes.push(brute
      ? { kind: "shambler", x: pos.x, y: pos.y, hp: 28 + state.level * 3, max: 28 + state.level * 3, flash: 0, hurt: 14, speed: 46, r: 36 }
      : { kind: "imp", x: pos.x, y: pos.y, hp: 8 + state.level, max: 8 + state.level, flash: 0, hurt: 7, speed: 86, r: 22 });
  }
}
function hurtFoe(f, amount, ox, oy) {
  f.hp -= amount;
  f.flash = 0.1;
  const k = norm(f.x - ox, f.y - oy);
  const p = bounds(f.x + k.x * 12, f.y + k.y * 12, f.r);
  f.x = p.x; f.y = p.y;
}
function slash() {
  const h = state.hero;
  let aim = h.facing > 0 ? 0 : Math.PI, best = 1e9, tx = h.x + h.facing * 80, ty = h.y;
  for (const f of state.foes) {
    const d = dist(h.x, h.y, f.x, f.y);
    if (d < best) { best = d; aim = Math.atan2(f.y - h.y, f.x - h.x); tx = f.x; ty = f.y; }
  }
  state.slashAng = aim;
  state.slashT = 0.16;
  const half = 0.7 + stack("cleave") * 0.06;
  const dmg = 10 + stack("cleave") * 3;
  const rad = reach();
  for (const f of state.foes) {
    const d = dist(h.x, h.y, f.x, f.y);
    let da = Math.atan2(f.y - h.y, f.x - h.x) - aim;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    if (d < rad + f.r && Math.abs(da) < half) hurtFoe(f, dmg, h.x, h.y);
  }
  play("swing");
  fx.burst("hitSpark", (h.x + tx) / 2, (h.y + ty) / 2);
  return { tx, ty, aim };
}
function offerCards() {
  const pool = UPS.filter((u) => stack(u.id) < u.max);
  state.offer = [];
  const bag = pool.slice();
  while (state.offer.length < 3 && bag.length) state.offer.push(bag.splice(Math.floor(E.rng() * bag.length), 1)[0]);
  state.mode = state.offer.length ? "cards" : "play";
}
function gainXp(n) {
  state.xp += n;
  if (state.xp < state.next) return;
  state.xp -= state.next;
  state.next = Math.floor(state.next * 1.32 + 3);
  state.level += 1;
  offerCards();
}
function pick(card) {
  if (!card) return;
  const h = state.hero;
  if (card.id === "heart") { h.max += 12; h.hp = clamp(h.hp + 12, 0, h.max); }
  if (card.id === "elixir") h.hp = clamp(h.hp + 28, 0, h.max);
  state.stacks[card.id] += 1;
  state.offer = [];
  state.mode = "play";
}
function hurtHero(amount, fx0, fy0) {
  if (state.iframes > 0) return;
  const h = state.hero;
  h.hp = clamp(h.hp - amount, 0, h.max);
  state.iframes = 0.55;
  const k = norm(h.x - fx0, h.y - fy0);
  const p = bounds(h.x + k.x * 26, h.y + k.y * 26, 36);
  h.x = p.x; h.y = p.y;
  fx.shake(6, 0.12);
  fx.burst("hitSpark", h.x, h.y);
  play("hurt");
  if (h.hp <= 0) { state.mode = "dead"; writeBest(); }
}
function killFoe(i) {
  const f = state.foes[i];
  state.gems.push({ x: f.x, y: f.y });
  state.kills += 1;
  state.foes.splice(i, 1);
  play("hit");
}

function step(dt) {
  if (qa && qa.size && state.mode === "title") state.mode = "play";
  if (state.mode === "title") { if (pressed("restart") || pressed("one")) { unlock(); state.mode = "play"; } return; }
  if (state.mode === "dead") { if (pressed("restart") || pressed("one")) { reset(); state.mode = "play"; } return; }
  if (state.mode === "cards") {
    const keys = ["one", "two", "three"];
    for (let i = 0; i < state.offer.length; i++) if (pressed(keys[i])) pick(state.offer[i]);
    return;
  }
  state.t += dt;
  const h = state.hero;
  if (pressed("restart")) { reset(); state.mode = "play"; return; }
  const mx = (held("right", ["KeyD", "ArrowRight"]) ? 1 : 0) - (held("left", ["KeyA", "ArrowLeft"]) ? 1 : 0);
  const my = (held("down", ["KeyS", "ArrowDown"]) ? 1 : 0) - (held("up", ["KeyW", "ArrowUp"]) ? 1 : 0);
  const n = norm(mx, my);
  const pos = bounds(h.x + n.x * speed() * dt, h.y + n.y * speed() * dt, 36);
  h.x = pos.x; h.y = pos.y;
  if (n.len > 0 && n.x !== 0) h.facing = n.x > 0 ? 1 : -1;
  state.iframes = Math.max(0, state.iframes - dt);
  state.slashT = Math.max(0, state.slashT - dt);
  state.slashCd -= dt;
  if (state.slashCd <= 0) {
    state.slashCd = Math.max(0.28, 0.62 - stack("cleave") * 0.04);
    slash();
  }
  state.boltCd -= dt;
  if (stack("bolt") > 0 && state.boltCd <= 0 && state.foes.length) {
    state.boltCd = Math.max(0.28, 0.85 - stack("bolt") * 0.1);
    let best = null, bd = 1e9;
    for (const f of state.foes) { const d = dist(h.x, h.y, f.x, f.y); if (d < bd) { bd = d; best = f; } }
    if (best) {
      const k = norm(best.x - h.x, best.y - h.y);
      state.bolts.push({ x: h.x, y: h.y - 40, vx: k.x, vy: k.y, life: 0.9, dmg: 4 + stack("bolt") * 2 });
    }
  }
  for (let i = state.bolts.length - 1; i >= 0; i--) {
    const b = state.bolts[i];
    b.life -= dt;
    b.x += b.vx * 460 * dt; b.y += b.vy * 460 * dt;
    let hit = false;
    for (const f of state.foes) if (dist(b.x, b.y, f.x, f.y) < f.r + 12) { hurtFoe(f, b.dmg, b.x, b.y); hit = true; break; }
    if (hit || b.life <= 0) state.bolts.splice(i, 1);
  }
  state.sigilAng += dt * 1.6;
  const sigN = stack("sigil");
  if (sigN > 0) {
    const rad = 78 + sigN * 6;
    for (let s = 0; s < sigN; s++) {
      const a = state.sigilAng + (Math.PI * 2 * s) / sigN;
      const sx = h.x + Math.cos(a) * rad, sy = h.y - 30 + Math.sin(a) * rad * 0.62;
      for (const f of state.foes) if (dist(sx, sy, f.x, f.y) < f.r + 16) hurtFoe(f, (8 + sigN) * dt * 4, sx, sy);
    }
  }
  for (let i = state.foes.length - 1; i >= 0; i--) {
    const f = state.foes[i];
    if (f.hp <= 0) { killFoe(i); continue; }
    f.flash = Math.max(0, f.flash - dt);
    const d = norm(h.x - f.x, h.y - f.y);
    const p = bounds(f.x + d.x * f.speed * dt, f.y + d.y * f.speed * dt, f.r);
    f.x = p.x; f.y = p.y;
    if (dist(h.x, h.y, f.x, f.y) < f.r + 28) hurtHero(f.hurt, f.x, f.y);
  }
  for (let i = 0; i < state.foes.length; i++) {
    for (let j = i + 1; j < state.foes.length; j++) {
      const a = state.foes[i], b = state.foes[j];
      const d = dist(a.x, a.y, b.x, b.y), need = a.r + b.r;
      if (d > 0 && d < need) {
        const k = norm(b.x - a.x, b.y - a.y), push = (need - d) * 0.5;
        a.x -= k.x * push; a.y -= k.y * push; b.x += k.x * push; b.y += k.y * push;
      }
    }
  }
  const pull = magnet();
  for (let i = state.gems.length - 1; i >= 0; i--) {
    const g = state.gems[i];
    const d = dist(h.x, h.y, g.x, g.y);
    if (d < pull) {
      const k = norm(h.x - g.x, h.y - g.y);
      g.x += k.x * 360 * dt; g.y += k.y * 360 * dt;
    }
    if (d < 30) { state.gems.splice(i, 1); gainXp(1); play("gem"); }
  }
  state.spawnIn -= dt;
  if (state.spawnIn <= 0) { state.spawnIn = Math.max(0.55, 1.45 - state.t / 200); spawnPack(); }
  const k = Math.min(1, dt * 6);
  cam.jumpTo(h.x + (1 - k) * (cam.x - h.x), h.y + (1 - k) * (cam.y - h.y));
  fx.step(dt);
}

function clock(t) {
  const s = Math.max(0, Math.floor(t));
  return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
}
function cardFrame() {
  const step = Math.floor(cardRenders / 5) % CARD_PING;
  return step < CARD_N ? step : CARD_PING - step;
}
function cardBoxes() {
  const cw = 220, gap = 22, n = state.offer.length;
  const total = n * cw + Math.max(0, n - 1) * gap;
  let x = (VIEW_W - total) / 2;
  return state.offer.map((card, i) => {
    const b = { card, i, x, y: 128, w: cw, h: 300 };
    x += cw + gap;
    return b;
  });
}
function feet(img, x, y, w, h, flip) {
  if (IMG.shadow) drawSprite(ctx, IMG.shadow, x, y + 8, { w: w * 0.7, h: 22, anchorX: 0.5, anchorY: 0.5, alpha: 0.8 });
  drawSprite(ctx, img, x, y, { w, h, anchorX: 0.5, anchorY: 0.92, flipX: !!flip });
}
function render() {
  const shake = fx.offset();
  const camX = clamp(cam.x - VIEW_W / 2 + shake.x, 0, Math.max(0, WORLD - VIEW_W));
  const camY = clamp(cam.y - VIEW_H / 2 + shake.y, 0, Math.max(0, WORLD - VIEW_H));
  clearFrame(ctx, VIEW_W, VIEW_H, "#14060a");
  ctx.save();
  ctx.translate(-camX, -camY);
  if (IMG.floor) drawTiledFloor(ctx, IMG.floor, camX, camY, VIEW_W, VIEW_H, 512, WORLD, WORLD);
  else drawRect(ctx, 0, 0, WORLD, WORLD, "#1a100f");
  const h = state.hero;
  for (const g of state.gems) drawSprite(ctx, IMG.gem, g.x, g.y, { w: 28, h: 36, anchorX: 0.5, anchorY: 0.7 });
  const sigN = stack("sigil");
  for (let s = 0; s < sigN; s++) {
    const a = state.sigilAng + (Math.PI * 2 * s) / sigN;
    drawSprite(ctx, IMG.sigil, h.x + Math.cos(a) * (78 + sigN * 6), h.y - 30 + Math.sin(a) * (78 + sigN * 6) * 0.62, { w: 36, h: 36 });
  }
  for (const b of state.bolts) drawSprite(ctx, IMG.bolt, b.x, b.y, { w: 22, h: 48, angle: Math.atan2(b.vy, b.vx) + Math.PI / 2 });
  const sorted = state.foes.slice().sort((a, b) => a.y - b.y);
  for (const f of sorted) {
    const img = f.kind === "shambler" ? IMG.shambler : IMG.imp;
    const w = f.kind === "shambler" ? 92 : 64;
    const hh = f.kind === "shambler" ? 104 : 74;
    feet(img, f.x, f.y, w, hh, f.x > h.x);
    if (f.flash > 0) drawRect(ctx, f.x - w / 2, f.y - hh, w, hh, "#fff2ea", 0.35);
  }
  feet(IMG.hero, h.x, h.y, 108, 156, h.facing < 0);
  if (state.slashT > 0 && IMG.slash) {
    const sc = reach() * 2.1;
    drawSprite(ctx, IMG.slash, h.x, h.y - 36, { w: sc, h: sc, angle: state.slashAng, alpha: state.slashT / 0.16 });
  }
  ctx.restore();

  drawBar(ctx, 24, 20, 240, 14, h.hp / h.max, { fill: "#c4303a", bg: "#2a1014" });
  drawBar(ctx, 24, 40, 240, 8, state.xp / state.next, { fill: "#e8c36a", bg: "#2a2014" });
  nameTag(ctx, 24, 68, "LV " + state.level + "    " + state.kills + "    " + clock(state.t), "#f3e6c8", { align: "left", font: "16px Georgia, serif", lineWidth: 3 });

  if (state.mode !== "play") {
    cardRenders += 1;
    drawRect(ctx, 0, 0, VIEW_W, VIEW_H, "#14060a", state.mode === "title" ? 0.42 : 0.72);
    if (state.mode === "title") {
      if (IMG.hero) drawSprite(ctx, IMG.hero, VIEW_W / 2, 500, { w: 210, h: 300, anchorX: 0.5, anchorY: 1 });
      nameTag(ctx, VIEW_W / 2, 78, "BOOBA SURVIVORS", "#e8c36a", { font: "48px Georgia, serif", lineWidth: 6 });
      nameTag(ctx, VIEW_W / 2, 118, "WASD moves. The slash aims itself.", "#f3e6c8", { font: "18px Georgia, serif", lineWidth: 3 });
      const bk = state.best && state.best.kills ? "Best  " + state.best.kills + " kills   " + clock(state.best.time || 0) : "Hold the stone until the blood runs out.";
      nameTag(ctx, VIEW_W / 2, 148, bk, "#c9b598", { font: "15px Georgia, serif", lineWidth: 3 });
    } else if (state.mode === "dead") {
      nameTag(ctx, VIEW_W / 2, 200, "SHE BLED OUT", "#e8c36a", { font: "46px Georgia, serif", lineWidth: 6 });
      nameTag(ctx, VIEW_W / 2, 252, clock(state.t) + "    " + state.kills + " kills    level " + state.level, "#f3e6c8", { font: "18px Georgia, serif", lineWidth: 3 });
    } else {
      nameTag(ctx, VIEW_W / 2, 78, "LEVEL " + state.level, "#e8c36a", { font: "28px Georgia, serif", lineWidth: 4 });
      const frame = cardFrame();
      for (const box of cardBoxes()) {
        drawRect(ctx, box.x, box.y, box.w, box.h, "#1a0c10");
        drawStrokeRect(ctx, box.x, box.y, box.w, box.h, { color: "#e8c36a", width: 2 });
        const sheet = IMG[box.card.art];
        if (sheet) drawSpriteFrame(ctx, sheet, frame, CARD_FW, CARD_FH, box.x + box.w / 2, box.y + 96, { w: box.w - 16, h: 148 });
        nameTag(ctx, box.x + box.w / 2, box.y + 196, box.card.name, "#e8c36a", { font: "16px Georgia, serif", lineWidth: 3 });
        nameTag(ctx, box.x + box.w / 2, box.y + 226, box.card.line, "#f3e6c8", { font: "14px Georgia, serif", lineWidth: 3 });
        nameTag(ctx, box.x + box.w / 2, box.y + 270, String(box.i + 1), "#f3e6c8", { font: "20px Georgia, serif", lineWidth: 3 });
      }
    }
  }
  syncChrome();
}
function syncChrome() {
  const begin = document.getElementById("begin");
  const picks = document.getElementById("picks");
  const pad = document.getElementById("pad");
  if (begin) {
    begin.hidden = state.mode === "play" || state.mode === "cards";
    begin.textContent = state.mode === "dead" ? "AGAIN" : "BEGIN";
  }
  if (picks) picks.hidden = state.mode !== "cards";
  if (pad) pad.hidden = state.mode !== "play";
}
function pointer(ev) {
  unlock();
  const canvas = document.getElementById("c");
  const r = canvas.getBoundingClientRect();
  const x = ((ev.clientX - r.left) / r.width) * VIEW_W;
  const y = ((ev.clientY - r.top) / r.height) * VIEW_H;
  if (state.mode === "title") { state.mode = "play"; return; }
  if (state.mode === "dead") { reset(); state.mode = "play"; return; }
  if (state.mode !== "cards") return;
  for (const box of cardBoxes()) if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) pick(box.card);
}

reset();
window.__controlsTest = {
  getX: () => state.hero.x,
  getY: () => state.hero.y,
  setKeys(codes) { qa = new Set(codes || []); },
  start() { state.mode = "play"; },
};
const canvas = document.getElementById("c");
canvas.addEventListener("pointerdown", pointer);
document.getElementById("begin").addEventListener("pointerdown", (ev) => { ev.preventDefault(); ev.stopPropagation(); unlock(); if (state.mode === "dead") reset(); state.mode = "play"; });
for (const b of document.querySelectorAll("button[data-code]")) {
  const code = b.getAttribute("data-code");
  const down = (ev) => { ev.preventDefault(); touch.add(code); unlock(); };
  const up = (ev) => { ev.preventDefault(); touch.delete(code); };
  b.addEventListener("pointerdown", down);
  b.addEventListener("pointerup", up);
  b.addEventListener("pointercancel", up);
  b.addEventListener("pointerleave", up);
}
for (const b of document.querySelectorAll("button[data-pick]")) {
  b.addEventListener("pointerdown", (ev) => {
    ev.preventDefault(); ev.stopPropagation();
    const i = Number(b.getAttribute("data-pick"));
    if (state.mode === "cards" && state.offer[i]) pick(state.offer[i]);
  });
}
loop.on("input", () => input.step());
loop.on("logic", (e) => step(e.dt));
loop.on("render", () => render());
loop.start();
loadAssets(ART).then((imgs) => { IMG = imgs; }).catch(() => {});
