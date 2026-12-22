// Booba Survivors. One front-door import. The Sprite Maker set is unchanged:
// hero, imps, shamblers, slash, gems, bolts, sigils, floor, and the 12-frame strips.
import {
  createEngine, clamp, dist, norm,
  clearFrame, drawSprite, drawRect,
  drawStrokeRect, drawEllipseStroke, drawArcStroke, nameTag, loadAssets,
  createRoleController, drawTelegraphs,
  createChoreographyDirector,
  createSwarmDirector,
  createSpatialHashGrid,
  createWeaponProgression,
  createProgression,
  hitTarget, stepHitJuice, magneticPickup,
  createMeshGrid, resetMesh, applyHitRecoil, applySwingFollowThrough, drawDeformedSprite,
  MESH_PRESETS,
  createSceneManager, createSave, createToasts,
  ITEM, renderDom, createDirty,
  clipTotal, clipPos, frameAt,
  createSurvivorsMap,
} from "./vendor/newmann.js";

const VIEW_W = 960, VIEW_H = 540, SEED = 42;
const HEADLESS = typeof globalThis.__NEWMANN_LEGACY_CALLS__ === "object" && globalThis.__NEWMANN_LEGACY_CALLS__ !== null;
const map = createSurvivorsMap({ preset: "classic-dungeon", seed: SEED });

const E = createEngine({
  canvas: "c", seed: SEED, viewW: VIEW_W, viewH: VIEW_H, debug: false, lighting: false,
  impact: { masses: { hero: 3, fodder: 1, bruiser: 4 } },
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
  camera: { mode: "free", x: map.start.x, y: map.start.y, bounds: { x: 0, y: 0, w: map.width, h: map.height } },
});
const { ctx, input, camera: cam, fx, loop } = E;
const scenes = createSceneManager({ transition: 0, lock: 0, width: VIEW_W, height: VIEW_H });
const save = createSave({ name: "booba-survivors" });
const notes = createToasts({ seconds: 1.5, mode: "replace", maxQueue: 1 });
const hudDirty = createDirty({ dirty: ["hud"] });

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

const CARD_DURS = Object.freeze([
  5 / 60, 5 / 60, 5 / 60, 5 / 60, 5 / 60, 5 / 60,
  5 / 60, 5 / 60, 5 / 60, 5 / 60, 5 / 60, 5 / 60,
]);
const CARD_TOTAL = clipTotal(CARD_DURS);
const CARD_ART = {
  cleave: "cardCleave", gale: "cardCleave", sigil: "cardSigil", bolt: "cardBolt",
  haste: "cardHaste", heart: "cardHeart", magnet: "cardMagnet", elixir: "cardElixir",
};
let cardTime = 0;
const cardPose = { pos: 0, ended: false, dir: 1, cycle: 0 };

function stripFrame() {
  const pose = clipPos(cardTime, CARD_TOTAL, "pingpong", cardPose);
  return frameAt(pose.pos, CARD_DURS, pose.ended, pose.dir, CARD_TOTAL);
}

const weapons = createWeaponProgression({
  seed: SEED,
  startingWeapons: ["cleave"],
  maxWeapons: 3,
  maxPassives: 4,
  weapons: [
    {
      id: "cleave", name: "CRIMSON CLEAVE",
      levels: [
        { damage: 10, cooldown: 0.62, reach: 118, area: 0.7, knockback: 180, duration: 0.16, count: 1 },
        { damage: 13, cooldown: 0.56, reach: 134, area: 0.78, knockback: 200, duration: 0.16, count: 1 },
        { damage: 16, cooldown: 0.5, reach: 150, area: 0.86, knockback: 220, duration: 0.16, count: 1 },
        { damage: 19, cooldown: 0.44, reach: 166, area: 0.94, knockback: 240, duration: 0.16, count: 1 },
        { damage: 22, cooldown: 0.38, reach: 182, area: 1.02, knockback: 260, duration: 0.16, count: 1 },
      ],
    },
    {
      id: "bolt", name: "SCARLET BOLT",
      levels: [
        { damage: 6, cooldown: 0.85, speed: 460, knockback: 160, duration: 0.9, pierce: 0, count: 1 },
        { damage: 8, cooldown: 0.72, speed: 500, knockback: 190, duration: 0.9, pierce: 0, count: 1 },
        { damage: 10, cooldown: 0.6, speed: 540, knockback: 220, duration: 0.95, pierce: 1, count: 1 },
        { damage: 13, cooldown: 0.48, speed: 580, knockback: 250, duration: 1, pierce: 1, count: 2 },
      ],
    },
    {
      id: "sigil", name: "BLOOD SIGIL",
      levels: [
        { damage: 8, cooldown: 0.35, reach: 84, knockback: 40, duration: 0.2, count: 1 },
        { damage: 10, cooldown: 0.32, reach: 92, knockback: 48, duration: 0.2, count: 2 },
        { damage: 12, cooldown: 0.28, reach: 100, knockback: 56, duration: 0.2, count: 3 },
        { damage: 14, cooldown: 0.24, reach: 108, knockback: 64, duration: 0.2, count: 4 },
        { damage: 16, cooldown: 0.2, reach: 116, knockback: 72, duration: 0.2, count: 5 },
      ],
    },
  ],
  passives: [
    { id: "haste", name: "HASTE BOOTS", levels: [{ haste: 0.08 }, { haste: 0.16 }, { haste: 0.24 }, { haste: 0.32 }] },
    { id: "heart", name: "SANGUINE HEART", levels: [{ might: 0.1 }, { might: 0.2 }, { might: 0.3 }, { might: 0.4 }] },
    { id: "magnet", name: "SOUL MAGNET", levels: [{ pickupRange: 0.4 }, { pickupRange: 0.8 }, { pickupRange: 1.2 }] },
    { id: "elixir", name: "BLOOD ELIXIR", levels: [{ healAmount: 0 }, { healAmount: 0 }, { healAmount: 0 }, { healAmount: 0 }] },
  ],
  recipes: [{
    id: "gale", name: "CRIMSON GALE",
    baseWeapon: "cleave", catalystPassive: "haste",
    requiresWeaponLevel: 3, requiresPassiveLevel: 1,
    evolvedStats: { damage: 26, cooldown: 0.28, reach: 190, area: 1.15, knockback: 280, duration: 0.18, count: 1 },
  }],
  fallbackCard: { id: "elixir", name: "BLOOD ELIXIR", deltaSummary: "Heal now." },
});

