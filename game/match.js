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

// Advance the clock and the goal-celebration timer. Returns 'goal' with the
// scoring side when a goal happens, 'fulltime' when the clock runs out.
export function updateMatch(match, dt, onGoal) {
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
    match.message = scorer === 'home' ? 'GOAL! SENJA FC!' : 'GOAL! PANTAI FC!';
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
    match.message = 'GOAL! SENJA FC!';
    // The ball has just crossed the right goal line.
    match.ball.owner = null;
    match.ball.x = PITCH.right + 16;
    match.ball.y = 352;
    match.ball.vx = 40;
    match.ball.vy = 0;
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
    match.controlled = fw;
  } else {
    // kickoff: the cover shot — the match just kicked off, full pitch,
    // both teams in formation, scoreboard 0-0, clock 03:00.
    startMatch(match);
    match.clock = MATCH_SECONDS;
  }
}
