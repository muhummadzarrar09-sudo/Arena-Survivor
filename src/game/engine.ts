// Arena Survivor — core game engine (canvas, physics, combat, juice, input).
export type Phase = 'menu' | 'playing' | 'paused' | 'levelup' | 'over';
export type WavePhase = 'break' | 'combat';
export type Difficulty = 'cadet' | 'standard' | 'nightmare';

export const DIFFICULTIES: Record<Difficulty, { label: string; hint: string; hp: number; damage: number; speed: number; spawn: number; score: number }> = {
  cadet: { label: 'Cadet', hint: 'A little room to learn', hp: 0.78, damage: 0.72, speed: 0.92, spawn: 1.22, score: 0.75 },
  standard: { label: 'Standard', hint: 'No free rides', hp: 1, damage: 1, speed: 1, spawn: 1, score: 1 },
  nightmare: { label: 'Nightmare', hint: 'Hordes, boss spikes, no mercy.', hp: 1.75, damage: 1.9, speed: 1.25, spawn: 0.62, score: 1.5 },
};

export interface Player {
  x: number; y: number; vx: number; vy: number; kx: number; ky: number;
  r: number; hp: number; maxHp: number; speed: number;
  fireInterval: number; fireCd: number; damage: number; bulletSpeed: number; range: number;
  shots: number; pierce: number; orbit: number; magnet: number; regen: number; lifesteal: number;
  frost: number; explosive: number; shieldMax: number; shields: number; shieldT: number;
  xpMul: number; scoreMul: number; crit: number; nova: number; novaT: number; chill: number;
  invuln: number; flash: number; facing: number;
  bladeTrail: { x: number; y: number }[];
  counts: Record<string, number>;
}

export interface UpgradeDef {
  id: string;
  name: string;
  desc: string;
  icon: string;
  max: number;
  apply: (p: Player) => void;
}

export interface BossHUD { name: string; hp: number; max: number; color: string; }

export interface HUD {
  hp: number; maxHp: number; xp: number; xpNeed: number; level: number;
  score: number; kills: number; time: number; wave: number; mult: number; combo: number;
  remaining: number; incoming: number; total: number; wavePhase: WavePhase; breakT: number;
  boss: BossHUD | null; shields: number; shieldMax: number;
}

export interface OverStats { score: number; kills: number; level: number; time: number; wave: number; difficulty: Difficulty }
export type WaveCheckpoint = Omit<OverStats, 'difficulty'> & { difficulty: Difficulty };

interface Callbacks {
  onPhase: (phase: Phase, extra?: { choices?: UpgradeDef[]; stats?: OverStats }) => void;
  onHUD: (hud: HUD) => void;
  onRunStart: (difficulty: Difficulty) => void;
  onWaveCheckpoint: (checkpoint: WaveCheckpoint) => void;
}

type Kind = 'grunt' | 'runner' | 'brute' | 'splitter' | 'dasher' | 'spitter' | 'wisp' | 'mortar' | 'railgunner' | 'warden' | 'hive' | 'titan' | 'tempest' | 'devourer';

interface Enemy {
  kind: Kind; x: number; y: number; vx: number; vy: number; kx: number; ky: number;
  r: number; hp: number; maxHp: number; speed: number; dmg: number; xp: number; score: number;
  color: string; name: string; boss: boolean;
  flash: number; cd: number; wob: number; alive: boolean;
  slowT: number; shootCd: number; summonCd: number; summonsLeft: number;
  dashCd: number; dashT: number; dashDx: number; dashDy: number; aimT: number; spiralA: number;
}
interface Bullet {
  x: number; y: number; vx: number; vy: number; dmg: number; pierce: number; life: number;
  hit: Set<Enemy>; dead: boolean;
}
interface EBullet { x: number; y: number; vx: number; vy: number; r: number; dmg: number; life: number; dead: boolean; }
interface Gem { x: number; y: number; vx: number; vy: number; v: number; size: number; t: number; dead: boolean; magnetized: boolean; }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; }
interface Ring { x: number; y: number; r: number; grow: number; life: number; max: number; color: string; width: number; }
interface FloatText { x: number; y: number; text: string; color: string; life: number; max: number; size: number; }

const TAU = Math.PI * 2;
const BASE_RANGE = 520;
const BASE_BULLET = 780;
const BLADE_R = 62;
const BLADE_SPEED = 8.6;
const MOVE_CODES = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
const SMALL_FRY: Kind[] = ['grunt', 'runner', 'dasher', 'spitter', 'splitter', 'wisp'];

const KINDS: Record<Kind, { r: number; hp: number; speed: number; dmg: number; xp: number; score: number; color: string; name: string; boss: boolean }> = {
  grunt: { r: 13, hp: 22, speed: 78, dmg: 8, xp: 1, score: 10, color: '#e64d94', name: 'Grunt', boss: false },
  runner: { r: 9, hp: 11, speed: 150, dmg: 6, xp: 1, score: 15, color: '#f5bd4f', name: 'Runner', boss: false },
  brute: { r: 24, hp: 110, speed: 46, dmg: 20, xp: 4, score: 50, color: '#8757ad', name: 'Brute', boss: false },
  splitter: { r: 15, hp: 34, speed: 66, dmg: 10, xp: 2, score: 25, color: '#59c9a7', name: 'Splitter', boss: false },
  dasher: { r: 11, hp: 26, speed: 95, dmg: 12, xp: 2, score: 25, color: '#ed8739', name: 'Dasher', boss: false },
  spitter: { r: 14, hp: 40, speed: 62, dmg: 10, xp: 3, score: 35, color: '#a9c942', name: 'Spitter', boss: false },
  wisp: { r: 10, hp: 19, speed: 128, dmg: 7, xp: 2, score: 22, color: '#84dbd2', name: 'Wisp', boss: false },
  mortar: { r: 17, hp: 58, speed: 42, dmg: 13, xp: 4, score: 48, color: '#bf6945', name: 'Mortar', boss: false },
  railgunner: { r: 16, hp: 68, speed: 48, dmg: 22, xp: 5, score: 65, color: '#e3a84b', name: 'Railgunner', boss: false },
  warden: { r: 38, hp: 950, speed: 52, dmg: 25, xp: 25, score: 500, color: '#df5870', name: 'THE WARDEN', boss: true },
  hive: { r: 44, hp: 1500, speed: 32, dmg: 30, xp: 40, score: 1000, color: '#a2c43d', name: 'HIVE MOTHER', boss: true },
  titan: { r: 54, hp: 2800, speed: 30, dmg: 35, xp: 80, score: 2000, color: '#b8a8d1', name: 'ABYSSAL TITAN', boss: true },
  tempest: { r: 48, hp: 2250, speed: 28, dmg: 26, xp: 60, score: 1800, color: '#52cbd1', name: 'THE TEMPEST', boss: true },
  devourer: { r: 52, hp: 3000, speed: 38, dmg: 34, xp: 75, score: 2200, color: '#d66a45', name: 'THE DEVOURER', boss: true },
};

export const UPGRADES: UpgradeDef[] = [
  { id: 'rapid', name: 'Rapid Fire', desc: 'Shoot 20% faster', icon: '⚡', max: 5, apply: p => { p.fireInterval *= 0.8; } },
  { id: 'heavy', name: 'Heavy Rounds', desc: '+30% bullet damage', icon: '💥', max: 5, apply: p => { p.damage *= 1.3; } },
  { id: 'multi', name: 'Multishot', desc: '+1 projectile per volley', icon: '🔱', max: 6, apply: p => { p.shots = Math.min(p.shots + 1, 7); } },
  { id: 'pierce', name: 'Piercing', desc: 'Bullets pass through +1 enemy', icon: '🗡️', max: 5, apply: p => { p.pierce += 1; } },
  { id: 'boots', name: 'Swift Boots', desc: '+15% move speed', icon: '👢', max: 3, apply: p => { p.speed *= 1.15; } },
  { id: 'vit', name: 'Vitality', desc: '+30 max HP and heal 30', icon: '❤️', max: 6, apply: p => { p.maxHp += 30; p.hp = Math.min(p.maxHp, p.hp + 30); } },
  { id: 'magnet', name: 'Magnet Core', desc: 'Gems pulled from 60% farther', icon: '🧲', max: 4, apply: p => { p.magnet *= 1.6; } },
  { id: 'orbit', name: 'Orbit Blades', desc: '+1 blade — fast & insta-kills small fry', icon: '🌀', max: 5, apply: p => { p.orbit = Math.min(p.orbit + 1, 6); } },
  { id: 'siphon', name: 'Siphon Rounds', desc: 'Heal +1 HP every time a bullet hits', icon: '💚', max: 5, apply: p => { p.lifesteal += 1; } },
  { id: 'regen', name: 'Regeneration', desc: 'Heal +1 HP every second', icon: '🌿', max: 4, apply: p => { p.regen += 1; } },
  { id: 'range', name: 'Long Scope', desc: 'Bullets fly 35% farther', icon: '🔭', max: 4, apply: p => { p.range *= 1.35; } },
  { id: 'frost', name: 'Frost Rounds', desc: 'Hits slow enemies 45% for 1s', icon: '❄️', max: 4, apply: p => { p.frost += 1; } },
  { id: 'boom', name: 'Explosive Rounds', desc: 'Bullets explode on impact', icon: '💣', max: 4, apply: p => { p.explosive += 1; } },
  { id: 'aegis', name: 'Aegis Shield', desc: '+1 shield that blocks a hit, recharges', icon: '🛡️', max: 3, apply: p => { p.shieldMax = Math.min(3, p.shieldMax + 1); p.shields = Math.min(p.shieldMax, p.shields + 1); } },
  { id: 'wisdom', name: 'Wisdom Tome', desc: '+30% XP from gems', icon: '📚', max: 4, apply: p => { p.xpMul *= 1.3; } },
  { id: 'deadeye', name: 'Deadeye', desc: '15% chance to crit for 2.2x damage', icon: '🎯', max: 4, apply: p => { p.crit = Math.min(4, p.crit + 1); } },
  { id: 'greed', name: 'Greed Charm', desc: '+25% score on everything', icon: '🪙', max: 4, apply: p => { p.scoreMul *= 1.25; } },
  { id: 'nova', name: 'Nova Pulse', desc: 'Periodic shockwave blasts enemies', icon: '💫', max: 5, apply: p => { p.nova = Math.min(5, p.nova + 1); p.novaT = Math.min(p.novaT, 1.2); } },
  { id: 'chill', name: 'Time Dilation', desc: 'ALL enemies 8% slower', icon: '⏳', max: 5, apply: p => { p.chill = Math.min(5, p.chill + 1); } },
];

// Emergency fallback when every upgrade is maxed — always available, effectively unlimited.
const REPAIR: UpgradeDef = {
  id: 'repair', name: 'Emergency Repair', desc: 'Restore 40 HP right now', icon: '🔧', max: 99,
  apply: p => { p.hp = Math.min(p.maxHp, p.hp + 40); },
};

export const xpFor = (level: number) => Math.round(5 + level * 4 + level * level * 0.6);
export const comboMult = (c: number) => Math.min(4, 1 + Math.floor(c / 8) * 0.5);

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const shardColor = (size: number) => size > 10 ? '#3fd9ca' : size > 6 ? '#5a91e8' : '#81d8ff';
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function makePlayer(x: number, y: number): Player {
  return {
    x, y, vx: 0, vy: 0, kx: 0, ky: 0, r: 14, hp: 100, maxHp: 100, speed: 240,
    fireInterval: 0.42, fireCd: 0, damage: 10, bulletSpeed: BASE_BULLET, range: BASE_RANGE,
    shots: 1, pierce: 0, orbit: 0, magnet: 110, regen: 0, lifesteal: 0,
    frost: 0, explosive: 0, shieldMax: 0, shields: 0, shieldT: 8,
    xpMul: 1, scoreMul: 1, crit: 0, nova: 0, novaT: 3, chill: 0,
    invuln: 0, flash: 0, facing: 0,
    bladeTrail: [],
    counts: {},
  };
}

// ---------- Audio (tiny synth, no assets) ----------
let actx: AudioContext | null = null;
let sfxMuted = false;
export function setMuted(m: boolean) { sfxMuted = m; }
export function ensureAudio() {
  try {
    if (!actx) actx = new (window.AudioContext || (window as any).webkitAudioContext)();
    if (actx.state === 'suspended') void actx.resume();
  } catch { /* no audio */ }
}
function tone(f0: number, f1: number, dur: number, type: OscillatorType, vol: number, delay = 0) {
  if (!actx || sfxMuted) return;
  const t = actx.currentTime + delay;
  const o = actx.createOscillator();
  const g = actx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(actx.destination);
  o.start(t);
  o.stop(t + dur + 0.03);
}