const prog = createProgression({
  health: { maxHp: 100, iframeSec: 0.55 },
  xp: { base: 6, linear: 3, quadratic: 0 },
  upgrades: { seed: SEED },
});
prog.use(weapons.progressionPlugin());
const prog0 = prog.serialize();
const weapons0 = weapons.serialize();

const swarm = createSwarmDirector({ seed: SEED + 11 });
const swarm0 = swarm.serialize();
const grid = createSpatialHashGrid({ cellSize: 64 });
const roles = createRoleController({ seed: SEED + 3 });
const director = createChoreographyDirector({
  seed: SEED + 7,
  viewport: { x: 0, y: 0, width: VIEW_W, height: VIEW_H },
  globalCooldownSec: 5,
  minWarningLeadSec: 0.6,
  patternCooldowns: { "pack-burst": 7, encirclement: 12, stampede: 8 },
  patterns: { "pack-burst": { leadSec: 0.6, count: 4 } },
  beatSchedule: [
    { atSec: 0.15, pattern: "pack-burst" },
    { atSec: 9, pattern: "stampede" },
    { atSec: 20, pattern: "encirclement" },
  ],
  eliteBeats: false,
});

const mesh = createMeshGrid(MESH_PRESETS.hero.cols, MESH_PRESETS.hero.rows);
const spriteApi = { drawStrokeRect, drawRect, drawEllipseStroke, drawArcStroke };
const bodies = new Map();
const foeFlash = new Map();
const choreoOwned = new Set();
const deadIds = [];
const bolts = [];
const gems = [];
const hero = { x: map.start.x, y: map.start.y, facing: 1, vx: 0, vy: 0 };
const heroBody = {
  get x() { return hero.x; },
  get y() { return hero.y; },
  bounds() { return { x: hero.x - 28, y: hero.y - 70, w: 56, h: 80 }; },
};
const slashBody = {
  bounds() {
    const rad = reach();
    return { x: hero.x - rad, y: hero.y - 36 - rad, w: rad * 2, h: rad * 2 };
  },
};

let state, qa = null, touch = new Set();
let offers = [];
let draftOpen = false;
let nextEnemy = 0;
let spawnIn = 2.4;
let slashCd = 0.12;
let slashT = 0;
let slashAng = 0;
let boltCd = 0.4;
let sigilCd = 0.2;
let sigilAng = 0;
let recoilLeft = 0;
let recoilAge = 0;
let recoilDir = -1;
let swingAge = -1;
let booted = false;

