// match.js — the match itself: its phases, the three-minute clock, the
// score, kickoffs after goals, the goal celebration and the full-time
// whistle with its result screen.

import { PITCH } from './pitch.js';
import { makeBall, resetBall, ballCrossedLine } from './ball.js';
import { makeTeam, pickControlled } from './players.js';

export const MATCH_SECONDS = 180;

export function makeMatch() {
  const match = {
    phase: 'menu', // menu | play | goal | fulltime
    homeScore: 0,
    awayScore: 0,
    clock: MATCH_SECONDS,
    goalTimer: 0,
    lastScorer: null,
    message: '',
    messageTimer: 0,
    events: [],    // match-events ticker lines, newest last
    confetti: [],  // celebration particles, {x, y, vx, vy, color, life}
    banner: '',    // big centre banner text, e.g. KICK OFF
    bannerTimer: 0,
    shotCharge: 0, // 0..1 while the human charges a shot
    chargingPlayer: null,
    passTracer: null, // {x1, y1, x2, y2, t, max} fading pass line
    passTarget: null, // teammate the last pass is travelling to
    ball: makeBall(),
    home: makeTeam('home', true),
    away: makeTeam('away', false),
    controlled: null,
  };
  resetPositions(match);
  match.controlled = pickControlled(match.home, match.ball);
  return match;
}

export function resetPositions(match) {
  const { ball, home, away } = match;
  const all = [...home, ...away];
  for (const p of all) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.stamina = 100;
    p.tackleCooldown = 0;
    p.facing = p.team === 'home' ? 0 : Math.PI;
  }
  resetBall(ball, PITCH.centerX, PITCH.centerY);
}

export function kickoff(match, concedingSide) {
  resetPositions(match);
  match.phase = 'play';
  match.passTracer = null;
  match.passTarget = null;
  match.shotCharge = 0;
  match.chargingPlayer = null;
  match.banner = 'KICK OFF';
  match.bannerTimer = 1.4;
  // The team that conceded kicks off: their forward takes the ball.
  const kickoffTeam = concedingSide === 'home' ? match.home : match.away;
  const forward = kickoffTeam.find((p) => p.role === 'FW');
  match.ball.x = PITCH.centerX;
  match.ball.y = PITCH.centerY;
  match.ball.owner = forward;
  match.ball.lastTouch = forward;
  forward.x = PITCH.centerX - (kickoffTeam === match.home ? 24 : -24);
  forward.y = PITCH.centerY;
  match.controlled = pickControlled(match.home, match.ball);
}

export function startMatch(match) {
  match.homeScore = 0;
  match.awayScore = 0;
  match.clock = MATCH_SECONDS;
  match.lastScorer = null;
  match.message = '';
  match.events = ['00:00  KICK OFF — SENJA CUP FINAL'];
  match.confetti = [];
  kickoff(match, 'away');
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function phaseLabel(match) {
  if (match.phase === 'menu') return 'KICK OFF';
  if (match.phase === 'goal') return 'GOAL!';
  if (match.phase === 'fulltime') return 'FULL TIME';
  if (match.clock <= 30) return 'FINAL MINUTES';
  return '1ST HALF';
}

const CONFETTI_COLORS = ['#ffd84d', '#ff7a1a', '#2dd4bf', '#ffffff', '#ff6b9d', '#7ee787'];

export function spawnConfetti(match, x, y, count) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 120 + Math.random() * 320;
    match.confetti.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 160,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      life: 1.6 + Math.random() * 0.8,
      size: 3 + Math.random() * 4,
    });
  }
  if (match.confetti.length > 240) match.confetti.splice(0, match.confetti.length - 240);
}

export function updateConfetti(match, dt) {
  for (const c of match.confetti) {
    c.vy += 520 * dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.life -= dt;
  }
  match.confetti = match.confetti.filter((c) => c.life > 0 && c.y < 730);
}

// Advance the clock and the goal-celebration timer. Returns 'goal' with the
// scoring side when a goal happens, 'fulltime' when the clock runs out.
export function updateMatch(match, dt, onGoal) {
  if (match.bannerTimer > 0) match.bannerTimer -= dt;
  // The pass tracer stays up while the pass travels, then fades fast.
  if (match.passTracer) {
    const travelling = !match.ball.owner && Math.hypot(match.ball.vx, match.ball.vy) > 120;
    if (!travelling) {
      match.passTracer.t -= dt;
      if (match.passTracer.t <= 0) match.passTracer = null;
    }
  }
  updateConfetti(match, dt);
  if (match.phase === 'goal') {
    match.goalTimer -= dt;
    if (match.goalTimer <= 0) {
      kickoff(match, match.lastScorer === 'home' ? 'away' : 'home');
    }
    return null;
  }
  if (match.phase !== 'play') return null;

  match.clock -= dt;
  if (match.clock <= 0) {
    match.clock = 0;
    match.phase = 'fulltime';
    match.ball.owner = null;
    match.events.push(`FULL TIME — SENJA ${match.homeScore} — ${match.awayScore} PANTAI`);
    return 'fulltime';
  }

  const crossed = ballCrossedLine(match.ball);
  if (crossed) {
    const scorer = crossed === 'right' ? 'home' : 'away';
    if (scorer === 'home') match.homeScore += 1;
    else match.awayScore += 1;
    match.lastScorer = scorer;
    match.phase = 'goal';
    match.goalTimer = 2.6;
    const scorerName = (match.ball.lastTouch && match.ball.lastTouch.name) || 'Fajar';
    const teamName = scorer === 'home' ? 'SENJA FC' : 'PANTAI FC';
    match.message = `GOAL! ${scorerName} scores for ${teamName}!`;
    match.events.push(`${formatClock(match.clock)}  GOAL — ${scorerName} (${scorer === 'home' ? 'SENJA' : 'PANTAI'})`);
    spawnConfetti(match, match.ball.x, match.ball.y, 90);
    if (onGoal) onGoal(scorer);
    return 'goal';
  }
  return null;
}