// ---------- Engine ----------
export class Engine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private cb: Callbacks;
  private dpr = 1;
  private W = 0;
  private H = 0;

  phase: Phase = 'menu';
  private difficulty: Difficulty = 'standard';
  private player: Player = makePlayer(0, 0);
  private enemies: Enemy[] = [];
  private bullets: Bullet[] = [];
  private ebullets: EBullet[] = [];
  private gems: Gem[] = [];
  private parts: Particle[] = [];
  private rings: Ring[] = [];
  private texts: FloatText[] = [];
  private choices: UpgradeDef[] = [];

  private time = 0;
  private bgT = 0;
  private score = 0;
  private kills = 0;
  private combo = 0;
  private comboT = 0;
  private wave = 0;
  private wavePhase: WavePhase = 'break';
  private breakT = 0;
  private spawnQueue: Kind[] = [];
  private spawnT = 0;
  private waveTotal = 0;
  private waveBanner = 0;
  private waveBossName = '';
  private waveBossColor = '#d15c46';
  private clearBanner = 0;
  private clearBonus = 0;
  private shake = 0;
  private hitstop = 0;
  private bladeAng = 0;
  private dead = false;
  private deathT = 0;
  private pending = 0;
  private xp = 0;
  private xpNeed = xpFor(1);
  private level = 1;
  private hudT = 0;
  private hitSndCd = 0;
  private shootSndCd = 0;
  private bladeTrailT = 0;
  private camX = 0;
  private camY = 0;
  private last = 0;
  private raf = 0;

  private keys = new Set<string>();
  private joy: { id: number; ox: number; oy: number; x: number; y: number } | null = null;

  private glowCache = new Map<string, HTMLCanvasElement>();
  private bgGrad: CanvasGradient | null = null;
  private vign: CanvasGradient | null = null;
  private gridPat: CanvasPattern | null = null;
  private stars = Array.from({ length: 96 }, () => ({ x: Math.random(), y: Math.random(), size: rnd(0.45, 1.5), phase: rnd(0, TAU), depth: rnd(0.15, 0.6) }));
  private scrap = Array.from({ length: 38 }, () => ({ x: Math.random(), y: Math.random(), size: rnd(2, 9), rot: rnd(0, TAU), depth: rnd(0.7, 1.1), sides: 5 + ((Math.random() * 3) | 0), rust: Math.random() }));
  private cargo = Array.from({ length: 12 }, () => ({ x: Math.random(), y: Math.random(), w: rnd(18, 42), h: rnd(14, 30), depth: rnd(0.82, 1.08), rust: Math.random() }));

  constructor(canvas: HTMLCanvasElement, cb: Callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.cb = cb;
    const tile = document.createElement('canvas');
    tile.width = 192;
    tile.height = 160;
    const tg = tile.getContext('2d')!;
    // Large worn deck plates with seams and rivets.
    tg.strokeStyle = 'rgba(194,178,147,0.12)';
    tg.lineWidth = 1;
    tg.strokeRect(1.5, 1.5, 189, 157);
    tg.strokeStyle = 'rgba(8,11,12,0.28)';
    tg.lineWidth = 3;
    tg.strokeRect(5, 5, 182, 150);
    tg.strokeStyle = 'rgba(193,176,142,0.08)';
    tg.lineWidth = 1;
    tg.beginPath();
    tg.moveTo(96, 6); tg.lineTo(96, 72);
    tg.moveTo(96, 88); tg.lineTo(96, 154);
    tg.stroke();
    // Repeating mine-rail with dark sleepers across the plate seams.
    tg.fillStyle = 'rgba(4,7,8,0.5)';
    tg.fillRect(0, 75, 192, 10);
    tg.fillStyle = 'rgba(137,145,139,0.16)';
    tg.fillRect(0, 76, 192, 1.5);
    tg.fillRect(0, 83, 192, 1);
    for (let x = 8; x < 192; x += 32) {
      tg.fillStyle = 'rgba(5,8,9,0.58)';
      tg.fillRect(x, 73, 5, 14);
      tg.fillStyle = 'rgba(185,145,85,0.1)';
      tg.fillRect(x + 1, 74, 1, 12);
    }
    // Rivets and a few faded hazard-paint marks.
    for (const [x, y] of [[10, 10], [182, 10], [10, 150], [182, 150], [88, 10], [104, 150]]) {
      tg.fillStyle = 'rgba(5,7,8,0.55)';
      tg.beginPath(); tg.arc(x, y, 2.3, 0, TAU); tg.fill();
      tg.fillStyle = 'rgba(207,191,158,0.24)';
      tg.beginPath(); tg.arc(x - 0.5, y - 0.5, 1.05, 0, TAU); tg.fill();
    }
    tg.strokeStyle = 'rgba(217,156,76,0.16)';
    tg.lineWidth = 2;
    tg.beginPath();
    tg.moveTo(140, 18); tg.lineTo(153, 18);
    tg.moveTo(157, 18); tg.lineTo(170, 18);
    tg.stroke();
    tg.strokeStyle = 'rgba(214,201,170,0.07)';
    tg.lineWidth = 1;
    tg.beginPath();
    tg.moveTo(28, 42); tg.lineTo(62, 38);
    tg.moveTo(122, 128); tg.lineTo(154, 132);
    tg.stroke();
    this.gridPat = this.ctx.createPattern(tile, 'repeat');
    this.resize();
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('resize', this.resize);
    document.addEventListener('visibilitychange', this.onVis);
    canvas.addEventListener('pointerdown', this.onPD);
    canvas.addEventListener('pointermove', this.onPM);
    canvas.addEventListener('pointerup', this.onPU);
    canvas.addEventListener('pointercancel', this.onPU);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
    this.cb.onPhase('menu');
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('resize', this.resize);
    document.removeEventListener('visibilitychange', this.onVis);
    this.canvas.removeEventListener('pointerdown', this.onPD);
    this.canvas.removeEventListener('pointermove', this.onPM);
    this.canvas.removeEventListener('pointerup', this.onPU);
    this.canvas.removeEventListener('pointercancel', this.onPU);
  }

  // ----- public controls -----
  setDifficulty(difficulty: Difficulty) {
    if (this.phase !== 'menu') return;
    this.difficulty = difficulty;
  }

  start(difficulty: Difficulty = this.difficulty) {
    ensureAudio();
    this.difficulty = difficulty;
    this.resetState();
    this.cb.onRunStart(this.difficulty);
    this.phase = 'playing';
    this.cb.onPhase('playing');
    this.emitHUD();
    this.sfx('wave');
  }

  pause() {
    if (this.phase !== 'playing' || this.dead) return;
    this.phase = 'paused';
    this.joy = null;
    this.cb.onPhase('paused');
  }

  resume() {
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    this.last = performance.now();
    this.cb.onPhase('playing');
  }

  toMenu() {
    this.resetState();
    this.phase = 'menu';
    this.cb.onPhase('menu');
    this.emitHUD();
  }

  getUpgradeLevel(id: string): number {
    return this.player?.counts?.[id] ?? 0;
  }

  private availableUpgrades(): UpgradeDef[] {
    const counts = this.player.counts;
    return UPGRADES.filter(u => (counts[u.id] ?? 0) < u.max);
  }

  private pickChoices(): UpgradeDef[] {
    const pool = this.availableUpgrades();
    if (pool.length === 0) return [REPAIR];
    return shuffle(pool).slice(0, Math.min(3, pool.length));
  }

  choose(i: number) {
    if (this.phase !== 'levelup') return;
    const u = this.choices[i];
    if (!u) return;
    const p = this.player;
    const cur = p.counts[u.id] ?? 0;
    if (cur >= u.max) return; // hard cap — no overstacking
    u.apply(p);
    p.counts[u.id] = cur + 1;
    this.pending--;
    this.sfx('choose');
    this.text(p.x, p.y - 34, `${u.icon} ${u.name}`, '#e3a84b', 18);
    this.burst(p.x, p.y, 18, '#e3a84b', 260, 3.5, 0.5);
    this.rings.push({ x: p.x, y: p.y, r: 10, grow: 300, life: 0.4, max: 0.4, color: '#e3a84b', width: 4 });
    if (this.pending > 0) {
      this.choices = this.pickChoices();
      this.cb.onPhase('levelup', { choices: this.choices });
    } else {
      this.phase = 'playing';
      this.last = performance.now();
      this.cb.onPhase('playing');
    }
    this.emitHUD();
  }

  // ----- state -----
  private resetState() {
    this.player = makePlayer(this.W / 2, this.H / 2);
    this.player.scoreMul = DIFFICULTIES[this.difficulty].score;
    this.enemies = [];
    this.bullets = [];
    this.ebullets = [];
    this.gems = [];
    this.parts = [];
    this.rings = [];
    this.texts = [];
    this.choices = [];
    this.time = 0;
    this.score = 0;
    this.kills = 0;
    this.combo = 0;
    this.comboT = 0;
    this.wave = 0;
    this.wavePhase = 'break';
    this.breakT = 1.1;
    this.spawnQueue = [];
    this.spawnT = 0;
    this.waveTotal = 0;
    this.waveBanner = 0;
    this.waveBossName = '';
    this.waveBossColor = '#d15c46';
    this.clearBanner = 0;
    this.clearBonus = 0;
    this.shake = 0;
    this.hitstop = 0;
    this.bladeTrailT = 0;
    this.dead = false;
    this.deathT = 0;
    this.pending = 0;
    this.xp = 0;
    this.level = 1;
    this.xpNeed = xpFor(1);
    this.joy = null;
    this.keys.clear();
    this.camX = this.player.x - this.W / 2;
    this.camY = this.player.y - this.H / 2;
  }

  private bossInfo(): BossHUD | null {
    for (const e of this.enemies) {
      if (e.alive && e.boss) return { name: e.name, hp: Math.max(0, e.hp), max: e.maxHp, color: e.color };
    }
    return null;
  }

  private emitHUD() {
    const p = this.player;
    this.cb.onHUD({
      hp: Math.ceil(Math.max(0, p.hp)), maxHp: p.maxHp, xp: this.xp, xpNeed: this.xpNeed,
      level: this.level, score: Math.floor(this.score), kills: this.kills, time: this.time,
      wave: Math.max(1, this.wave), mult: comboMult(this.combo), combo: this.combo,
      remaining: this.enemies.reduce((count, enemy) => count + Number(enemy.alive), 0),
      incoming: this.spawnQueue.length, total: this.waveTotal,
      wavePhase: this.wavePhase, breakT: Math.max(0, this.breakT),
      boss: this.bossInfo(), shields: p.shields, shieldMax: p.shieldMax,
    });
  }

  private sfx(name: 'shoot' | 'hit' | 'kill' | 'pickup' | 'hurt' | 'level' | 'wave' | 'over' | 'choose' | 'boom' | 'nova' | 'shield' | 'boss') {
    switch (name) {
      case 'shoot': tone(900, 420, 0.06, 'square', 0.02); break;
      case 'hit': tone(340, 120, 0.05, 'triangle', 0.045); break;
      case 'kill': tone(480, 960, 0.12, 'sine', 0.07); break;
      case 'pickup': tone(1100 + Math.min(this.combo, 20) * 30, 1700, 0.05, 'sine', 0.045); break;
      case 'hurt': tone(230, 60, 0.28, 'sawtooth', 0.12); break;
      case 'level':
        tone(523, 523, 0.1, 'triangle', 0.1, 0);
        tone(659, 659, 0.1, 'triangle', 0.1, 0.1);
        tone(784, 784, 0.1, 'triangle', 0.1, 0.2);
        tone(1046, 1046, 0.25, 'triangle', 0.1, 0.3);
        break;
      case 'wave': tone(180, 620, 0.45, 'sawtooth', 0.06); break;
      case 'over': tone(420, 40, 1.0, 'sawtooth', 0.12); break;
      case 'choose': tone(700, 1400, 0.09, 'triangle', 0.08); break;
      case 'boom': tone(160, 38, 0.3, 'sawtooth', 0.1); break;
      case 'nova': tone(220, 880, 0.35, 'sine', 0.1); break;
      case 'shield': tone(1200, 2400, 0.15, 'triangle', 0.08); break;
      case 'boss': tone(90, 320, 0.8, 'sawtooth', 0.12); tone(65, 180, 0.9, 'square', 0.06, 0.1); break;
    }
  }

  private addShake(v: number) { this.shake = Math.min(26, this.shake + v); }

  private burst(x: number, y: number, n: number, color: string, speed: number, size = 3, life = 0.5) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const s = speed * rnd(0.3, 1);
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: life * rnd(0.6, 1), max: life, color, size: size * rnd(0.6, 1.2) });
    }
    if (this.parts.length > 700) this.parts.splice(0, this.parts.length - 700);
  }

  private text(x: number, y: number, t: string, color: string, size = 15) {
    if (this.texts.length > 60) return;
    this.texts.push({ x: x + rnd(-6, 6), y, text: t, color, life: 0.8, max: 0.8, size });
  }

  private glow(color: string): HTMLCanvasElement {
    let c = this.glowCache.get(color);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, color);
    gr.addColorStop(0.4, color);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    this.glowCache.set(color, c);
    return c;
  }

  // ----- main loop -----
  private frame = (now: number) => {
    const dt = Math.min(0.034, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.bgT += dt;
    if (this.phase === 'playing') this.update(dt);
    else if (this.phase === 'menu' || this.phase === 'over') this.ambient(dt);
    this.render();
    this.raf = requestAnimationFrame(this.frame);
  };

  private ambient(dt: number) {
    // drift camera gently on menu/over so the infinite backdrop feels alive
    this.camX += Math.sin(this.bgT * 0.3) * dt * 18;
    this.camY += Math.cos(this.bgT * 0.23) * dt * 14;
    if (Math.random() < dt * 5) {
      const colors = ['#e3a84b', '#b9654b', '#e5ad52', '#778188'];
      this.burst(this.camX + rnd(0, this.W), this.camY + rnd(0, this.H), 3, colors[(Math.random() * 4) | 0], 30, 2, 1.6);
    }
    this.updateFx(dt);
  }

  private update(dt: number) {
    this.hudT += dt;
    if (this.dead) {
      this.deathT -= dt;
      this.updateFx(dt * 0.4);
      this.shake *= Math.exp(-dt * 6);
      if (this.deathT <= 0) this.endGame();
      return;
    }
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      this.shake *= Math.exp(-dt * 9);
      return;
    }
    this.time += dt;
    const p = this.player;

    // --- input ---
    let ix = 0, iy = 0;
    const k = this.keys;
    if (k.has('KeyA') || k.has('ArrowLeft')) ix -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) ix += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) iy -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) iy += 1;
    if (ix && iy) { ix *= 0.7071; iy *= 0.7071; }
    if (this.joy) {
      const dx = this.joy.x - this.joy.ox, dy = this.joy.y - this.joy.oy;
      const len = Math.hypot(dx, dy);
      if (len > 8) {
        const m = Math.min(1, (len - 8) / 48);
        ix = (dx / len) * m;
        iy = (dy / len) * m;
      }
    }
    const tk = Math.min(1, dt * 18);
    p.vx += (ix * p.speed - p.vx) * tk;
    p.vy += (iy * p.speed - p.vy) * tk;
    p.x += (p.vx + p.kx) * dt;
    p.y += (p.vy + p.ky) * dt;
    p.kx *= Math.exp(-dt * 10);
    p.ky *= Math.exp(-dt * 10);
    // infinite arena — camera follows the player
    this.camX = p.x - this.W / 2;
    this.camY = p.y - this.H / 2;
    p.invuln -= dt;
    p.flash -= dt;
    p.fireCd -= dt;
    this.hitSndCd -= dt;
    this.shootSndCd -= dt;
    if (p.regen > 0) p.hp = Math.min(p.maxHp, p.hp + p.regen * dt);
    this.bladeAng += dt * BLADE_SPEED;

    // shield recharge
    if (p.shieldMax > 0 && p.shields < p.shieldMax) {
      p.shieldT -= dt;
      if (p.shieldT <= 0) {
        p.shields++;
        p.shieldT = 8;
        this.sfx('shield');
        this.rings.push({ x: p.x, y: p.y, r: 12, grow: 260, life: 0.4, max: 0.4, color: '#afbd80', width: 3 });
      }
    }

    // nova pulse
    if (p.nova > 0) {
      p.novaT -= dt;
      if (p.novaT <= 0) {
        p.novaT = Math.max(2.2, 6 - p.nova * 0.7);
        this.fireNova();
      }
    }

    // --- TRUE WAVE SYSTEM: clear the wave to advance ---
    if (this.wavePhase === 'break') {
      this.breakT -= dt;
      if (this.breakT <= 0) this.startWave(this.wave + 1);
    } else {
      // Large viewports get the full threat wave in one hit. Small touch screens
      // use a capped trickle so the action stays playable and performant.
      if (this.spawnQueue.length > 0) {
        const activeCap = this.W < 600
          ? Math.min(52, 32 + Math.floor(this.wave / 4))
          : Math.min(90, 55 + Math.floor(this.wave / 5) * 2);
        if (this.W >= 900) {
          while (this.spawnQueue.length > 0) this.spawnEnemy(this.spawnQueue.pop()!);
        } else {
          this.spawnT -= dt;
          const interval = (this.waveBossName ? Math.max(0.14, 0.5 - this.wave * 0.005) : Math.max(0.07, 0.42 - this.wave * 0.012)) * DIFFICULTIES[this.difficulty].spawn;
          if (this.spawnT <= 0 && this.enemies.length < activeCap) {
            this.spawnT = interval;
            const batch = this.wave < 8 ? 1 : Math.min(5, 2 + Math.floor((this.wave - 8) / 10));
            for (let i = 0; i < batch && this.spawnQueue.length > 0 && this.enemies.length < activeCap; i++) {
              this.spawnEnemy(this.spawnQueue.pop()!);
            }
          }
        }
      } else if (this.enemies.length === 0) {
        this.clearWave();
      }
    }

    this.updateEnemies(dt);
    this.separateEnemies();
    this.updateShooting();
    this.updateBullets(dt);
    this.updateEBullets(dt);
    this.updateGems(dt);
    this.updateFx(dt);

    this.enemies = this.enemies.filter(e => e.alive);

    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    // NOTE: no passive score trickle — score comes only from kills, gems, wave clears and boss bonuses.
    this.waveBanner -= dt;
    this.clearBanner -= dt;
    this.shake *= Math.exp(-dt * 9);
    if (this.shake < 0.05) this.shake = 0;

    if (this.hudT > 0.1) { this.hudT = 0; this.emitHUD(); }
  }

  // ---------- waves ----------
  private hpMul(w: number) {
    // Every wave compounds survivability; this has no late-game plateau.
    return (1 + (w - 1) * 0.24 + w * w * 0.0045) * DIFFICULTIES[this.difficulty].hp;
  }

  private buildWave(n: number): { queue: Kind[]; bossName: string } {
    const q: Kind[] = [];
    const push = (kind: Kind, c: number) => { for (let i = 0; i < c; i++) q.push(kind); };
    const addReinforcements = () => {
      // Add 20–30 fresh reinforcements, then +28 more per wave forever.
      // Late waves steadily replace fodder with ranged and elite threats.
      const count = 20 + Math.floor(Math.random() * 11) + Math.max(0, n - 1) * 28;
      const lateMix = Math.min(0.12, Math.max(0, n - 10) * 0.0025);
      for (let i = 0; i < count; i++) {
        const roll = Math.random();
        const kind: Kind = n >= 10 && roll < 0.1 + lateMix ? 'railgunner'
          : n >= 8 && roll < 0.2 + lateMix ? 'mortar'
            : n >= 6 && roll < 0.3 + lateMix ? 'spitter'
              : n >= 4 && roll < 0.42 + lateMix ? 'dasher'
                : n >= 3 && roll < 0.52 + lateMix ? 'splitter'
                  : n >= 4 && roll < 0.66 + lateMix ? 'brute'
                    : n >= 2 && roll < 0.82 + lateMix ? 'runner'
                      : n >= 3 && roll < Math.min(0.99, 0.92 + lateMix) ? 'wisp' : 'grunt';
        q.push(kind);
      }
    };
    if (n % 5 === 0) {
      const bossRound = (Math.floor(n / 5) - 1) % 5;
      const boss: Kind = bossRound === 0 ? 'warden'
        : bossRound === 1 ? 'hive'
          : bossRound === 2 ? 'titan'
            : bossRound === 3 ? 'tempest' : 'devourer';
      push(boss, 1);
      if (boss === 'warden') {
        push('grunt', 6); push('runner', 5); push('dasher', 3);
      } else if (boss === 'hive') {
        push('runner', 7); push('spitter', 4); push('splitter', 3);
      } else if (boss === 'titan') {
        push('brute', Math.min(6, 2 + Math.floor(n / 6))); push('spitter', 4); push('grunt', 6);
      } else if (boss === 'tempest') {
        push('mortar', 5); push('wisp', 7); push('spitter', 4);
      } else {
        push('brute', 4); push('dasher', 5); push('wisp', 6); push('grunt', 5);
      }
      addReinforcements();
      return { queue: q, bossName: KINDS[boss].name };
    }
    push('grunt', Math.min(26, 5 + n * 2));
    if (n >= 2) push('runner', Math.min(18, 2 + n));
    if (n >= 3) push('splitter', Math.min(10, 1 + Math.floor(n / 2)));
    if (n >= 4) {
      push('dasher', Math.min(10, Math.floor(n / 2)));
      push('brute', Math.min(6, Math.floor((n - 1) / 2)));
    }
    if (n >= 6) push('spitter', Math.min(6, Math.floor((n - 2) / 2)));
    if (n >= 3) push('wisp', Math.min(8, 1 + Math.floor(n / 2)));
    if (n >= 8) push('mortar', Math.min(7, 1 + Math.floor((n - 6) / 2)));
    if (n >= 10) push('railgunner', Math.min(10, 1 + Math.floor((n - 8) / 2)));

    addReinforcements();
    return { queue: q, bossName: '' };
  }

  private startWave(n: number) {
    this.wave = n;
    const { queue, bossName } = this.buildWave(n);
    // bosses enter first so the intro hits hard (queue is popped from the end)
    queue.sort((a, b) => (KINDS[a].boss ? 1 : 0) - (KINDS[b].boss ? 1 : 0));
    this.spawnQueue = queue;
    this.waveTotal = queue.length;
    this.wavePhase = 'combat';
    this.waveBossName = bossName;
    this.waveBossColor = Object.values(KINDS).find(kind => kind.name === bossName)?.color ?? '#d15c46';
    this.spawnT = 0.3;
    this.waveBanner = bossName ? 3 : 2.2;
    const p = this.player;
    if (bossName) {
      this.sfx('boss');
      this.addShake(16);
      this.rings.push({ x: p.x, y: p.y, r: 20, grow: 560, life: 0.7, max: 0.7, color: this.waveBossColor, width: 6 });
      this.text(p.x, p.y - 40, `⚠ ${bossName} ⚠`, this.waveBossColor, 22);
    } else {
      this.addShake(8);
      this.sfx('wave');
    }
    this.emitHUD();
  }

  private clearWave() {
    const p = this.player;
    // Clear the field's remaining drops into the pilot when the wave ends.
    const leftover = this.gems.filter(g => !g.dead);
    if (leftover.length > 0) {
      const absorbedXp = leftover.reduce((total, gem) => total + gem.v * p.xpMul, 0);
      this.xp += absorbedXp;
      this.score += leftover.length * 2 * p.scoreMul;
      this.gems = [];
      this.burst(p.x, p.y, Math.min(36, 10 + leftover.length), '#e3a84b', 260, 3.2, 0.55);
      this.rings.push({ x: p.x, y: p.y, r: 14, grow: 250, life: 0.45, max: 0.45, color: '#e3a84b', width: 4 });
      this.text(p.x, p.y - 32, `+${Math.round(absorbedXp)} XP · ABSORBED`, '#f2cd7a', 16);
      this.sfx('pickup');
    }
    this.wavePhase = 'break';
    this.breakT = 0.8;
    this.clearBonus = Math.round((100 + this.wave * 50) * p.scoreMul);
    this.score += this.clearBonus;
    p.hp = Math.min(p.maxHp, p.hp + 2);
    this.clearBanner = 2.4;
    this.waveBossName = '';
    this.waveBossColor = '#d15c46';
    this.burst(p.x, p.y, 26, '#e5b65e', 340, 4, 0.7);
    this.rings.push({ x: p.x, y: p.y, r: 16, grow: 420, life: 0.55, max: 0.55, color: '#e5b65e', width: 5 });
    this.sfx('level');
    this.cb.onWaveCheckpoint({
      score: Math.floor(this.score), kills: this.kills, level: this.level,
      time: this.time, wave: this.wave, difficulty: this.difficulty,
    });
    this.emitHUD();
  }

  private spawnEnemy(kind: Kind) {
    // spawn just outside the camera view in world space
    const m = 50;
    const side = (Math.random() * 4) | 0;
    let x: number, y: number;
    if (side === 0) { x = this.camX + rnd(-m, this.W + m); y = this.camY - m; }
    else if (side === 1) { x = this.camX + this.W + m; y = this.camY + rnd(-m, this.H + m); }
    else if (side === 2) { x = this.camX + rnd(-m, this.W + m); y = this.camY + this.H + m; }
    else { x = this.camX - m; y = this.camY + rnd(-m, this.H + m); }
    this.spawnAt(kind, x, y);
  }

  private spawnAt(kind: Kind, x: number, y: number) {
    const def = KINDS[kind];
    const mul = this.hpMul(Math.max(1, this.wave));
    const bossCycles = Math.floor(Math.max(0, this.wave - 1) / 5);
    const hp = def.hp * mul * (def.boss ? 1 + bossCycles * 0.075 : 1);
    const summons = kind === 'warden' ? 8 : kind === 'hive' || kind === 'tempest' ? 10 : kind === 'titan' || kind === 'devourer' ? 8 : 0;
    this.enemies.push({
      kind, x, y, vx: 0, vy: 0, kx: 0, ky: 0, r: def.r, hp, maxHp: hp,
      speed: def.speed * (1 + Math.min(1, this.wave * 0.017)) * DIFFICULTIES[this.difficulty].speed,
      dmg: Math.round(def.dmg * (1 + this.wave * 0.055 + this.wave * this.wave * 0.00035) * DIFFICULTIES[this.difficulty].damage * (def.boss ? 1 + bossCycles * 0.025 : 1)),
      xp: def.xp, score: def.score, color: def.color, name: def.name, boss: def.boss,
      flash: 0, cd: 0, wob: Math.random() * TAU, alive: true,
      slowT: 0, shootCd: rnd(1, 2.4), summonCd: 3, summonsLeft: summons,
      dashCd: rnd(0.5, 1.5), dashT: 0, dashDx: 0, dashDy: 0, aimT: 0, spiralA: Math.random() * TAU,
    });
    // spawn pop so arrivals read clearly
    this.burst(x, y, 4, def.color, 130, 2.5, 0.35);
  }

  private separateEnemies() {
    const list = this.enemies;
    // Dense late-game hordes are intentionally allowed to overlap; avoiding an
    // all-pairs pass keeps the escalating desktop wave sizes responsive.
    if (list.length > 260) return;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a.alive || a.boss) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (!b.alive || b.boss) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const rr = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.01 && d2 < rr * rr) {
          const d = Math.sqrt(d2);
          const push = ((rr - d) / d) * 22;
          const px = dx * push * 0.016, py = dy * push * 0.016;
          a.x -= px; a.y -= py;
          b.x += px; b.y += py;
        }
      }
    }
  }

  private updateEnemies(dt: number) {
    const p = this.player;
    const chillMul = Math.max(0.55, 1 - p.chill * 0.08);
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.flash -= dt;
      e.cd -= dt;
      e.shootCd -= dt;
      e.summonCd -= dt;
      e.dashCd -= dt;
      e.slowT -= dt;
      e.wob += dt * 6;
      const dx = p.x - e.x, dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      const ux = dx / d, uy = dy / d;
      const slowMul = e.slowT > 0 ? 0.55 : 1;
      const spMul = chillMul * slowMul * (e.hp < e.maxHp * 0.3 && (e.kind === 'titan' || e.kind === 'devourer') ? 1.4 : 1);
      let sx = ux, sy = uy;

      if (e.kind === 'grunt') {
        sx += -uy * Math.sin(e.wob) * 0.35;
        sy += ux * Math.sin(e.wob) * 0.35;
      } else if (e.kind === 'dasher' || e.kind === 'warden' || e.kind === 'devourer') {
        // telegraph then lunging dash
        if (e.dashT > 0) {
          e.dashT -= dt;
          sx = e.dashDx; sy = e.dashDy;
          const dashSp = e.kind === 'warden' ? 430 : e.kind === 'devourer' ? 470 : 540;
          e.vx = sx * dashSp * spMul;
          e.vy = sy * dashSp * spMul;
          e.x += (e.vx + e.kx) * dt;
          e.y += (e.vy + e.ky) * dt;
          e.kx *= Math.exp(-dt * 9);
          e.ky *= Math.exp(-dt * 9);
          if (Math.random() < 0.6) this.burst(e.x, e.y, 1, e.color, 60, 2.5, 0.3);
          if (d < p.r + e.r && p.invuln <= 0 && !this.dead) this.hurt(e.dmg, ux, uy);
          continue;
        }
        const range = e.kind === 'warden' ? 340 : e.kind === 'devourer' ? 390 : 300;
        if (d < range && e.dashCd <= 0) {
          // wind-up flash + warning, then the lunge runs in the dashT branch above
          e.dashDx = ux; e.dashDy = uy;
          e.dashCd = e.kind === 'warden' ? 4.2 : e.kind === 'devourer' ? 3.4 : 2.3;
          e.flash = 0.45;
          this.text(e.x, e.y - e.r - 10, '!', '#ffffff', 20);
          e.dashT = e.kind === 'warden' ? 0.5 : e.kind === 'devourer' ? 0.46 : 0.35;
        }
        if (e.kind === 'warden' && e.summonCd <= 0 && e.summonsLeft > 0 && this.enemies.length < 50) {
          e.summonCd = 4.2;
          e.summonsLeft -= 2;
          this.spawnAt('grunt', e.x + rnd(-40, 40), e.y + rnd(-40, 40));
          this.spawnAt('grunt', e.x + rnd(-40, 40), e.y + rnd(-40, 40));
          this.burst(e.x, e.y, 12, '#c6543f', 220, 3.5, 0.5);
        }
        if (e.kind === 'devourer') {
          if (e.shootCd <= 0 && d < 620) {
            e.shootCd = e.hp < e.maxHp * 0.3 ? 1.05 : 1.7;
            const aim = Math.atan2(uy, ux);
            for (const spread of [-0.2, 0, 0.2]) {
              this.fireGlob(e.x, e.y, Math.cos(aim + spread), Math.sin(aim + spread), 15 + this.wave * 0.3, '#ff784e', 205);
            }
          }
          if (e.summonCd <= 0 && e.summonsLeft > 0 && this.enemies.length < 50) {
            e.summonCd = 4.5;
            e.summonsLeft -= 2;
            this.spawnAt(Math.random() < 0.5 ? 'brute' : 'wisp', e.x + rnd(-50, 50), e.y + rnd(-50, 50));
            this.spawnAt('wisp', e.x + rnd(-50, 50), e.y + rnd(-50, 50));
            this.burst(e.x, e.y, 18, '#ff784e', 260, 4, 0.55);
          }
        }
      } else if (e.kind === 'wisp') {
        const radial = d > 190 ? 0.85 : d < 115 ? -0.7 : 0;
        const orbit = Math.sin(e.wob * 0.55) >= 0 ? 1 : -1;
        sx = ux * radial - uy * orbit * 0.9;
        sy = uy * radial + ux * orbit * 0.9;
      } else if (e.kind === 'railgunner') {
        // Hold a long lane, flash the aim line, then fire a very fast shot.
        if (d > 500) { sx = ux; sy = uy; }
        else if (d < 340) { sx = -ux; sy = -uy; }
        else { sx = -uy * 0.42; sy = ux * 0.42; }
        if (e.aimT > 0) {
          e.aimT -= dt;
          if (e.aimT <= 0) {
            const railDamage = (16 + this.wave * 0.5) * DIFFICULTIES[this.difficulty].damage;
            this.fireGlob(e.x, e.y, e.dashDx, e.dashDy, railDamage, '#ffd47a', 440);
            this.text(e.x, e.y - e.r - 10, 'RAIL SHOT', '#ffd47a', 12);
          }
        } else if (e.shootCd <= 0 && d < 820) {
          e.dashDx = ux;
          e.dashDy = uy;
          e.aimT = 0.72;
          e.shootCd = Math.max(1.5, 3.4 - this.wave * 0.025) * DIFFICULTIES[this.difficulty].spawn;
          this.text(e.x, e.y - e.r - 10, 'LOCKING', '#ffe7a4', 12);
        }
      } else if (e.kind === 'mortar') {
        if (d > 390) { sx = ux * 0.8; sy = uy * 0.8; }
        else if (d < 250) { sx = -ux; sy = -uy; }
        else { sx = -uy * 0.32; sy = ux * 0.32; }
        if (e.shootCd <= 0 && d < 680) {
          e.shootCd = Math.max(0.9, 3 - this.wave * 0.035) * DIFFICULTIES[this.difficulty].spawn;
          this.fireGlob(e.x, e.y, ux, uy, 15 + this.wave * 0.45, '#ff8b58', 190);
          this.text(e.x, e.y - e.r - 8, 'INCOMING', '#ffc29c', 12);
        }
      } else if (e.kind === 'spitter') {
        // keep mid-range and strafe
        if (d > 330) { sx = ux; sy = uy; }
        else if (d < 210) { sx = -ux; sy = -uy; }
        else { sx = -uy * Math.sin(e.wob * 0.7); sy = ux * Math.sin(e.wob * 0.7); }
        if (e.shootCd <= 0 && d < 560) {
          e.shootCd = Math.max(0.65, 2.5 - this.wave * 0.035) * DIFFICULTIES[this.difficulty].spawn;
          this.fireGlob(e.x, e.y, ux, uy, 10 + this.wave * 0.35, '#a7b556', 260);
        }
      } else if (e.kind === 'hive') {
        if (e.shootCd <= 0) {
          e.shootCd = 3.1;
          this.fireRadial(e.x, e.y, 10, 200, 12);
          this.text(e.x, e.y - e.r - 12, 'SPIT!', '#b8a365', 15);
        }
        if (e.summonCd <= 0 && e.summonsLeft > 0 && this.enemies.length < 50) {
          e.summonCd = 3.6;
          e.summonsLeft -= 2;
          this.spawnAt('runner', e.x + rnd(-30, 30), e.y + rnd(-30, 30));
          this.spawnAt('runner', e.x + rnd(-30, 30), e.y + rnd(-30, 30));
          this.burst(e.x, e.y, 14, '#a6a951', 220, 3.5, 0.5);
        }
      } else if (e.kind === 'tempest') {
        if (e.shootCd <= 0 && this.ebullets.length < 100) {
          e.shootCd = e.hp < e.maxHp * 0.3 ? 1.7 : 2.5;
          this.fireRadial(e.x, e.y, e.hp < e.maxHp * 0.3 ? 16 : 12, 190, 13 + this.wave * 0.28, e.color);
          this.text(e.x, e.y - e.r - 12, 'STORM SURGE', '#b9f9ff', 14);
        }
        if (e.summonCd <= 0 && e.summonsLeft > 0 && this.enemies.length < 50) {
          e.summonCd = 4.4;
          e.summonsLeft -= 2;
          this.spawnAt(Math.random() < 0.65 ? 'wisp' : 'mortar', e.x + rnd(-45, 45), e.y + rnd(-45, 45));
          this.spawnAt('wisp', e.x + rnd(-45, 45), e.y + rnd(-45, 45));
          this.burst(e.x, e.y, 18, e.color, 260, 4, 0.55);
        }
      } else if (e.kind === 'titan') {
        // spiral barrage
        e.spiralA += dt * (e.hp < e.maxHp * 0.3 ? 4.4 : 2.6);
        if (e.shootCd <= 0 && this.ebullets.length < 120) {
          e.shootCd = e.hp < e.maxHp * 0.3 ? 0.22 : 0.38;
          for (let k = 0; k < 2; k++) {
            const a = e.spiralA + k * Math.PI;
            this.ebullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * 190, vy: Math.sin(a) * 190, r: 7, dmg: 12, life: 5, dead: false });
          }
        }
        if (e.summonCd <= 0 && e.summonsLeft > 0 && this.enemies.length < 50) {
          e.summonCd = 5;
          e.summonsLeft -= 2;
          this.spawnAt(Math.random() < 0.5 ? 'brute' : 'splitter', e.x + rnd(-50, 50), e.y + rnd(-50, 50));
          this.burst(e.x, e.y, 16, '#f5f0ff', 260, 4, 0.5);
        }
      }

      const kk = Math.min(1, dt * (e.boss ? 3 : 6));
      e.vx += (sx * e.speed * spMul - e.vx) * kk;
      e.vy += (sy * e.speed * spMul - e.vy) * kk;
      e.x += (e.vx + e.kx) * dt;
      e.y += (e.vy + e.ky) * dt;
      e.kx *= Math.exp(-dt * 9);
      e.ky *= Math.exp(-dt * 9);

      if (d < p.r + e.r && p.invuln <= 0 && !this.dead) {
        this.hurt(e.dmg, ux, uy);
      }
    }

    // Orbiting blades — 2.5x faster, insta-kills small fry
    if (p.orbit > 0) {
      // sample the trail on a fixed timer instead of a fragile modulo
      this.bladeTrailT -= dt;
      if (this.bladeTrailT <= 0) {
        this.bladeTrailT = 1 / 30;
        const cap = p.orbit * 5;
        for (let i = 0; i < p.orbit; i++) {
          const aa = this.bladeAng + (i * TAU) / p.orbit;
          p.bladeTrail.push({ x: p.x + Math.cos(aa) * BLADE_R, y: p.y + Math.sin(aa) * BLADE_R });
        }
        if (p.bladeTrail.length > cap) p.bladeTrail.splice(0, p.bladeTrail.length - cap);
      }
      for (let i = 0; i < p.orbit; i++) {
        const a = this.bladeAng + (i * TAU) / p.orbit;
        const bx = p.x + Math.cos(a) * BLADE_R;
        const by = p.y + Math.sin(a) * BLADE_R;
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const ex = e.x - bx, ey = e.y - by;
          const rr = e.r + 10;
          if (ex * ex + ey * ey < rr * rr) {
            if (!e.boss && SMALL_FRY.includes(e.kind)) {
              const dd = Math.hypot(ex, ey) || 1;
              e.kx += (ex / dd) * 220;
              e.ky += (ey / dd) * 220;
              this.burst(e.x, e.y, 16, '#f1c36d', 340, 3.2, 0.45);
              this.rings.push({ x: e.x, y: e.y, r: 4, grow: 140, life: 0.25, max: 0.25, color: '#f1c36d', width: 3 });
              this.killEnemy(e);
              this.text(e.x, e.y - e.r - 6, 'SHRED', '#f1c36d', 13);
              if (p.lifesteal) this.doLifesteal(0.5);
              if (p.frost) e.slowT = Math.max(e.slowT, 0.5);
            } else {
              if (e.cd > 0) continue;
              e.cd = 0.22;
              const dd = Math.hypot(ex, ey) || 1;
              this.damageEnemy(e, p.damage * 1.35, ex / dd, ey / dd, 160);
              if (p.lifesteal) this.doLifesteal(0.5);
              if (p.frost) e.slowT = Math.max(e.slowT, 1);
            }
          }
        }
      }
    } else {
      if (p.bladeTrail.length) p.bladeTrail.length = 0;
    }
  }

  private fireGlob(x: number, y: number, ux: number, uy: number, dmg: number, color = '#a7b556', speed = 235) {
    if (this.ebullets.length > 130) return;
    this.ebullets.push({ x, y, vx: ux * speed, vy: uy * speed, r: 6, dmg, life: 4.5, dead: false });
    this.burst(x, y, 3, color, 120, 2, 0.25);
  }

  private fireRadial(x: number, y: number, n: number, speed: number, dmg: number, color = '#b8a365') {
    if (this.ebullets.length > 110) return;
    const off = Math.random() * TAU;
    for (let i = 0; i < n; i++) {
      const a = off + (i * TAU) / n;
      this.ebullets.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: 6, dmg, life: 5, dead: false });
    }
    this.rings.push({ x, y, r: 10, grow: 320, life: 0.4, max: 0.4, color, width: 4 });
    this.addShake(6);
  }

  private fireNova() {
    const p = this.player;
    const radius = 150 + p.nova * 22;
    const dmg = p.damage * (1 + p.nova * 0.8);
    this.rings.push({ x: p.x, y: p.y, r: 20, grow: radius * 2.4, life: 0.45, max: 0.45, color: '#e3a84b', width: 6 });
    this.rings.push({ x: p.x, y: p.y, r: 10, grow: radius * 1.8, life: 0.35, max: 0.35, color: '#e5b65e', width: 3 });
    this.burst(p.x, p.y, 24, '#e3a84b', 380, 4, 0.5);
    this.addShake(7);
    this.sfx('nova');
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.x - p.x, dy = e.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < radius + e.r) {
        this.damageEnemy(e, dmg, dx / d, dy / d, 320, false);
        if (p.frost) e.slowT = Math.max(e.slowT, 1);
      }
    }
  }

  private hurt(dmg: number, ux: number, uy: number) {
    const p = this.player;
    // aegis shield absorbs the hit entirely
    if (p.shields > 0) {
      p.shields--;
      p.shieldT = 8;
      p.invuln = 0.8;
      this.rings.push({ x: p.x, y: p.y, r: 14, grow: 340, life: 0.45, max: 0.45, color: '#afbd80', width: 5 });
      this.burst(p.x, p.y, 16, '#afbd80', 280, 3, 0.5);
      this.text(p.x, p.y - 26, 'BLOCKED', '#afbd80', 17);
      this.sfx('shield');
      this.emitHUD();
      return;
    }
    p.hp -= dmg;
    p.invuln = 0.6;
    p.flash = 0.25;
    p.kx += ux * 420;
    p.ky += uy * 420;
    this.addShake(12);
    this.hitstop = Math.max(this.hitstop, 0.05);
    this.burst(p.x, p.y, 14, '#ba4c3d', 300, 3.5, 0.5);
    this.text(p.x, p.y - 26, `-${dmg}`, '#d77754', 18);
    this.sfx('hurt');
    if (p.hp <= 0) this.die();
  }

  private die() {
    this.dead = true;
    this.deathT = 1.3;
    this.hitstop = 0.12;
    this.joy = null;
    this.addShake(22);
    const p = this.player;
    this.burst(p.x, p.y, 50, '#ba4c3d', 460, 5, 0.9);
    this.burst(p.x, p.y, 25, '#e3a84b', 320, 3, 0.8);
    this.rings.push({ x: p.x, y: p.y, r: 10, grow: 500, life: 0.7, max: 0.7, color: '#ba4c3d', width: 6 });
  }

  private endGame() {
    this.dead = false;
    this.phase = 'over';
    this.sfx('over');
    this.cb.onPhase('over', {
      stats: { score: Math.floor(this.score), kills: this.kills, level: this.level, time: this.time, wave: this.wave, difficulty: this.difficulty },
    });
  }

  private doLifesteal(mult = 1) {
    const p = this.player;
    if (!p.lifesteal || p.hp >= p.maxHp) return;
    const heal = p.lifesteal * mult;
    p.hp = Math.min(p.maxHp, p.hp + heal);
    if (Math.random() < 0.35) this.text(p.x, p.y - 22, `+${heal.toFixed(heal % 1 ? 1 : 0)}`, '#a8b875', 14);
    this.burst(p.x, p.y, 3, '#a8b875', 90, 2.2, 0.3);
  }

  private damageEnemy(e: Enemy, dmg: number, dx: number, dy: number, knock: number, allowExplode = true) {
    if (!e.alive) return;
    void allowExplode;
    e.hp -= dmg;
    e.flash = 0.09;
    const kmul = e.boss ? 0.12 : e.kind === 'brute' ? 0.35 : 1;
    e.kx += dx * knock * kmul;
    e.ky += dy * knock * kmul;
    this.burst(e.x - dx * e.r, e.y - dy * e.r, 3, '#ffffff', 170, 2.5, 0.25);
    this.text(e.x, e.y - e.r - 4, String(Math.round(dmg)), '#ffe066', 13);
    if (this.hitSndCd <= 0) { this.sfx('hit'); this.hitSndCd = 0.04; }
    if (e.hp <= 0) this.killEnemy(e);
  }

  private explode(x: number, y: number, radius: number, dmg: number) {
    this.rings.push({ x, y, r: 8, grow: radius * 3, life: 0.3, max: 0.3, color: '#e89b45', width: 4 });
    this.burst(x, y, 14, '#e89b45', 320, 3.5, 0.4);
    this.burst(x, y, 8, '#c9563d', 220, 3, 0.35);
    this.addShake(4);
    this.sfx('boom');
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.x - x, dy = e.y - y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < radius + e.r) {
        this.damageEnemy(e, dmg, dx / d, dy / d, 200, false);
      }
    }
  }

  private killEnemy(e: Enemy) {
    if (!e.alive) return;
    e.alive = false;
    this.kills++;
    this.combo++;
    this.comboT = 2.4;
    const m = comboMult(this.combo);
    const pts = Math.round(e.score * m * this.player.scoreMul);
    this.score += pts;
    this.gems.push({
      x: e.x, y: e.y, vx: rnd(-140, 140), vy: rnd(-140, 140), v: e.xp,
      size: e.xp >= 25 ? 12 : e.xp >= 3 ? 9 : 5, t: rnd(0, 6), dead: false, magnetized: false,
    });
    // splitter bursts into runners — they must die too before the wave ends
    if (e.kind === 'splitter' && this.enemies.length < 58) {
      this.spawnAt('runner', e.x - 12, e.y);
      this.spawnAt('runner', e.x + 12, e.y);
      this.text(e.x, e.y - 20, 'SPLIT!', '#9bb97e', 14);
    }
    const big = e.boss || e.kind === 'brute';
    this.burst(e.x, e.y, big ? 28 : 12, e.color, big ? 380 : 260, big ? 4.5 : 3.5, 0.5);
    this.rings.push({ x: e.x, y: e.y, r: e.r, grow: big ? 260 : 150, life: 0.35, max: 0.35, color: e.color, width: 3 });
    this.text(e.x, e.y - e.r - 8, `+${pts}${m > 1 ? ` x${m}` : ''}`, m > 1 ? '#e5b65e' : '#ffffff', big ? 19 : 15);
    this.sfx('kill');
    if (e.boss) {
      this.hitstop = Math.max(this.hitstop, 0.18);
      this.addShake(20);
      this.text(e.x, e.y - e.r - 30, `${e.name} SLAIN!`, '#e5b65e', 24);
      this.burst(e.x, e.y, 40, '#e5b65e', 420, 5, 0.8);
      this.score += Math.round(250 * this.player.scoreMul);
    } else if (big) { this.hitstop = Math.max(this.hitstop, 0.05); this.addShake(8); }
  }

  private updateShooting() {
    const p = this.player;
    if (p.fireCd > 0 || this.dead) return;
    let best: Enemy | null = null;
    let bd = 700 * 700;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.x - p.x, dy = e.y - p.y;
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = e; }
    }
    if (!best) return;
    p.fireCd = p.fireInterval;
    const base = Math.atan2(best.y - p.y, best.x - p.x);
    p.facing = base;
    const n = p.shots;
    for (let i = 0; i < n; i++) {
      const a = base + (i - (n - 1) / 2) * 0.14;
      const c = Math.cos(a), s = Math.sin(a);
      this.bullets.push({
        x: p.x + c * p.r * 1.28, y: p.y + s * p.r * 1.28, vx: c * p.bulletSpeed, vy: s * p.bulletSpeed,
        dmg: p.damage, pierce: p.pierce, life: p.range / p.bulletSpeed, hit: new Set(), dead: false,
      });
    }
    this.burst(p.x + Math.cos(base) * p.r, p.y + Math.sin(base) * p.r, 3, '#f3e1b5', 120, 2.5, 0.2);
    if (this.shootSndCd <= 0) { this.sfx('shoot'); this.shootSndCd = 0.07; }
  }

  private updateBullets(dt: number) {
    const p = this.player;
    const critCh = Math.min(0.6, p.crit * 0.15);
    for (const b of this.bullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || b.x < this.camX - 120 || b.y < this.camY - 120 || b.x > this.camX + this.W + 120 || b.y > this.camY + this.H + 120) {
        b.dead = true;
        continue;
      }
      const sp = Math.hypot(b.vx, b.vy) || 1;
      const ux = b.vx / sp, uy = b.vy / sp;
      for (const e of this.enemies) {
        if (!e.alive || b.hit.has(e)) continue;
        const dx = e.x - b.x, dy = e.y - b.y;
        const rr = e.r + 4;
        if (dx * dx + dy * dy < rr * rr) {
          b.hit.add(e);
          let dmg = b.dmg;
          const isCrit = critCh > 0 && Math.random() < critCh;
          if (isCrit) {
            dmg *= 2.2;
            this.text(e.x, e.y - e.r - 14, 'CRIT!', '#ffdf5e', 15);
          }
          this.damageEnemy(e, dmg, ux, uy, 120, false);
          if (p.frost) {
            e.slowT = Math.max(e.slowT, 1);
            this.burst(e.x, e.y, 3, '#d4d5bd', 120, 2, 0.3);
          }
          if (p.explosive) {
            this.explode(b.x, b.y, 62 + p.explosive * 22, b.dmg * (0.5 + p.explosive * 0.25));
          }
          if (p.lifesteal) this.doLifesteal(1);
          if (b.pierce > 0) b.pierce--;
          else { b.dead = true; break; }
        }
      }
    }
    this.bullets = this.bullets.filter(b => !b.dead);
  }

  private updateEBullets(dt: number) {
    const p = this.player;
    for (const b of this.ebullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || b.x < this.camX - 80 || b.y < this.camY - 80 || b.x > this.camX + this.W + 80 || b.y > this.camY + this.H + 80) {
        b.dead = true;
        continue;
      }
      if (!this.dead && p.invuln <= 0) {
        const dx = p.x - b.x, dy = p.y - b.y;
        const rr = p.r + b.r;
        if (dx * dx + dy * dy < rr * rr) {
          b.dead = true;
          const d = Math.hypot(dx, dy) || 1;
          this.hurt(b.dmg, dx / d, dy / d);
        }
      }
    }
    this.ebullets = this.ebullets.filter(b => !b.dead);
  }

  private updateGems(dt: number) {
    const p = this.player;
    let collected = 0;
    for (const g of this.gems) {
      g.t += dt;
      const dx0 = p.x - g.x, dy0 = p.y - g.y;
      const d0 = Math.hypot(dx0, dy0) || 1;
      // latch the first time it enters magnet range — from then it never warps/orbits, it sucks straight in
      if (!g.magnetized && d0 < p.magnet) g.magnetized = true;

      if (g.magnetized) {
        // direct homing — no tangential drift, no orbit
        const d = Math.hypot(p.x - g.x, p.y - g.y) || 1;
        if (d < p.r + 9 + g.size) {
          g.dead = true;
          this.xp += g.v * p.xpMul;
          collected++;
          this.score += 2 * p.scoreMul;
          this.burst(g.x, g.y, 4, shardColor(g.size), 120, 2.4, 0.32);
          continue;
        }
        // speed ramps as it gets closer so pickup feels snappy
        const closeness = 1 - clamp(d / p.magnet, 0, 1);
        const speed = clamp(680 + closeness * 900 + (p.magnet - 110) * 0.5, 680, 1380);
        const ux = (p.x - g.x) / d, uy = (p.y - g.y) / d;
        g.vx = ux * speed;
        g.vy = uy * speed;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        // subtle streak while homing (capped for perf)
        if (Math.random() < 0.3 && this.parts.length < 420) this.parts.push({ x: g.x, y: g.y, vx: -ux * 40, vy: -uy * 40, life: 0.18, max: 0.18, color: shardColor(g.size), size: 1.8 });
        continue;
      }

      // not yet magnetized: gentle drift to rest
      const f = Math.exp(-dt * 3.5);
      g.vx *= f;
      g.vy *= f;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      if (d0 < p.r + 9 + g.size) {
        g.dead = true;
        this.xp += g.v * p.xpMul;
        collected++;
        this.score += 2 * p.scoreMul;
        this.burst(g.x, g.y, 4, shardColor(g.size), 120, 2.4, 0.32);
      }
    }
    if (collected > 0) this.sfx('pickup');
    if (this.parts.length > 700) this.parts.splice(0, this.parts.length - 700);
    this.gems = this.gems.filter(g => !g.dead);
    while (this.xp >= this.xpNeed) {
      this.xp -= this.xpNeed;
      this.level++;
      this.xpNeed = xpFor(this.level);
      this.pending++;
    }
    if (this.pending > 0) this.openLevelUp();
  }

  private openLevelUp() {
    const p = this.player;
    this.choices = this.pickChoices();
    this.phase = 'levelup';
    this.joy = null;
    this.rings.push({ x: p.x, y: p.y, r: 20, grow: 480, life: 0.6, max: 0.6, color: '#e5b65e', width: 6 });
    this.rings.push({ x: p.x, y: p.y, r: 20, grow: 300, life: 0.45, max: 0.45, color: '#e3a84b', width: 3 });
    this.burst(p.x, p.y, 30, '#e5b65e', 340, 4, 0.7);
    this.addShake(6);
    this.sfx('level');
    this.cb.onPhase('levelup', { choices: this.choices });
    this.emitHUD();
  }

  private updateFx(dt: number) {
    for (const q of this.parts) {
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      const f = Math.exp(-dt * 3);
      q.vx *= f;
      q.vy *= f;
      q.life -= dt;
    }
    if (this.parts.length) this.parts = this.parts.filter(q => q.life > 0);
    for (const r of this.rings) { r.r += r.grow * dt; r.life -= dt; }
    if (this.rings.length) this.rings = this.rings.filter(r => r.life > 0);
    for (const t of this.texts) { t.y -= 42 * dt; t.life -= dt; }
    if (this.texts.length) this.texts = this.texts.filter(t => t.life > 0);
  }

  // ----- rendering -----
  resize = () => {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = window.innerWidth;
    this.H = window.innerHeight;
    this.canvas.width = Math.floor(this.W * this.dpr);
    this.canvas.height = Math.floor(this.H * this.dpr);
    const g = this.ctx.createLinearGradient(0, 0, 0, this.H);
    g.addColorStop(0, '#252a2c');
    g.addColorStop(0.52, '#171b1c');
    g.addColorStop(1, '#0b0e10');
    this.bgGrad = g;
    const cx = this.W / 2, cy = this.H / 2;
    const v = this.ctx.createRadialGradient(cx, cy, Math.min(this.W, this.H) * 0.35, cx, cy, Math.max(this.W, this.H) * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(2,3,4,0.78)');
    this.vign = v;
    // keep camera centered on player after resize
    this.camX = this.player.x - this.W / 2;
    this.camY = this.player.y - this.H / 2;
  };

  private polyPath(ctx: CanvasRenderingContext2D, n: number, rad: number, rot: number) {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = rot + (i * TAU) / n;
      const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  private drawCrystal(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, rotation: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    const shine = ctx.createLinearGradient(-size, -size, size, size);
    shine.addColorStop(0, '#ffffff');
    shine.addColorStop(0.24, color);
    shine.addColorStop(1, '#414746');
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(size * 0.66, -size * 0.34);
    ctx.lineTo(size * 0.54, size * 0.5);
    ctx.lineTo(0, size);
    ctx.lineTo(-size * 0.54, size * 0.5);
    ctx.lineTo(-size * 0.66, -size * 0.34);
    ctx.closePath();
    ctx.fillStyle = shine;
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,255,255,0.85)';
    ctx.lineWidth = Math.max(0.8, size * 0.08);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.82);
    ctx.lineTo(0, size * 0.7);
    ctx.lineTo(-size * 0.54, size * 0.5);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.82);
    ctx.lineTo(size * 0.66, -size * 0.34);
    ctx.lineTo(0, -size * 0.05);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fill();
    ctx.restore();
  }

  private drawPlayerBlaster(ctx: CanvasRenderingContext2D, p: Player) {
    const r = p.r;
    const lateral = (-Math.sin(p.facing) * p.vx + Math.cos(p.facing) * p.vy) / Math.max(1, p.speed);
    const bank = clamp(lateral, -1, 1) * 0.1;
    const pulse = 0.75 + (Math.sin(this.bgT * 24) + 1) * 0.22;
    ctx.save();
    ctx.translate(p.x, p.y + Math.sin(this.bgT * 10) * 0.35);
    ctx.rotate(p.facing + bank);

    // Twin ion exhausts, pointed behind the ship.
    const flame = ctx.createLinearGradient(-r * 2.25, 0, -r * 0.62, 0);
    flame.addColorStop(0, 'rgba(255,159,63,0)');
    flame.addColorStop(0.48, '#f28b3d');
    flame.addColorStop(1, '#ffe4a3');
    ctx.fillStyle = flame;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-r * 0.58, side * r * 0.27);
      ctx.lineTo(-r * (1.25 + pulse * 0.25), side * r * 0.27);
      ctx.lineTo(-r * 0.58, side * r * 0.13);
      ctx.closePath();
      ctx.fill();
    }

    // Wide swept wings read clearly even at phone scale.
    const hull = ctx.createLinearGradient(-r, -r, r * 1.5, r);
    hull.addColorStop(0, p.flash > 0 ? '#f47d68' : '#333b40');
    hull.addColorStop(0.48, p.flash > 0 ? '#ffd2be' : '#657174');
    hull.addColorStop(1, p.flash > 0 ? '#fff0dc' : '#c8c4b5');
    ctx.beginPath();
    ctx.moveTo(r * 1.58, 0);
    ctx.lineTo(r * 0.47, -r * 0.2);
    ctx.lineTo(r * 0.05, -r * 0.4);
    ctx.lineTo(-r * 0.72, -r * 0.9);
    ctx.lineTo(-r * 0.58, -r * 0.28);
    ctx.lineTo(-r * 1.02, -r * 0.18);
    ctx.lineTo(-r * 1.02, r * 0.18);
    ctx.lineTo(-r * 0.58, r * 0.28);
    ctx.lineTo(-r * 0.72, r * 0.9);
    ctx.lineTo(r * 0.05, r * 0.4);
    ctx.lineTo(r * 0.47, r * 0.2);
    ctx.closePath();
    ctx.fillStyle = hull;
    ctx.fill();
    ctx.strokeStyle = 'rgba(9,13,13,0.94)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = p.flash > 0 ? '#fff0dc' : '#e3bd76';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Inset wing panels and twin forward cannons.
    ctx.fillStyle = p.flash > 0 ? '#d56e59' : '#76533e';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(r * 0.12, side * r * 0.39);
      ctx.lineTo(-r * 0.62, side * r * 0.79);
      ctx.lineTo(-r * 0.42, side * r * 0.31);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(224,193,132,0.72)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(241,184,83,0.88)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-r * 0.28, side * r * 0.43);
      ctx.lineTo(-r * 0.48, side * r * 0.63);
      ctx.stroke();

      ctx.fillStyle = '#d9d2c2';
      ctx.fillRect(r * 0.82, side * r * 0.25 - 1.2, r * 0.45, 2.4);
      ctx.fillStyle = '#e6a44e';
      ctx.beginPath();
      ctx.arc(r * 1.28, side * r * 0.25, 1.8, 0, TAU);
      ctx.fill();
      ctx.fillStyle = p.flash > 0 ? '#d56e59' : '#76533e';
    }

    // Glass cockpit with a bright central reactor.
    const glass = ctx.createLinearGradient(r * 0.1, -r * 0.26, r * 0.78, r * 0.26);
    glass.addColorStop(0, '#ffffff');
    glass.addColorStop(0.35, p.flash > 0 ? '#fff0dc' : '#bad0bc');
    glass.addColorStop(1, p.flash > 0 ? '#db6a56' : '#567d78');
    ctx.beginPath();
    ctx.ellipse(r * 0.2, 0, r * 0.47, r * 0.24, 0, 0, TAU);
    ctx.fillStyle = glass;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(r * 0.32, -r * 0.07, r * 0.12, r * 0.055, -0.3, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  private render() {
    const ctx = this.ctx, W = this.W, H = this.H, p = this.player;
    const camX = this.camX, camY = this.camY;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    const s = this.shake;
    if (s > 0) ctx.translate(rnd(-s, s), rnd(-s, s));

    // screen-space background + infinite scrolling grid
    if (this.bgGrad) { ctx.fillStyle = this.bgGrad; ctx.fillRect(-30, -30, W + 60, H + 60); }
    if (this.gridPat) {
      ctx.save();
      const ox = -(((camX % 192) + 192) % 192) - 192;
      const oy = -(((camY % 160) + 160) % 160) - 160;
      ctx.translate(ox, oy);
      ctx.fillStyle = this.gridPat;
      ctx.fillRect(0, 0, W + 384, H + 320);
      ctx.restore();
    }
    // Distant drifting stars add depth without competing with combat silhouettes.
    for (const star of this.stars) {
      const x = ((star.x * W - camX * star.depth) % W + W) % W;
      const y = ((star.y * H - camY * star.depth) % H + H) % H;
      const twinkle = 0.42 + (Math.sin(this.bgT * 0.8 + star.phase) + 1) * 0.12;
      ctx.globalAlpha = twinkle * (star.size > 1.2 ? 0.42 : 0.26);
      ctx.fillStyle = star.size > 1.2 ? '#d6a35f' : '#9ca19a';
      ctx.beginPath();
      ctx.arc(x, y, star.size, 0, TAU);
      ctx.fill();
      if (star.size > 1.25) {
        ctx.globalAlpha *= 0.45;
        ctx.fillRect(x - star.size * 2.4, y - 0.4, star.size * 4.8, 0.8);
        ctx.fillRect(x - 0.4, y - star.size * 2.4, 0.8, star.size * 4.8);
      }
    }
    ctx.globalAlpha = 1;
    // Distant asteroid fragments drift at different parallax depths behind the fight.
    for (const rock of this.scrap) {
      const x = ((rock.x * W - camX * rock.depth) % W + W) % W;
      const y = ((rock.y * H - camY * rock.depth) % H + H) % H;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rock.rot + this.bgT * 0.015);
      ctx.globalAlpha = rock.size > 6 ? 0.22 : 0.13;
      ctx.fillStyle = rock.rust > 0.55 ? '#6d5040' : '#596267';
      ctx.strokeStyle = rock.rust > 0.55 ? 'rgba(213,151,83,0.28)' : 'rgba(180,188,177,0.22)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      for (let i = 0; i < rock.sides; i++) {
        const a = i * TAU / rock.sides;
        const radius = rock.size * (0.76 + 0.18 * Math.sin(i * 12.7 + rock.rust * 19));
        const px = Math.cos(a) * radius, py = Math.sin(a) * radius * 0.7;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (rock.size > 6) {
        ctx.strokeStyle = 'rgba(236,179,102,0.22)';
        ctx.beginPath();
        ctx.moveTo(-rock.size * 0.35, 0);
        ctx.lineTo(rock.size * 0.28, -rock.size * 0.2);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    // Worn cargo lockers at the edge of the salvage field.
    for (const box of this.cargo) {
      const x = ((box.x * W - camX * box.depth) % W + W) % W;
      const y = ((box.y * H - camY * box.depth) % H + H) % H;
      ctx.save();
      ctx.translate(x, y);
      ctx.globalAlpha = 0.18 + box.rust * 0.08;
      ctx.fillStyle = 'rgba(3,6,7,0.75)';
      ctx.fillRect(-box.w / 2 + 2, -box.h / 2 + 3, box.w, box.h);
      ctx.fillStyle = box.rust > 0.55 ? '#57453a' : '#485154';
      ctx.fillRect(-box.w / 2, -box.h / 2, box.w, box.h);
      ctx.strokeStyle = box.rust > 0.55 ? 'rgba(213,143,72,0.54)' : 'rgba(179,187,175,0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-box.w / 2, -box.h / 2, box.w, box.h);
      ctx.strokeStyle = 'rgba(3,7,8,0.55)';
      ctx.strokeRect(-box.w / 2 + 3, -box.h / 2 + 3, box.w - 6, box.h - 6);
      ctx.fillStyle = 'rgba(225,169,82,0.58)';
      for (let stripe = -1; stripe <= 1; stripe++) {
        ctx.fillRect(stripe * 4 - 1, -box.h / 2 + 4, 2, Math.min(7, box.h * 0.28));
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    const floorGlow = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.62);
    floorGlow.addColorStop(0, 'rgba(155,104,53,0.1)');
    floorGlow.addColorStop(0.45, 'rgba(94,91,72,0.045)');
    floorGlow.addColorStop(1, 'rgba(8,10,10,0)');
    ctx.fillStyle = floorGlow;
    ctx.fillRect(0, 0, W, H);

    // ---- world space (camera follows player) ----
    ctx.save();
    ctx.translate(-camX, -camY);

    // XP drops: faceted shards with a grounded shadow and rarity-sized glow.
    ctx.globalCompositeOperation = 'lighter';
    for (const g of this.gems) {
      const col = shardColor(g.size);
      const gs = g.size * (g.size > 10 ? 5 : 4);
      ctx.drawImage(this.glow(col), g.x - gs / 2, g.y - gs / 2, gs, gs);
    }
    ctx.globalCompositeOperation = 'source-over';
    for (const g of this.gems) {
      const bob = Math.sin(g.t * 6) * 1.5;
      const col = shardColor(g.size);
      ctx.fillStyle = 'rgba(1,5,20,0.46)';
      ctx.beginPath();
      ctx.ellipse(g.x, g.y + g.size * 0.75, g.size * 0.8, g.size * 0.32, 0, 0, TAU);
      ctx.fill();
      this.drawCrystal(ctx, g.x, g.y + bob, Math.max(3.2, g.size * 0.82), col, this.bgT * 0.45 + g.t * 0.25);
      if (g.size > 10) {
        this.drawCrystal(ctx, g.x - g.size * 0.9, g.y + bob + g.size * 0.2, g.size * 0.28, '#fff1b3', -this.bgT);
        this.drawCrystal(ctx, g.x + g.size * 0.9, g.y + bob - g.size * 0.25, g.size * 0.25, '#fff1b3', this.bgT);
      }
    }

    // rings
    for (const r of this.rings) {
      ctx.globalAlpha = Math.max(0, r.life / r.max);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * (r.life / r.max) + 1;
      ctx.setLineDash([Math.max(4, r.width * 2.6), Math.max(5, r.width * 1.8)]);
      ctx.lineDashOffset = -this.bgT * 18;
      ctx.beginPath();
      ctx.arc(r.x, r.y, Math.max(0.1, r.r), 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.globalAlpha = 1;

    // particles (additive)
    for (const q of this.parts) {
      ctx.globalAlpha = Math.max(0, q.life / q.max);
      ctx.fillStyle = q.color;
      ctx.beginPath();
      ctx.moveTo(q.x, q.y - q.size * 1.5);
      ctx.lineTo(q.x + q.size * 0.72, q.y);
      ctx.lineTo(q.x, q.y + q.size * 1.5);
      ctx.lineTo(q.x - q.size * 0.72, q.y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // A bright projected line makes the rail shot dangerous but dodgeable.
    for (const e of this.enemies) {
      if (e.kind !== 'railgunner' || e.aimT <= 0) continue;
      const pulse = 0.18 + (1 - e.aimT / 0.72) * 0.58;
      ctx.globalAlpha = pulse;
      ctx.strokeStyle = '#ffd47a';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([14, 9]);
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.x + e.dashDx * 1100, e.y + e.dashDy * 1100);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.globalAlpha = 1;

    // enemy glows (non-grunts)
    for (const e of this.enemies) {
      if (e.kind === 'grunt') continue;
      const gs = e.r * (e.boss ? 4.5 : e.kind === 'brute' ? 4 : 3);
      ctx.drawImage(this.glow(e.color), e.x - gs / 2, e.y - gs / 2, gs, gs);
    }

    // enemy bodies
    ctx.globalCompositeOperation = 'source-over';
    for (const e of this.enemies) {
      const f = e.flash > 0;
      const frosted = e.slowT > 0;
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.fillStyle = 'rgba(1,4,18,0.48)';
      ctx.beginPath();
      ctx.ellipse(0, e.r * 0.58, e.r * 1.08, e.r * 0.4, 0, 0, TAU);
      ctx.fill();
      if (e.kind === 'runner') {
        ctx.rotate(Math.atan2(e.vy, e.vx));
        ctx.beginPath();
        ctx.moveTo(e.r * 1.5, 0);
        ctx.lineTo(-e.r * 0.9, e.r * 0.9);
        ctx.lineTo(-e.r * 0.5, 0);
        ctx.lineTo(-e.r * 0.9, -e.r * 0.9);
        ctx.closePath();
        ctx.fillStyle = f ? '#ffffff' : frosted ? '#d4d5bd' : e.color;
        ctx.fill();
      } else if (e.kind === 'dasher') {
        ctx.rotate(Math.atan2(e.vy, e.vx));
        const tele = e.dashT > 0 || e.flash > 0.3;
        ctx.beginPath();
        ctx.moveTo(e.r * 1.7, 0);
        ctx.lineTo(-e.r, e.r);
        ctx.lineTo(-e.r * 0.5, 0);
        ctx.lineTo(-e.r, -e.r);
        ctx.closePath();
        ctx.fillStyle = tele ? '#ffffff' : frosted ? '#ffc9a3' : e.color;
        ctx.fill();
        if (tele) {
          ctx.strokeStyle = 'rgba(255,80,40,0.7)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(e.r * 2.6, 0);
          ctx.lineTo(-e.r * 2, 0);
          ctx.stroke();
        }
      } else if (e.kind === 'splitter') {
        ctx.rotate(this.bgT * 1.4);
        this.polyPath(ctx, 4, e.r, 0);
        ctx.fillStyle = f ? '#ffffff' : frosted ? '#ddd7bd' : e.color;
        ctx.fill();
        this.polyPath(ctx, 4, e.r * 0.5, Math.PI / 4);
        ctx.fillStyle = 'rgba(20,37,31,0.68)';
        ctx.fill();
      } else if (e.kind === 'spitter') {
        ctx.rotate(this.bgT * 0.9);
        this.polyPath(ctx, 5, e.r, 0);
        ctx.fillStyle = f ? '#ffffff' : frosted ? '#e0dab5' : e.color;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 0.4, 0, TAU);
        ctx.fillStyle = 'rgba(25,35,16,0.72)';
        ctx.fill();
      } else if (e.kind === 'wisp') {
        ctx.rotate(this.bgT * 2.1 + e.wob * 0.15);
        this.polyPath(ctx, 4, e.r, Math.PI / 4);
        ctx.fillStyle = f ? '#ffffff' : frosted ? '#d8fbff' : e.color;
        ctx.fill();
        this.polyPath(ctx, 4, e.r * 0.48, 0);
        ctx.fillStyle = 'rgba(20,34,36,0.7)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 0.18, 0, TAU);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      } else if (e.kind === 'railgunner') {
        ctx.rotate(Math.atan2(e.dashDy || e.vy, e.dashDx || e.vx));
        this.polyPath(ctx, 6, e.r, 0);
        ctx.fillStyle = f ? '#fff6d7' : frosted ? '#e8e0c8' : '#3b4240';
        ctx.fill();
        ctx.strokeStyle = '#b8a170';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#151b1c';
        ctx.fillRect(0, -e.r * 0.23, e.r * 1.65, e.r * 0.46);
        ctx.fillStyle = e.aimT > 0 ? '#fff0a0' : '#e3a84b';
        ctx.fillRect(e.r * 0.85, -e.r * 0.1, e.r * 0.62, e.r * 0.2);
      } else if (e.kind === 'mortar') {
        ctx.rotate(Math.atan2(e.vy, e.vx));
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 0.82, 0, TAU);
        ctx.fillStyle = f ? '#ffffff' : frosted ? '#ffe0cc' : e.color;
        ctx.fill();
        ctx.fillStyle = 'rgba(45,15,15,0.72)';
        ctx.fillRect(0, -e.r * 0.22, e.r * 1.2, e.r * 0.44);
        ctx.beginPath();
        ctx.arc(e.r * 0.18, 0, e.r * 0.28, 0, TAU);
        ctx.fillStyle = '#ffd7bd';
        ctx.fill();
      } else if (e.kind === 'brute') {
        ctx.rotate(this.bgT * 0.7);
        this.polyPath(ctx, 6, e.r, 0);
        ctx.fillStyle = f ? '#ffffff' : frosted ? '#cfd6ff' : e.color;
        ctx.fill();
        this.polyPath(ctx, 6, e.r * 0.55, 0);
        ctx.fillStyle = f ? '#ffffff' : 'rgba(24,25,29,0.62)';
        ctx.fill();
      } else if (e.kind === 'warden') {
        ctx.rotate(this.bgT * 0.5);
        this.polyPath(ctx, 6, e.r, 0);
        ctx.fillStyle = f ? '#ffffff' : e.color;
        ctx.fill();
        ctx.rotate(-this.bgT * 1.1);
        this.polyPath(ctx, 6, e.r * 0.62, 0);
        ctx.fillStyle = 'rgba(34,17,22,0.68)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 0.22, 0, TAU);
        ctx.fillStyle = '#ffccd5';
        ctx.fill();
      } else if (e.kind === 'hive') {
        const pulse = 1 + Math.sin(this.bgT * 5) * 0.06;
        ctx.scale(pulse, pulse);
        ctx.beginPath();
        ctx.arc(0, 0, e.r, 0, TAU);
        ctx.fillStyle = f ? '#ffffff' : e.color;
        ctx.fill();
        ctx.fillStyle = 'rgba(25,33,21,0.68)';
        for (let i = 0; i < 5; i++) {
          const a = (i * TAU) / 5 + this.bgT * 0.6;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * e.r * 0.55, Math.sin(a) * e.r * 0.55, e.r * 0.18, 0, TAU);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 0.25, 0, TAU);
        ctx.fillStyle = '#d6c48f';
        ctx.fill();
      } else if (e.kind === 'titan') {
        ctx.rotate(this.bgT * 0.4);
        this.polyPath(ctx, 8, e.r, 0);
        ctx.fillStyle = f ? '#ffffff' : '#343a3d';
        ctx.fill();
        ctx.strokeStyle = e.color;
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.rotate(-this.bgT * 0.9);
        this.polyPath(ctx, 8, e.r * 0.66, 0);
        ctx.strokeStyle = '#778188';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 0.3, 0, TAU);
        ctx.fillStyle = f ? '#ffffff' : '#c6543f';
        ctx.fill();
      } else if (e.kind === 'tempest') {
        // A salvage-core boss: layered iron hoops orbit a bright ore reactor.
        ctx.rotate(this.bgT * 0.24);
        const coreShell = ctx.createRadialGradient(-e.r * 0.2, -e.r * 0.25, e.r * 0.08, 0, 0, e.r * 0.86);
        coreShell.addColorStop(0, '#596260');
        coreShell.addColorStop(0.62, '#303a3b');
        coreShell.addColorStop(1, '#151c1d');
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 0.82, 0, TAU);
        ctx.fillStyle = f ? '#fff4dc' : coreShell;
        ctx.fill();
        ctx.strokeStyle = 'rgba(214,200,167,0.78)';
        ctx.lineWidth = e.r * 0.09;
        ctx.stroke();
        ctx.strokeStyle = e.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 0.96, 0.18, Math.PI * 0.92);
        ctx.stroke();
        ctx.rotate(-this.bgT * 0.72);
        ctx.strokeStyle = '#77817e';
        ctx.lineWidth = e.r * 0.14;
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 0.64, Math.PI * 1.08, Math.PI * 1.95);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(204,165,100,0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 0.64, Math.PI * 0.08, Math.PI * 0.76);
        ctx.stroke();
        ctx.rotate(this.bgT * 0.48);
        for (let i = 0; i < 6; i++) {
          const a = i * TAU / 6;
          const nx = Math.cos(a) * e.r * 0.94, ny = Math.sin(a) * e.r * 0.94;
          ctx.save();
          ctx.translate(nx, ny);
          ctx.rotate(a);
          ctx.fillStyle = i % 2 ? '#777f7b' : '#c49554';
          ctx.fillRect(-e.r * 0.11, -e.r * 0.07, e.r * 0.22, e.r * 0.14);
          ctx.restore();
        }
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 0.3, 0, TAU);
        ctx.fillStyle = '#192b2d';
        ctx.fill();
        ctx.strokeStyle = 'rgba(229,190,115,0.85)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 0.19, 0, TAU);
        ctx.fillStyle = f ? '#fff4dc' : e.color;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(-e.r * 0.05, -e.r * 0.07, e.r * 0.07, 0, TAU);
        ctx.fillStyle = '#e7fff0';
        ctx.fill();
      } else if (e.kind === 'devourer') {
        ctx.rotate(this.bgT * 0.22);
        this.polyPath(ctx, 8, e.r, Math.PI / 8);
        ctx.fillStyle = f ? '#ffffff' : '#392923';
        ctx.fill();
        ctx.strokeStyle = e.color;
        ctx.lineWidth = 5;
        ctx.stroke();
        this.polyPath(ctx, 6, e.r * 0.62, 0);
        ctx.fillStyle = 'rgba(255,120,78,0.72)';
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-e.r * 0.48, -e.r * 0.12);
        ctx.lineTo(0, e.r * 0.28);
        ctx.lineTo(e.r * 0.48, -e.r * 0.12);
        ctx.lineTo(0, -e.r * 0.48);
        ctx.closePath();
        ctx.fillStyle = '#ffd8ba';
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, e.r, 0, TAU);
        ctx.fillStyle = f ? '#ffffff' : frosted ? '#ffc2d6' : e.color;
        ctx.fill();
        ctx.fillStyle = 'rgba(30,0,20,0.55)';
        ctx.beginPath();
        ctx.arc(-e.r * 0.35, -e.r * 0.15, e.r * 0.16, 0, TAU);
        ctx.arc(e.r * 0.35, -e.r * 0.15, e.r * 0.16, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 0.2;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(-e.r * 0.24, -e.r * 0.48, e.r * 0.28, Math.max(1, e.r * 0.1), -0.5, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(9,12,12,0.88)';
      ctx.lineWidth = Math.max(1.2, e.r * 0.075);
      ctx.beginPath();
      ctx.arc(0, 0, e.r * 0.94, 0, TAU);
      ctx.stroke();
      ctx.restore();
      // Shared glassy rim-light keeps silhouettes crisp against the starfield.
      ctx.strokeStyle = e.boss ? 'rgba(226,252,255,0.52)' : 'rgba(220,255,255,0.28)';
      ctx.lineWidth = e.boss ? 1.5 : 0.8;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r + 0.6, 0, TAU);
      ctx.stroke();
      // frost shimmer
      if (frosted) {
        ctx.fillStyle = 'rgba(160,230,255,0.25)';
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r + 2, 0, TAU);
        ctx.fill();
      }
      // hp bars for tanky foes + all bosses
      if ((e.boss || e.kind === 'brute' || e.kind === 'spitter' || e.kind === 'mortar') && e.hp < e.maxHp) {
        const bw = e.boss ? 90 : 44, pct = clamp(e.hp / e.maxHp, 0, 1);
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(e.x - bw / 2, e.y - e.r - 14, bw, e.boss ? 7 : 5);
        ctx.fillStyle = e.boss ? '#e5b65e' : '#b9ad8e';
        ctx.fillRect(e.x - bw / 2, e.y - e.r - 14, bw * pct, e.boss ? 7 : 5);
      }
      if (e.boss) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `800 13px Orbitron, system-ui, sans-serif`;
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(8,6,25,0.9)';
        ctx.strokeText(e.name, e.x, e.y - e.r - 28);
        ctx.fillStyle = '#e5b65e';
        ctx.fillText(e.name, e.x, e.y - e.r - 28);
      }
    }

    // Enemy shots are luminous comet beads with a directional tail.
    ctx.globalCompositeOperation = 'lighter';
    for (const b of this.ebullets) {
      const a = Math.atan2(b.vy, b.vx);
      ctx.drawImage(this.glow('#c85e42'), b.x - 18, b.y - 18, 36, 36);
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(a);
      ctx.strokeStyle = 'rgba(204,101,67,0.7)';
      ctx.lineWidth = Math.max(2, b.r * 0.75);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-b.r * 2.5, 0);
      ctx.lineTo(0, 0);
      ctx.stroke();
      ctx.fillStyle = '#ffe7c5';
      ctx.beginPath();
      ctx.ellipse(0, 0, b.r * 0.9, b.r * 0.7, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.r * 0.18, -b.r * 0.2, b.r * 0.22, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // Player shots use bright crystalline tips and clean speed streaks.
    const playerShot = p.explosive ? '#cf623e' : '#e6b85e';
    ctx.strokeStyle = p.explosive ? 'rgba(207,98,62,0.72)' : 'rgba(230,184,94,0.72)';
    ctx.lineWidth = p.explosive ? 4 : 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const b of this.bullets) {
      ctx.moveTo(b.x - b.vx * 0.035, b.y - b.vy * 0.035);
      ctx.lineTo(b.x, b.y);
    }
    ctx.stroke();
    for (const b of this.bullets) {
      const a = Math.atan2(b.vy, b.vx);
      ctx.drawImage(this.glow(playerShot), b.x - 14, b.y - 14, 28, 28);
      this.drawCrystal(ctx, b.x, b.y, 4.5, '#f3ffff', a + Math.PI / 2);
    }

    // player
    if (!this.dead) {
      const gs = 82;
      ctx.drawImage(this.glow('#d18540'), p.x - gs / 2, p.y - gs / 2, gs, gs);
      // aegis shield ring
      if (p.shieldMax > 0 && p.shields > 0) {
        ctx.strokeStyle = 'rgba(194,195,131,0.9)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([10, 7]);
        ctx.lineDashOffset = -this.bgT * 40;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r + 9 + Math.sin(this.bgT * 4) * 1.5, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      const blink = p.invuln > 0 && Math.floor(this.bgT * 16) % 2 === 0;
      if (!blink) {
        ctx.globalCompositeOperation = 'source-over';
        this.drawPlayerBlaster(ctx, p);
      }
      // orbit blades — faster spin + motion trail + lethal look
      ctx.globalCompositeOperation = 'lighter';
      if (p.orbit > 0) {
        ctx.strokeStyle = 'rgba(226,183,104,0.2)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, BLADE_R, 0, TAU);
        ctx.stroke();
      }
      for (let k = 0; k < p.bladeTrail.length; k++) {
        const pt = p.bladeTrail[k];
        const alpha = (k + 1) / p.bladeTrail.length * 0.22;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#e1b568';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 3.2, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      for (let i = 0; i < p.orbit; i++) {
        const a = this.bladeAng + (i * TAU) / p.orbit;
        const bx = p.x + Math.cos(a) * BLADE_R, by = p.y + Math.sin(a) * BLADE_R;
        ctx.drawImage(this.glow('#e3a84b'), bx - 24, by - 24, 48, 48);
        this.drawCrystal(ctx, bx, by, 9, '#e3a84b', a + Math.PI / 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.76)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(bx, by, 11, a + 0.7, a + TAU - 0.7);
        ctx.stroke();
      }
    }

    // floating texts
    ctx.globalCompositeOperation = 'source-over';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(8,6,25,0.9)';
    for (const t of this.texts) {
      ctx.globalAlpha = Math.max(0, t.life / t.max);
      ctx.font = `800 ${t.size}px Orbitron, system-ui, sans-serif`;
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore(); // back to screen space

    // joystick (screen space)
    if (this.joy) {
      const j = this.joy;
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(j.ox, j.oy, 56, 0, TAU);
      ctx.stroke();
      const dx = j.x - j.ox, dy = j.y - j.oy;
      const len = Math.hypot(dx, dy) || 1;
      const kx = j.ox + (dx / len) * Math.min(len, 56);
      const ky = j.oy + (dy / len) * Math.min(len, 56);
      ctx.fillStyle = 'rgba(220,162,78,0.45)';
      ctx.beginPath();
      ctx.arc(kx, ky, 24, 0, TAU);
      ctx.fill();
    }

    // wave banner
    if (this.waveBanner > 0 && this.phase === 'playing' && !this.dead) {
      const t = this.waveBanner;
      const dur = this.waveBossName ? 3 : 2.2;
      const pop = 0.8 + 0.2 * Math.min(1, (dur - t) * 5);
      const a = Math.min(1, (dur - t) * 4) * Math.min(1, t * 2);
      const fs = Math.min(this.waveBossName ? 56 : 64, W * 0.09);
      ctx.save();
      ctx.globalAlpha = Math.max(0, a);
      ctx.translate(W / 2, H * 0.28);
      ctx.scale(pop, pop);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `900 ${fs}px Orbitron, system-ui, sans-serif`;
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(8,6,25,0.85)';
      ctx.strokeText(`WAVE ${this.wave}`, 0, 0);
      ctx.fillStyle = this.waveBossName ? this.waveBossColor : '#e5b65e';
      ctx.fillText(`WAVE ${this.wave}`, 0, 0);
      if (this.waveBossName) {
        ctx.font = `800 ${Math.min(26, W * 0.045)}px Orbitron, system-ui, sans-serif`;
        ctx.lineWidth = 4;
        ctx.strokeText(`⚠ ${this.waveBossName} ⚠`, 0, fs * 0.85);
        ctx.fillStyle = '#e5b65e';
        ctx.fillText(`⚠ ${this.waveBossName} ⚠`, 0, fs * 0.85);
      } else {
        ctx.font = `700 ${Math.min(20, W * 0.035)}px Orbitron, system-ui, sans-serif`;
        ctx.lineWidth = 4;
        const sub = `DESTROY ALL ${this.waveTotal} ENEMIES`;
        ctx.strokeText(sub, 0, fs * 0.85);
        ctx.fillStyle = '#cdf9ff';
        ctx.fillText(sub, 0, fs * 0.85);
      }
      ctx.restore();
    }
    // clear banner
    if (this.clearBanner > 0 && this.phase === 'playing' && !this.dead) {
      const a = Math.min(1, this.clearBanner * 2);
      ctx.save();
      ctx.globalAlpha = Math.max(0, a);
      ctx.translate(W / 2, H * 0.28);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const fs = Math.min(44, W * 0.07);
      ctx.font = `900 ${fs}px Orbitron, system-ui, sans-serif`;
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(8,6,25,0.85)';
      ctx.strokeText('WAVE CLEARED!', 0, 0);
      ctx.fillStyle = '#a1ad6d';
      ctx.fillText('WAVE CLEARED!', 0, 0);
      ctx.font = `800 ${Math.min(22, W * 0.04)}px Orbitron, system-ui, sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeText(`+${this.clearBonus} BONUS · +15 HULL`, 0, fs * 0.9);
      ctx.fillStyle = '#e5b65e';
      ctx.fillText(`+${this.clearBonus} BONUS · +15 HULL`, 0, fs * 0.9);
      ctx.restore();
    }

    // vignette + damage/death tint
    if (this.vign) { ctx.fillStyle = this.vign; ctx.fillRect(-30, -30, W + 60, H + 60); }
    let tint = 0;
    if (!this.dead) tint = Math.max(0, p.flash) * 0.9;
    else tint = 0.35 * (1 - Math.max(0, this.deathT) / 1.3);
    if (tint > 0) {
      ctx.fillStyle = `rgba(255,40,90,${Math.min(0.35, tint * 0.35)})`;
      ctx.fillRect(-30, -30, W + 60, H + 60);
    }
    ctx.globalAlpha = 1;
  }

  // ----- input -----
  private onKeyDown = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null;
    if (t && (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement)) return;
    const code = e.code;
    if (MOVE_CODES.includes(code)) e.preventDefault();
    if (!e.repeat) this.keys.add(code);

    if (code === 'KeyP' || code === 'Escape') {
      if (e.repeat) return;
      if (this.phase === 'playing') this.pause();
      else if (this.phase === 'paused') this.resume();
      return;
    }
    // Let focused buttons handle their own Enter/Space activation.
    if (t && t.tagName === 'BUTTON' && (code === 'Enter' || code === 'Space')) return;
    if (e.repeat) return;
    if (this.phase === 'menu' && (code === 'Enter' || code === 'Space')) { e.preventDefault(); this.start(); }
    else if (this.phase === 'over' && (code === 'KeyR' || code === 'Enter' || code === 'Space')) { e.preventDefault(); this.start(); }
    else if (this.phase === 'paused' && code === 'KeyR') { this.start(); }
    else if (this.phase === 'levelup') {
      const map: Record<string, number> = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 };
      if (code in map) this.choose(map[code]);
    }
  };

  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.code); };
  private onBlur = () => { this.keys.clear(); this.pause(); };
  private onVis = () => { if (document.hidden) this.pause(); };

  private onPD = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') return;
    ensureAudio();
    if (this.phase !== 'playing' || this.dead) return;
    this.joy = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  };
  private onPM = (e: PointerEvent) => {
    if (this.joy && e.pointerId === this.joy.id) { this.joy.x = e.clientX; this.joy.y = e.clientY; }
  };
  private onPU = (e: PointerEvent) => {
    if (this.joy && e.pointerId === this.joy.id) this.joy = null;
  };
}