function readBest() {
  const saved = save.read("best");
  if (saved && typeof saved === "object") return saved;
  try {
    const old = JSON.parse(localStorage.getItem("booba-best") || "null");
    if (old && typeof old === "object") { save.write("best", old); return old; }
  } catch { /* headless or private */ }
  return {};
}
function writeBest() {
  const prev = readBest();
  const best = { kills: Math.max(prev.kills || 0, state.kills), time: Math.max(prev.time || 0, state.t) };
  save.write("best", best);
  state.best = best;
}
function toast(text) {
  notes.push(text);
  E.toasts.push(text);
}
function freshRun() {
  unlock();
  const from = scenes.mode();
  reset();
  if (from === "title") scenes.play("yard");
  else if (from === "pause") scenes.resume();
  else scenes.restart();
  if (scenes.mode() === "play") bootEncounter();
}
function syncHero() {
  state.hero.hp = prog.health.hp;
  state.hero.max = prog.health.maxHp;
  state.level = prog.xp.level;
  state.xp = prog.xp.xp;
  state.next = Math.max(1, prog.xp.xpToNext() || 1);
}
function reset() {
  fx.clear();
  for (const a of roles.actors().slice()) killActor(a);
  deadIds.length = 0;
  choreoOwned.clear();
  bolts.length = 0;
  gems.length = 0;
  offers = [];
  draftOpen = false;
  cardTime = 0;
  closeDraft();
  foeFlash.clear();
  grid.clear();
  prog.hydrate(prog0);
  weapons.hydrate(weapons0);
  swarm.hydrate(swarm0);
  hero.x = map.start.x;
  hero.y = map.start.y;
  hero.facing = 1;
  hero.vx = 0;
  hero.vy = 0;
  slashCd = 0.12;
  slashT = 0;
  boltCd = 0.4;
  sigilCd = 0.2;
  sigilAng = 0;
  spawnIn = 2.4;
  recoilLeft = 0;
  swingAge = -1;
  booted = false;
  state = {
    t: 0, kills: 0,
    best: readBest(),
    hero: { x: hero.x, y: hero.y, hp: 100, max: 100, facing: 1 },
  };
  syncHero();
  if (!bodies.has("hero")) {
    E.impact.add(heroBody, { mass: "hero" });
    E.hits.add(heroBody, { group: "hero" });
    E.hits.add(slashBody, { group: "slash" });
  }
}
function unlock() {
  if (E.audio && typeof E.audio.unlock === "function") { try { E.audio.unlock(); } catch { /* headless */ } }
}
function play(name) { if (E.audio && scenes.mode() === "play") { try { E.audio.play(name); } catch { /* no device */ } } }
function held(action, codes) {
  if (qa) return codes.some((c) => qa.has(c));
  if (codes.some((c) => touch.has(c))) return true;
  return !!(input && input.down(action));
}
function pressed(action) { return !!(input && input.pressed(action)); }
function bounds(x, y, pad) {
  return { x: clamp(x, pad, map.width - pad), y: clamp(y, pad, map.height - pad) };
}
function onFloor(x, y, radius) {
  const box = bounds(x, y, radius);
  const hit = map.resolveCircleCollision(box.x, box.y, radius);
  return { x: hit.x, y: hit.y };
}
function spawnPoint(x, y, radius, offscreen) {
  const spot = map.resolveSpawnPoint(x, y, {
    minClearance: Math.max(26, radius || 26),
    playerX: hero.x,
    playerY: hero.y,
    minPlayerDist: offscreen ? 140 : 0,
    avoidViewport: !!offscreen,
    viewport: { x: cam.x - VIEW_W / 2, y: cam.y - VIEW_H / 2, w: VIEW_W, h: VIEW_H },
  });
  return spot.ok ? { x: spot.x, y: spot.y } : null;
}
function mods() {
  const s = prog.stats();
  return {
    haste: Math.max(0, s.haste || 0),
    might: Math.max(0, s.might || 0),
    move: Math.max(0, s.moveSpeed || 0),
    magnet: Math.max(0, s.pickupRange || 0),
    damage: Math.max(0, s.damage || 0),
  };
}
function speed() {
  const m = mods();
  return 210 * (1 + m.haste + m.move);
}
function reach() {
  if (!weapons.hasWeapon("cleave")) return 118;
  return weapons.getWeaponStats("cleave", { damageFlat: mods().damage }).reach || 118;
}
function weaponStats(id) {
  const external = {};
  const flat = mods().damage;
  if (flat) external.damageFlat = flat;
  return weapons.getWeaponStats(id, external);
}
function wholeDmg(n) { return Math.max(1, Math.round(n || 1)); }
function roleRadius(actor) { return actor.role === "bruiser" || actor.role === "miniboss" ? 36 : 22; }
function activeRoles() { return roles.alive().map((a) => ({ role: a.role, id: a.id })); }
function kindOf(role) { return role === "bruiser" || role === "miniboss" ? "shambler" : "imp"; }

function spawnAdmitted(role, x, y, id, offscreen) {
  const active = activeRoles();
  const gate = swarm.canSpawn(role, active);
  if (!gate.ok) {
    E.events.emit("swarm-refuse", { role, reason: gate.reason });
    return null;
  }
  const p = spawnPoint(x, y, 28, offscreen);
  if (!p) {
    E.events.emit("swarm-refuse", { role, reason: "wall" });
    return null;
  }
  swarm.admit(role, active);
  const ring = prog.pacingNow().ringIndex || 0;
  const stats = role === "bruiser" || role === "miniboss"
    ? { hp: 28 + ring * 6, contactDamage: 14, speed: 46 }
    : { hp: 8 + ring * 2, contactDamage: 7, speed: 86 };
  const actor = roles.spawn(role, { id: id || (role + "-" + (nextEnemy++)), x: p.x, y: p.y, stats });
  const body = {
    id: actor.id,
    get x() { return actor.x; },
    get y() { return actor.y; },
    bounds() {
      const r = roleRadius(actor);
      return { x: actor.x - r, y: actor.y - r, w: r * 2, h: r * 2 };
    },
  };
  bodies.set(actor.id, body);
  E.hits.add(body, { group: "enemy" });
  E.impact.add(body, { mass: role === "bruiser" ? "bruiser" : "fodder" });
  grid.update(actor.id, actor.x, actor.y, roleRadius(actor), "enemy");
  return actor;
}

function bootEncounter() {
  if (booted) return;
  booted = true;
  const batch = swarm.planSpawnBatch([], undefined, 2);
  batch.spawns.forEach((role, i) => {
    const ang = i === 0 ? 0 : 0.6;
    spawnAdmitted(role, hero.x + Math.cos(ang) * 78, hero.y + Math.sin(ang) * 36);
  });
  if (!roles.alive().length) spawnAdmitted("fodder", hero.x + 78, hero.y);
}

function killActor(actor) {
  if (!actor) return;
  const body = bodies.get(actor.id);
  if (body) {
    E.hits.remove(body);
    E.impact.remove(body);
    bodies.delete(actor.id);
  }
  grid.remove(actor.id);
  foeFlash.delete(actor.id);
  choreoOwned.delete(actor.id);
  if (!actor.dead && roles.get(actor.id)) roles.takeDamage(actor.id, 999);
  if (roles.get(actor.id)) roles.remove(actor.id);
  deadIds.push(actor.id);
}

function viewBox() {
  return { x: cam.x - VIEW_W / 2, y: cam.y - VIEW_H / 2, width: VIEW_W, height: VIEW_H };
}