// --- Screenshot staging -------------------------------------------------
// ?scene=kickoff|play|goal arranges a fixed, readable moment for the
// screenshots. Every staged moment is a state real play reaches.

export function stageScene(match, scene) {
  if (scene === 'play') {
    startMatch(match);
    match.clock = 107; // 01:47 left
    // An attacking move: Senja's midfielder has just released a pass.
    const mf = match.home.find((p) => p.role === 'MF');
    const fw = match.home.find((p) => p.role === 'FW');
    mf.x = 760; mf.y = 300; mf.facing = 0.5;
    fw.x = 980; fw.y = 330; fw.facing = 0;
    fw.makingRun = true;
    const df = match.away.find((p) => p.role === 'DF');
    df.x = 900; df.y = 380;
    match.ball.owner = null;
    match.ball.x = 850;
    match.ball.y = 312;
    match.ball.vx = 620;
    match.ball.vy = 34;
    match.ball.trail = [
      { x: 700, y: 296 }, { x: 730, y: 299 }, { x: 760, y: 302 },
      { x: 790, y: 305 }, { x: 820, y: 309 },
    ];
    // The pass tracer and its highlighted receiver, as the game draws them.
    match.passTracer = { x1: 760, y1: 300, x2: 980, y2: 330, t: 0.45, max: 0.45 };
    match.passTarget = fw;
    // The forward is winding up a charged shot: the power meter shows.
    match.shotCharge = 0.72;
    match.chargingPlayer = fw;
    match.banner = '';
    match.bannerTimer = 0;
    match.controlled = fw;
    fw.stamina = 62;
    match.phase = 'play';
  } else if (scene === 'goal') {
    startMatch(match);
    match.clock = 132; // 02:12 left
    match.homeScore = 1;
    match.awayScore = 0;
    match.lastScorer = 'home';
    match.phase = 'goal';
    match.goalTimer = 2.6;
    match.message = 'GOAL! Fajar scores for SENJA FC!';
    match.events.push('02:12  GOAL — Fajar (SENJA)');
    // The ball has just crossed the right goal line.
    match.ball.owner = null;
    match.ball.x = PITCH.right + 16;
    match.ball.y = 352;
    match.ball.vx = 40;
    match.ball.vy = 0;
    match.ball.lastTouch = match.home.find((p) => p.role === 'FW');
    match.ball.trail = [
      { x: PITCH.right - 150, y: 340 }, { x: PITCH.right - 110, y: 344 },
      { x: PITCH.right - 70, y: 347 }, { x: PITCH.right - 30, y: 350 },
    ];
    const fw = match.home.find((p) => p.role === 'FW');
    fw.x = PITCH.right - 120;
    fw.y = 420;
    fw.facing = 0;
    const gk = match.away.find((p) => p.role === 'GK');
    gk.x = PITCH.right - 60;
    gk.y = 300;
    gk.diving = 0.5;
    gk.facing = Math.PI / 2;
    spawnConfetti(match, PITCH.right, 352, 90);
    match.banner = '';
    match.bannerTimer = 0;
    match.controlled = fw;
  } else if (scene === 'fulltime') {
    startMatch(match);
    match.clock = 0;
    match.homeScore = 2;
    match.awayScore = 1;
    match.lastScorer = 'home';
    match.phase = 'fulltime';
    match.ball.owner = null;
    match.ball.x = PITCH.centerX;
    match.ball.y = PITCH.centerY;
    match.events = [
      '00:00  KICK OFF — SENJA CUP FINAL',
      '01:48  GOAL — Fajar (SENJA)',
      '00:52  GOAL — Agus (SENJA)',
      '00:21  GOAL — Made (PANTAI)',
      'FULL TIME — SENJA 2 — 1 PANTAI',
    ];
    match.banner = '';
    match.bannerTimer = 0;
  } else {
    // kickoff: the cover shot — the match just kicked off, full pitch,
    // both teams in formation, scoreboard 0-0, clock 03:00.
    startMatch(match);
    match.clock = MATCH_SECONDS;
  }
}