function onChoreo(events, phase) {
  for (const e of events) {
    if (phase === "spawn" && e.type === "spawn") {
      if (!roles.get(e.enemyId)) {
        const role = e.role === "bruiser" ? "bruiser" : "fodder";
        const born = spawnAdmitted(role, e.x, e.y, e.enemyId);
        if (born) choreoOwned.add(born.id);
      }
    } else if (phase === "spawn" && e.type === "choreography-start") {
      E.events.emit("choreography-start", { pattern: e.pattern });
    } else if (phase === "steer" && e.type === "steer") {
      const a = roles.get(e.enemyId);
      if (a && !a.dead) {
        const p = onFloor(e.x, e.y, roleRadius(a));
        a.setPosition(p.x, p.y);
      }
    }
  }
}

function strikeActor(actor, dmg, ox, oy, knock, sound) {
  const body = bodies.get(actor.id);
  if (body) E.hits.overlaps(slashBody, body);
  const pose = { x: actor.x, y: actor.y };
  const k = norm(actor.x - ox, actor.y - oy);
  const juice = hitTarget(E, pose, {
    dx: k.x || hero.facing,
    dy: k.y,
    intensity: actor.role === "bruiser" ? 1.1 : 0.75,
    knockback: knock,
    sound: sound || "hit",
    particles: "hitSpark",
    flash: 0.05,
    targetMass: actor.role === "bruiser" ? 4 : 1,
    impactMass: 3,
  });
  const res = roles.takeDamage(actor.id, wholeDmg(dmg), {
    knockbackX: juice.knockback.dx,
    knockbackY: juice.knockback.dy,
  });
  foeFlash.set(actor.id, 0.1);
  E.events.emit("hit", { id: actor.id, role: actor.role, dmg: wholeDmg(dmg) });
  if (res.died) {
    if (actor.role === "fodder") swarm.fodderKilled();
    gems.push({ x: actor.x, y: actor.y, vx: 0, vy: 0, collected: false, xp: 1 });
    state.kills += 1;
    toast(kindOf(actor.role) === "shambler" ? "Shambler down" : "Imp down");
    killActor(actor);
    play("hit");
  }
}

function slash() {
  const stats = weaponStats("cleave");
  let aim = hero.facing > 0 ? 0 : Math.PI;
  let best = 1e9;
  for (const a of roles.alive()) {
    const d = dist(hero.x, hero.y, a.x, a.y);
    if (d < best) { best = d; aim = Math.atan2(a.y - hero.y, a.x - hero.x); }
  }
  slashAng = aim;
  slashT = stats.duration || 0.16;
  swingAge = 0;
  const half = stats.area || 0.7;
  const rad = stats.reach || 118;
  const near = grid.queryRadius(hero.x, hero.y, rad + 40, { tag: "enemy" });
  for (const id of near) {
    const a = roles.get(id);
    if (!a || a.dead) continue;
    const d = dist(hero.x, hero.y, a.x, a.y);
    let da = Math.atan2(a.y - hero.y, a.x - hero.x) - aim;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    if (d < rad + roleRadius(a) && Math.abs(da) < half) strikeActor(a, stats.damage, hero.x, hero.y, stats.knockback || 180, "hit");
  }
  play("swing");
  E.events.emit("swing", { reach: rad, might: mods().might, haste: mods().haste });
  fx.burst("hitSpark", hero.x + Math.cos(aim) * 40, hero.y + Math.sin(aim) * 24);
}

function fireBolt() {
  if (!weapons.hasWeapon("bolt") || !roles.alive().length) return;
  const stats = weaponStats("bolt");
  weapons.estimateWeaponDps("bolt");
  const live = bolts.filter((b) => b.life > 0).length;
  if (live >= (stats.count || 1)) return;
  let best = null, bd = 1e9;
  for (const a of roles.alive()) {
    const d = dist(hero.x, hero.y, a.x, a.y);
    if (d < bd) { bd = d; best = a; }
  }
  if (!best) return;
  const k = norm(best.x - hero.x, best.y - hero.y);
  const bolt = {
    x: hero.x, y: hero.y - 40, vx: k.x, vy: k.y,
    life: stats.duration || 0.9,
    pierce: stats.pierce || 0,
    knock: stats.knockback || 160,
    dmg: wholeDmg(stats.damage),
    speed: stats.speed || 460,
    hit: {},
    bounds() { return { x: this.x - 10, y: this.y - 16, w: 20, h: 32 }; },
  };
  bolts.push(bolt);
  E.hits.add(bolt, { group: "bolt" });
  boltCd = stats.cooldown || 0.8;
}

function hurtHero(amount, dirX, dirY) {
  const raw = wholeDmg(amount);
  const hit = prog.takeDamage(raw);
  syncHero();
  if (!hit.applied) return;
  const pose = { x: hero.x, y: hero.y, vx: hero.vx, vy: hero.vy };
  const k = norm(dirX, dirY);
  hitTarget(E, pose, {
    dx: k.x || -hero.facing,
    dy: k.y,
    intensity: 0.8,
    knockback: 160,
    sound: "hurt",
    particles: "hitSpark",
    flash: 0.08,
    targetMass: 3,
    impactMass: 1.2,
  });
  hero.vx = pose.vx;
  hero.vy = pose.vy;
  recoilLeft = 0.45;
  recoilAge = 0;
  recoilDir = (k.x || -hero.facing) >= 0 ? 1 : -1;
  resetMesh(mesh);
  applyHitRecoil(mesh, { dirX: recoilDir, intensity: 1, phase: 0, anchorY: 1 });
  play("hurt");
  if (!prog.health.alive && (scenes.mode() === "play" || scenes.mode() === "pause")) {
    writeBest();
    scenes.gameOver();
  }
}

function takeOffer(i) {
  if (!draftOpen) return;
  const row = offers[i];
  if (!row || prog.pendingLevels <= 0) return;
  const card = row.card;
  const applied = weapons.applyPick(card, { atSec: state.t });
  if (card.targetId === "heart" || card.id === "heart") prog.health.addMaxHp(12);
  if (card.targetId === "elixir" || card.kind === "fallback" || (applied && applied.type === "fallback")) prog.heal(28);
  if (row.upgradeId) prog.applyUpgrade(row.upgradeId);
  offers = [];
  draftOpen = false;
  closeDraft();
  if (scenes.mode() === "pause") scenes.resume();
  syncHero();
  if (prog.pendingLevels > 0 && scenes.mode() === "play") openOffers();
}

function openOffers() {
  if (draftOpen || offers.length || prog.pendingLevels <= 0 || scenes.mode() !== "play") return;
  const cards = weapons.draftChoices({ count: 3 });
  if (!cards.length) return;
  const ledger = prog.draftUpgrades(3);
  const fallback = ledger[0] && ledger[0].id;
  offers = cards.map((card, i) => ({ card, upgradeId: (ledger[i] && ledger[i].id) || fallback }));
  draftOpen = true;
  scenes.pause();
  paintDraft();
}

function ensureDraftRoot() {
  if (typeof document === "undefined") return null;
  let root = document.getElementById("draft");
  if (root) return root;
  const stage = document.getElementById("stage");
  if (!stage) return null;
  root = document.createElement("div");
  root.id = "draft";
  root.hidden = true;
  root.style.cssText = "position:absolute;left:50%;top:88px;transform:translateX(-50%);z-index:4;display:flex;gap:14px;width:min(860px,92vw);color:#f3e6c8;font:16px Georgia,serif";
  const css = document.createElement("style");
  css.textContent = "#draft .rec{flex:1;background:#1a0c10;border:2px solid #e8c36a;padding:16px 14px 18px;min-height:160px;display:flex;flex-direction:column;justify-content:space-between}#draft h3{position:absolute;left:0;right:0;top:-42px;margin:0;text-align:center;color:#e8c36a;font:28px Georgia,serif}#draft button{margin-top:14px;height:44px;border-radius:10px}";
  document.head.appendChild(css);
  stage.appendChild(root);
  root.addEventListener("pointerdown", (ev) => {
    const btn = ev.target && ev.target.closest ? ev.target.closest("button") : null;
    if (!btn || !root.contains(btn)) return;
    ev.preventDefault();
    ev.stopPropagation();
    const raw = btn.getAttribute("data-pick");
    if (raw == null || !draftOpen) return;
    takeOffer(Number(raw));
  });
  return root;
}
function paintDraft() {
  const root = ensureDraftRoot();
  if (!root) return;
  root.hidden = false;
  renderDom(root, {
    type: "panel",
    active: "draft",
    tabs: [{
      id: "draft",
      items: [ITEM.heading("LEVEL " + state.level)].concat(offers.map((row, i) => ITEM.rec(
        row.card.name || "Offer",
        { label: String(i + 1), data: { pick: i } },
        row.card.deltaSummary || ""
      ))),
    }],
  }, { escape: "all" });
  cardTime = 0;
  const recs = root.querySelectorAll(".rec");
  for (let i = 0; i < recs.length; i++) {
    const sheet = document.createElement("div");
    sheet.className = "strip";
    sheet.style.cssText = "display:block;width:204px;height:153px;margin:0 auto 10px";
    recs[i].insertBefore(sheet, recs[i].firstChild);
  }
  paintStrips();
}
function paintStrips() {
  const root = typeof document === "undefined" ? null : document.getElementById("draft");
  if (!root || root.hidden) return;
  const frame = stripFrame();
  const boxes = root.querySelectorAll(".strip");
  const fw = 204, fh = 153;
  for (let i = 0; i < boxes.length; i++) {
    const row = offers[i];
    const key = row && (CARD_ART[row.card.targetId] || CARD_ART[row.card.id] || "cardElixir");
    const url = key && ART[key];
    if (!url) continue;
    boxes[i].style.backgroundImage = "url(\"" + url + "\")";
    boxes[i].style.backgroundRepeat = "no-repeat";
    boxes[i].style.backgroundSize = (fw * CARD_DURS.length) + "px " + fh + "px";
    boxes[i].style.backgroundPosition = (-frame * fw) + "px 0px";
  }
}
function closeDraft() {
  const root = typeof document === "undefined" ? null : document.getElementById("draft");
  if (!root) return;
  root.innerHTML = "";
  root.hidden = true;
}
function ensureHudRoot() {
  if (typeof document === "undefined") return null;
  let root = document.getElementById("hud");
  if (root) return root;
  const stage = document.getElementById("stage");
  if (!stage) return null;
  root = document.createElement("div");
  root.id = "hud";
  root.style.cssText = "position:absolute;left:18px;top:16px;width:240px;z-index:3;pointer-events:none;color:#f3e6c8;font:15px Georgia,serif";
  const css = document.createElement("style");
  css.textContent = "#hud .bar{height:14px;background:#2a1014;margin:0 0 6px}#hud .bar b{display:block;height:100%}#hud .bar+.bar{height:8px;background:#2a2014}#hud .row{display:flex;justify-content:space-between;margin-top:2px}";
  document.head.appendChild(css);
  stage.appendChild(root);
  return root;
}
function paintHud() {
  const root = ensureHudRoot();
  if (!root || !state) return;
  const hp = state.hero.max > 0 ? Math.round(100 * state.hero.hp / state.hero.max) : 0;
  const xp = Math.round(100 * (prog.xp.progress() || 0));
  renderDom(root, {
    type: "panel",
    active: "hud",
    tabs: [{
      id: "hud",
      items: [
        ITEM.bar(hp, "#c4303a"),
        ITEM.bar(xp, "#e8c36a"),
        ITEM.row("LV", state.level),
        ITEM.row("TIME", clock(state.t)),
        ITEM.row("KILLS", state.kills),
      ],
    }],
  }, { escape: "all" });
}
function syncHud() {
  if (!state) return;
  const hp = state.hero.max > 0 ? state.hero.hp + "/" + state.hero.max : "0";
  hudDirty.watch("hp", hp, "hud");
  hudDirty.watch("xp", String(Math.round(1000 * (prog.xp.progress() || 0))), "hud");
  hudDirty.watch("lv", state.level, "hud");
  hudDirty.watch("t", clock(state.t), "hud");
  hudDirty.watch("k", state.kills, "hud");
  if (hudDirty.consume("hud")) paintHud();
}

function step(dt) {
  dt = Math.min(dt, 0.05);
  scenes.step(dt);
  notes.tick(dt);
  E.toasts.tick(dt);
  if (qa && qa.size && scenes.mode() === "title") freshRun();
  if (scenes.mode() === "title") {
    if (pressed("restart") || pressed("one")) freshRun();
    return;
  }
  if (scenes.mode() === "over") {
    if (pressed("restart") || pressed("one")) freshRun();
    return;
  }
  if (draftOpen) {
    cardTime += dt;
    const keys = ["one", "two", "three"];
    for (let i = 0; i < offers.length; i++) if (pressed(keys[i])) takeOffer(i);
    return;
  }
  if (scenes.mode() !== "play") return;
  const stopped = stepHitJuice(E, dt, { targets: [hero].concat(gems) });
  if (stopped > 0) { fx.step(dt); return; }

  state.t += dt;
  prog.tick(dt);
  weapons.setTime(state.t);
  swarm.setTime(state.t);
  syncHero();
  if (pressed("restart")) { freshRun(); return; }
  if (!booted) bootEncounter();

  const pace = speed();
  const mx = (held("right", ["KeyD", "ArrowRight"]) ? 1 : 0) - (held("left", ["KeyA", "ArrowLeft"]) ? 1 : 0);
  const my = (held("down", ["KeyS", "ArrowDown"]) ? 1 : 0) - (held("up", ["KeyW", "ArrowUp"]) ? 1 : 0);
  const n = norm(mx, my);
  hero.vx *= Math.exp(-8 * dt);
  hero.vy *= Math.exp(-8 * dt);
  const pos = onFloor(hero.x + (n.x * pace + hero.vx) * dt, hero.y + (n.y * pace + hero.vy) * dt, 28);
  hero.x = pos.x;
  hero.y = pos.y;
  state.hero.x = hero.x;
  state.hero.y = hero.y;
  if (n.len > 0 && n.x !== 0) { hero.facing = n.x > 0 ? 1 : -1; state.hero.facing = hero.facing; }

  slashT = Math.max(0, slashT - dt);
  slashCd -= dt;
  if (slashCd <= 0 && weapons.hasWeapon("cleave")) {
    slashCd = weaponStats("cleave").cooldown || 0.62;
    slash();
  }
  boltCd -= dt;
  if (boltCd <= 0 && weapons.hasWeapon("bolt")) fireBolt();
  sigilCd -= dt;
  sigilAng += dt * (1.2 + mods().haste);
  if (weapons.hasWeapon("sigil") && sigilCd <= 0) {
    const stats = weaponStats("sigil");
    sigilCd = stats.cooldown || 0.35;
    const nOrbs = stats.count || 1;
    const rad = stats.reach || 84;
    for (let s = 0; s < nOrbs; s++) {
      const a = sigilAng + (Math.PI * 2 * s) / nOrbs;
      const sx = hero.x + Math.cos(a) * rad;
      const sy = hero.y - 30 + Math.sin(a) * rad * 0.62;
      const orb = { bounds() { return { x: sx - 16, y: sy - 16, w: 32, h: 32 }; } };
      const near = grid.queryRadius(sx, sy, 36, { tag: "enemy" });
      for (const id of near) {
        const foe = roles.get(id);
        const body = bodies.get(id);
        if (!foe || foe.dead || !body || !E.hits.overlaps(orb, body)) continue;
        strikeActor(foe, stats.damage, sx, sy, stats.knockback || 40, "hit");
        break;
      }
    }
  }

  for (let i = bolts.length - 1; i >= 0; i--) {
    const b = bolts[i];
    b.life -= dt;
    b.x += b.vx * b.speed * dt;
    b.y += b.vy * b.speed * dt;
    const near = grid.queryRadius(b.x, b.y, 36, { tag: "enemy" });
    for (const id of near) {
      if (b.life <= 0) break;
      if (b.hit[id]) continue;
      const a = roles.get(id);
      const body = bodies.get(id);
      if (!a || a.dead || !body || !E.hits.overlaps(b, body)) continue;
      b.hit[id] = true;
      strikeActor(a, b.dmg, b.x, b.y, b.knock, "hit");
      b.pierce -= 1;
      if (b.pierce < 0) b.life = 0;
    }
    if (b.life <= 0 || b.x < 0 || b.y < 0 || b.x > map.width || b.y > map.height) {
      E.hits.remove(b);
      bolts.splice(i, 1);
    }
  }

  const beat = director.tick(dt, {
    player: { x: hero.x, y: hero.y, vx: n.x * pace, vy: n.y * pace },
    viewport: viewBox(),
    deadEnemyIds: deadIds,
    ringIndex: swarm.ringIndex,
  });
  onChoreo(beat.events, "spawn");
  map.updateFlowField(hero.x, hero.y);
  const roleEvents = roles.step(dt, { player: { x: hero.x, y: hero.y } });
  for (const e of roleEvents) {
    if (e.type === "attack-commit" && e.shape && e.shape.kind === "circle") {
      if (dist(hero.x, hero.y, e.shape.x, e.shape.y) <= e.shape.radius + 18) hurtHero(e.damage || 3, hero.x - e.shape.x, hero.y - e.shape.y);
    }
  }
  onChoreo(beat.events, "steer");
  for (const a of roles.alive()) {
    const p = onFloor(a.x, a.y, roleRadius(a));
    a.setPosition(p.x, p.y);
    grid.update(a.id, a.x, a.y, roleRadius(a), "enemy");
  }
  grid.update("hero", hero.x, hero.y, 28, "hero");
  const touching = grid.queryRadius(hero.x, hero.y, 48, { tag: "enemy" });
  for (const id of touching) {
    const a = roles.get(id);
    if (!a || a.dead) continue;
    if (dist(hero.x, hero.y, a.x, a.y) < roleRadius(a) + 18) hurtHero(a.contactDamage || 1, hero.x - a.x, hero.y - a.y);
  }

  const pull = 180 * (1 + mods().magnet);
  magneticPickup(hero, gems, {
    dt,
    pullRadius: pull,
    collectRadius: 28,
    onCollect(g) {
      if (g.taken) return;
      g.taken = true;
      const got = prog.collectGem(g.xp || 1);
      play("gem");
      E.events.emit("gem", { level: prog.xp.level, pending: got.pendingLevels });
      if (got.pendingLevels > 0) { toast("Level " + prog.xp.level); openOffers(); }
    },
  });
  for (let i = gems.length - 1; i >= 0; i--) if (gems[i].collected || gems[i].taken) gems.splice(i, 1);

  spawnIn -= dt;
  if (spawnIn <= 0) {
    const density = swarm.densityNow();
    spawnIn = density.interval || 2.4;
    const gate = director.canStart("pack-burst");
    E.events.emit("spawn-gate", { ok: gate.ok, reason: gate.reason, ring: density.ringIndex });
    if (gate.ok) {
      const req = director.request("pack-burst", { player: { x: hero.x, y: hero.y }, viewport: viewBox() });
      onChoreo(req.events, "spawn");
    } else {
      const batch = swarm.planSpawnBatch(activeRoles(), undefined, 2);
      batch.spawns.forEach((role, i) => {
        const edge = (nextEnemy + i) % 4;
        const along = 80 + ((nextEnemy * 113 + i * 40) % (map.width - 160));
        const pos = edge === 0 ? { x: along, y: 50 } : edge === 1 ? { x: map.width - 50, y: along } : edge === 2 ? { x: along, y: map.height - 50 } : { x: 50, y: along };
        spawnAdmitted(role, pos.x, pos.y, undefined, true);
      });
    }
  }

  if (recoilLeft > 0) {
    resetMesh(mesh);
    applyHitRecoil(mesh, { dirX: recoilDir, intensity: 1, phase: recoilAge, anchorY: 1 });
    recoilAge += dt;
    recoilLeft -= dt;
  } else if (swingAge >= 0) {
    resetMesh(mesh);
    applySwingFollowThrough(mesh, { dirX: hero.facing, intensity: 1, phase: swingAge, anchorY: 1 });
    swingAge += dt;
    if (swingAge > 0.45) swingAge = -1;
  }

  const k = Math.min(1, dt * 6);
  cam.jumpTo(hero.x + (1 - k) * (cam.x - hero.x), hero.y + (1 - k) * (cam.y - hero.y));
  fx.step(dt);
  syncHero();
}

function clock(t) {
  const s = Math.max(0, Math.floor(t));
  return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
}
function feet(img, x, y, w, h, flip) {
  if (IMG.shadow) drawSprite(ctx, IMG.shadow, x, y + 8, { w: w * 0.7, h: 22, anchorX: 0.5, anchorY: 0.5, alpha: 0.8 });
  drawSprite(ctx, img, x, y, { w, h, anchorX: 0.5, anchorY: 0.92, flipX: !!flip });
}
function render() {
  const shake = fx.offset();
  const camX = clamp(cam.x - VIEW_W / 2 + shake.x, 0, Math.max(0, map.width - VIEW_W));
  const camY = clamp(cam.y - VIEW_H / 2 + shake.y, 0, Math.max(0, map.height - VIEW_H));
  clearFrame(ctx, VIEW_W, VIEW_H, "#14060a");
  ctx.save();
  ctx.translate(-camX, -camY);
  map.drawMap(ctx, { x: camX, y: camY, w: VIEW_W, h: VIEW_H }, {
    abyss: true,
    abyssParallax: 0.35,
    sprites: IMG.floor ? { floorSprite: IMG.floor, stoneFloorSprite: IMG.floor } : null,
    elapsedSec: state.t,
  });
  const tells = roles.getActiveTelegraphs().concat(director.getActiveTelegraphs());
  if (tells.length) drawTelegraphs(ctx, tells, spriteApi);
  for (const g of gems) if (!g.collected) drawSprite(ctx, IMG.gem, g.x, g.y, { w: 28, h: 36, anchorX: 0.5, anchorY: 0.7 });
  if (weapons.hasWeapon("sigil")) {
    const nOrbs = weaponStats("sigil").count || 1;
    const rad = weaponStats("sigil").reach || 84;
    for (let s = 0; s < nOrbs; s++) {
      const a = sigilAng + (Math.PI * 2 * s) / nOrbs;
      drawSprite(ctx, IMG.sigil, hero.x + Math.cos(a) * rad, hero.y - 30 + Math.sin(a) * rad * 0.62, { w: 36, h: 36 });
    }
  }
  for (const b of bolts) drawSprite(ctx, IMG.bolt, b.x, b.y, { w: 22, h: 48, angle: Math.atan2(b.vy, b.vx) + Math.PI / 2 });
  const sorted = roles.alive().slice().sort((a, b) => a.y - b.y);
  for (const f of sorted) {
    const sham = kindOf(f.role) === "shambler";
    const img = sham ? IMG.shambler : IMG.imp;
    const w = sham ? 92 : 64;
    const hh = sham ? 104 : 74;
    feet(img, f.x, f.y, w, hh, f.x > hero.x);
    if ((foeFlash.get(f.id) || 0) > 0) {
      foeFlash.set(f.id, Math.max(0, foeFlash.get(f.id) - 0.016));
      drawRect(ctx, f.x - w / 2, f.y - hh, w, hh, "#fff2ea", 0.35);
    }
  }
  const blink = prog.health.iframeLeft > 0 ? 0.55 : 1;
  if ((recoilLeft > 0 || swingAge >= 0) && IMG.hero) {
    if (IMG.shadow) drawSprite(ctx, IMG.shadow, hero.x, hero.y + 8, { w: 76, h: 22, anchorX: 0.5, anchorY: 0.5, alpha: 0.8 });
    ctx.save();
    if (hero.facing < 0) { ctx.translate(hero.x, 0); ctx.scale(-1, 1); ctx.translate(-hero.x, 0); }
    drawDeformedSprite(ctx, IMG.hero, mesh, { x: hero.x - 54, y: hero.y - 143, w: 108, h: 156 }, { alpha: blink });
    ctx.restore();
  } else {
    feet(IMG.hero, hero.x, hero.y, 108, 156, hero.facing < 0);
  }
  if (slashT > 0 && IMG.slash) {
    drawSprite(ctx, IMG.slash, hero.x, hero.y - 36, { w: reach() * 2.1, h: reach() * 2.1, angle: slashAng, alpha: Math.min(1, slashT / 0.16) });
  }
  ctx.restore();

  if (scenes.mode() !== "play") {
    drawRect(ctx, 0, 0, VIEW_W, VIEW_H, "#14060a", scenes.mode() === "title" ? 0.42 : 0.72);
    if (scenes.mode() === "title") {
      if (IMG.hero) drawSprite(ctx, IMG.hero, VIEW_W / 2, 500, { w: 210, h: 300, anchorX: 0.5, anchorY: 1 });
      nameTag(ctx, VIEW_W / 2, 78, "BOOBA SURVIVORS", "#e8c36a", { font: "48px Georgia, serif", lineWidth: 6 });
      nameTag(ctx, VIEW_W / 2, 118, "WASD moves. The slash aims itself.", "#f3e6c8", { font: "18px Georgia, serif", lineWidth: 3 });
      const bk = state.best && state.best.kills ? "Best  " + state.best.kills + " kills   " + clock(state.best.time || 0) : "Hold the stone until the blood runs out.";
      nameTag(ctx, VIEW_W / 2, 148, bk, "#c9b598", { font: "15px Georgia, serif", lineWidth: 3 });
    } else if (scenes.mode() === "over") {
      nameTag(ctx, VIEW_W / 2, 200, "SHE BLED OUT", "#e8c36a", { font: "46px Georgia, serif", lineWidth: 6 });
      nameTag(ctx, VIEW_W / 2, 252, clock(state.t) + "    " + state.kills + " kills    level " + state.level, "#f3e6c8", { font: "18px Georgia, serif", lineWidth: 3 });
    }
  }
  const line = notes.state();
  if (line.visible && scenes.mode() === "play") nameTag(ctx, VIEW_W / 2, 92, line.text, "#f3e6c8", { font: "18px Georgia, serif", lineWidth: 3 });
  scenes.draw(ctx, { width: VIEW_W, height: VIEW_H });
  if (draftOpen) paintStrips();
  syncHud();
  syncChrome();
}
function syncChrome() {
  const begin = document.getElementById("begin");
  const picks = document.getElementById("picks");
  const pad = document.getElementById("pad");
  if (begin) {
    begin.hidden = scenes.mode() === "play" || draftOpen;
    begin.textContent = scenes.mode() === "over" ? "AGAIN" : "BEGIN";
  }
  if (picks) picks.hidden = true;
  if (pad) pad.hidden = scenes.mode() !== "play";
}
function pointer() {
  unlock();
  if (scenes.mode() === "title" || scenes.mode() === "over") freshRun();
}

reset();
if (HEADLESS) { scenes.play("yard"); bootEncounter(); }
window.__controlsTest = {
  getX: () => hero.x,
  getY: () => hero.y,
  setKeys(codes) { qa = new Set(codes || []); },
  start() { freshRun(); },
};
const canvas = document.getElementById("c");
canvas.addEventListener("pointerdown", pointer);
document.getElementById("begin").addEventListener("pointerdown", (ev) => {
  ev.preventDefault(); ev.stopPropagation(); unlock();
  freshRun();
});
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
    if (draftOpen && offers[i]) takeOffer(i);
  });
}
loop.on("input", () => input.step());
loop.on("logic", (e) => step(e.dt));
loop.on("render", () => render());
loop.start();
loadAssets(ART).then((imgs) => { IMG = imgs; }).catch(() => {});
