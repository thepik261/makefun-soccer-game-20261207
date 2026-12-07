// boot.js — Senja Cup's front door: it wires the modules together, runs the
// game loop, turns key presses into passes and shots, and paints the HUD,
// the banners and the menu / full-time screens over the pitch.

import { PITCH, makeCrowd, drawSkyAndStands, drawPitch, drawScoreboard, roundRect } from './pitch.js';
import { updateBall, drawBall, kickBall } from './ball.js';
import {
  TEAMS, updateControlled, updateTeammateAI, updateOpponentAI,
  updateHomeGoalkeeper, pickControlled, tryTackles, tryPickup, drawPlayer,
} from './players.js';
import {
  makeMatch, startMatch, formatClock, phaseLabel,
  updateMatch, stageScene,
} from './match.js';
import { makeAudio, playKick, playPass, playWhistle, playClick, playGoal, isCheering } from './audio.js';
import { makeInput, attachInput, consumeClick } from './input.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const match = makeMatch();
const crowd = makeCrowd();
const audio = makeAudio();
const input = makeInput();
attachInput(input, canvas);

const params = new URLSearchParams(window.location.search);
const scene = params.get('scene');
if (scene) stageScene(match, scene);

let lastTime = performance.now();
let bannerPop = 0;

function passBall() {
  const carrier = match.ball.owner;
  if (!carrier || carrier.team !== 'home' || match.phase !== 'play') return;
  // Best receiver: ahead of the carrier, in the direction the player faces
  // or is moving, and making forward progress toward the Pantai goal.
  let best = null;
  let bestScore = -Infinity;
  for (const mate of match.home) {
    if (mate === carrier) continue;
    const dx = mate.x - carrier.x;
    const dy = mate.y - carrier.y;
    const d = Math.hypot(dx, dy);
    if (d < 20 || d > 520) continue;
    const align = (dx * Math.cos(carrier.facing) + dy * Math.sin(carrier.facing)) / d;
    const forward = dx * TEAMS.home.attackDir;
    const score = align * 1.4 + forward / 400 - d / 900;
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  if (!best) return;
  // Lead the receiver: the pass travels to where they will be.
  const lead = 0.28;
  const tx = best.x + best.vx * lead;
  const ty = best.y + best.vy * lead;
  kickBall(match.ball, tx, ty, 600, 50);
  match.ball.lastTouch = carrier;
  playPass(audio);
  // The tracer line and the receiver ring show where the pass is going.
  match.passTracer = { x1: carrier.x, y1: carrier.y, x2: tx, y2: ty, t: 0.45, max: 0.45 };
  // Control follows the pass once the receiver takes it.
  match.passTarget = best;
}

// A charged shot: the longer Shift is held, the harder and higher the ball
// flies. Power 520–1040, lift 100–400.
function shootBall(charge) {
  const carrier = match.ball.owner;
  if (!carrier || carrier.team !== 'home' || match.phase !== 'play') return;
  const goalY = PITCH.centerY + (carrier.y - PITCH.centerY) * 0.45;
  const dist = Math.hypot(PITCH.right - carrier.x, goalY - carrier.y);
  const power = Math.min(1040, 520 + dist * 0.4 + charge * 420);
  const lift = 100 + charge * 300;
  kickBall(match.ball, PITCH.right + 10, goalY, power, lift);
  match.ball.lastTouch = carrier;
  match.shotCharge = 0;
  match.chargingPlayer = null;
  playKick(audio);
}

function handleClick(click) {
  if (!click) return;
  if (match.phase === 'menu') {
    playClick(audio);
    playWhistle(audio, false);
    startMatch(match);
    return;
  }
  if (match.phase === 'fulltime') {
    playClick(audio);
    startMatch(match);
    return;
  }
  if (match.phase !== 'play') return;
  // Click a teammate to switch control to them.
  let best = null;
  let bestD = 70;
  for (const p of match.home) {
    if (p.role === 'GK') continue;
    const d = Math.hypot(p.x - click.x, p.y - click.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (best && best !== match.controlled) {
    match.controlled = best;
    playClick(audio);
  }
}

function goalKickReset() {
  // Ball ran behind a goal outside the mouth: a goal kick for that side.
  const ball = match.ball;
  const leftSide = ball.x < PITCH.centerX;
  const gk = (leftSide ? match.home : match.away).find((p) => p.role === 'GK');
  ball.owner = gk;
  ball.lastTouch = gk;
  ball.x = gk.x + (leftSide ? 30 : -30);
  ball.y = gk.y;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.trail.length = 0;
  if (gk.team === 'home') match.controlled = pickControlled(match.home, ball);
}

function update(dt) {
  const ball = match.ball;

  if (match.phase === 'menu' || match.phase === 'fulltime') {
    input.passPressed = false;
    input.shootHeld = false;
    input.shootReleased = false;
    match.shotCharge = 0;
    match.chargingPlayer = null;
    if (input.anyKey) {
      input.anyKey = false;
      playClick(audio);
      if (match.phase === 'menu') playWhistle(audio, false);
      startMatch(match);
    }
    handleClick(consumeClick(input));
    return;
  }

  // Goal celebration: the ball rolls on, everyone watches.
  if (match.phase === 'goal') {
    updateBall(ball, dt);
    updateMatch(match, dt, null);
    return;
  }

  // --- play phase ---
  input.anyKey = false; // never let a stale key restart the match at full time
  if (input.passPressed) { input.passPressed = false; passBall(); }
  // Charged shot: hold Shift to build power, release to shoot. The release
  // is handled before the reset below, or the charge would read 0. A staged
  // charge (screenshot scenes) is left alone until it is shot or the
  // carrier changes — it is not cleared just because Shift is up.
  const carrier = match.ball.owner;
  if (input.shootReleased) {
    input.shootReleased = false;
    shootBall(match.shotCharge);
  } else if (input.shootHeld && carrier && carrier.team === 'home' && match.phase === 'play') {
    match.shotCharge = Math.min(1, match.shotCharge + dt / 0.9);
    match.chargingPlayer = carrier;
  } else if (carrier && match.chargingPlayer && match.chargingPlayer !== carrier) {
    match.shotCharge = 0;
    match.chargingPlayer = null;
  }
  handleClick(consumeClick(input));

  const controlled = match.controlled;
  updateControlled(controlled, input, dt);

  for (const p of match.home) {
    if (p === controlled) continue;
    if (p === ball.owner) continue; // the carrier dribbles in place
    if (p.role === 'GK') updateHomeGoalkeeper(p, ball, match.home, dt);
    else updateTeammateAI(p, ball, ball.owner && ball.owner.team === 'home', dt);
  }
  for (const p of match.away) {
    updateOpponentAI(p, ball, match.away, dt);
  }

  updateBall(ball, dt);

  // Opponents shoot when they carry the ball into range — but only from
  // close in, and not every heartbeat, so goals have to be earned.
  const oppCarrier = ball.owner;
  if (oppCarrier && oppCarrier.team === 'away' && oppCarrier.role !== 'GK') {
    const dist = Math.hypot(PITCH.left - oppCarrier.x, PITCH.centerY - oppCarrier.y);
    if (dist < 230 && Math.random() < dt * 0.55) {
      kickBall(ball, PITCH.left - 10, PITCH.centerY + (oppCarrier.y - PITCH.centerY) * 0.4, 700, 260);
      ball.lastTouch = oppCarrier;
      playKick(audio);
    } else if (dist < 420 && Math.random() < dt * 0.5) {
      // Or slip a pass to a teammate further up.
      const mates = match.away.filter((m) => m !== oppCarrier && m.role !== 'GK');
      const mate = mates[Math.floor(Math.random() * mates.length)];
      kickBall(ball, mate.x, mate.y, 520, 40);
      ball.lastTouch = oppCarrier;
      playPass(audio);
    }
  }

  const tackler = tryTackles([...match.home, ...match.away], ball, dt);
  if (tackler) {
    playKick(audio);
    if (tackler.team === 'home') match.controlled = tackler;
    else match.controlled = pickControlled(match.home, ball);
  }
  const picker = tryPickup([...match.home, ...match.away], ball);
  if (picker) {
    if (picker.team === 'home' && match.passTarget === picker) {
      match.controlled = picker;
      match.passTarget = null;
    } else if (picker.team === 'away') {
      match.controlled = pickControlled(match.home, ball);
    }
  }

  // Ball behind a goal but outside the mouth: goal kick.
  if ((ball.x < PITCH.left - 6 || ball.x > PITCH.right + 6) &&
      (ball.y < PITCH.goalTop || ball.y > PITCH.goalBottom)) {
    goalKickReset();
  }

  const event = updateMatch(match, dt, (scorer) => {
    playGoal(audio);
    bannerPop = 0;
  });
  if (event === 'fulltime') playWhistle(audio, true);
}

function drawStaminaBar() {
  const p = match.controlled;
  if (!p || match.phase === 'menu') return;
  const x = 16;
  const y = 662;
  const frac = p.stamina / 100;
  const tired = frac < 0.25;
  const flash = tired && Math.floor(performance.now() / 300) % 2 === 0;
  ctx.fillStyle = 'rgba(12,8,28,0.85)';
  roundRect(ctx, x, y, 270, 46, 9);
  ctx.fill();
  if (flash) {
    ctx.strokeStyle = '#ff6b5e';
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, 270, 46, 9);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${p.name}  ·  STAMINA`, x + 12, y + 13);
  ctx.fillStyle = '#3a2b5e';
  roundRect(ctx, x + 12, y + 26, 246, 10, 5);
  ctx.fill();
  ctx.fillStyle = frac > 0.5 ? '#7ee787' : frac > 0.25 ? '#ffd84d' : '#ff6b5e';
  if (frac > 0.01) {
    roundRect(ctx, x + 12, y + 26, 246 * frac, 10, 5);
    ctx.fill();
  }
  ctx.fillStyle = tired ? '#ff9d94' : '#cbb8f5';
  ctx.font = '12px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(tired ? 'TIRED — ease off sprint to recover' : 'hold X to sprint — sprinting drains stamina', x + 282, y + 31);
}

// The pass tracer: a fading dashed line from passer to receiver, with a
// pulsing ring on the teammate the pass is travelling to.
function drawPassTracer() {
  const t = match.passTracer;
  if (t) {
    const alpha = Math.max(0, t.t / t.max);
    ctx.save();
    ctx.strokeStyle = `rgba(255, 225, 77, ${(0.9 * alpha).toFixed(2)})`;
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(t.x1, t.y1);
    ctx.lineTo(t.x2, t.y2);
    ctx.stroke();
    ctx.restore();
  }
  const target = match.passTarget;
  if (target && !match.ball.owner) {
    const pulse = 1 + 0.12 * Math.sin(performance.now() / 90);
    ctx.strokeStyle = '#ffe14d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(target.x, target.y, 30 * pulse, 0, Math.PI * 2);
    ctx.stroke();
  }
}

// The charged-shot power meter above the shooter, green to red.
function drawShotMeter() {
  const p = match.chargingPlayer;
  if (!p || match.shotCharge <= 0) return;
  const c = match.shotCharge;
  const w = 84;
  const x = p.x - w / 2;
  const y = p.y - 80; // above the name tag, so the two never overlap
  ctx.fillStyle = 'rgba(12,8,28,0.85)';
  roundRect(ctx, x - 4, y - 4, w + 8, 20, 6);
  ctx.fill();
  ctx.fillStyle = '#3a2b5e';
  roundRect(ctx, x, y, w, 12, 4);
  ctx.fill();
  ctx.fillStyle = c < 0.5 ? '#7ee787' : c < 0.8 ? '#ffd84d' : '#ff6b5e';
  roundRect(ctx, x, y, w * c, 12, 4);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SHOT', x + w / 2, y + 6);
}

// Confetti pieces from a goal celebration.
function drawConfetti() {
  for (const c of match.confetti) {
    ctx.globalAlpha = Math.max(0, Math.min(1, c.life));
    ctx.fillStyle = c.color;
    ctx.fillRect(c.x - c.size / 2, c.y - c.size / 2, c.size, c.size * 0.6);
  }
  ctx.globalAlpha = 1;
}

// The big centre banner at kickoff.
function drawKickoffBanner() {
  if (!match.banner || match.bannerTimer <= 0) return;
  const alpha = Math.min(1, match.bannerTimer);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(12,8,28,0.8)';
  roundRect(ctx, 440, 170, 400, 76, 14);
  ctx.fill();
  ctx.strokeStyle = '#ffb347';
  ctx.lineWidth = 3;
  roundRect(ctx, 440, 170, 400, 76, 14);
  ctx.stroke();
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 44px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(match.banner, 640, 196);
  ctx.fillStyle = '#ffffff';
  ctx.font = '18px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('SENJA FC  vs  PANTAI FC', 640, 230);
  ctx.restore();
}

// The match-events ticker, bottom right: the last three moments.
function drawEventsTicker() {
  if (match.phase === 'menu' || match.events.length === 0) return;
  const lines = match.events.slice(-3);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.font = '13px "Trebuchet MS", Verdana, sans-serif';
  const w = 340;
  const h = lines.length * 20 + 12;
  const x = 1280 - w - 14;
  const y = 720 - h - 12;
  ctx.fillStyle = 'rgba(12,8,28,0.7)';
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.fillStyle = '#e8e0ff';
  lines.forEach((line, i) => {
    ctx.fillText(line, x + w - 12, y + 16 + i * 20);
  });
  ctx.textAlign = 'center';
}

function drawBanner() {
  if (match.phase !== 'goal') return;
  bannerPop = Math.min(1, bannerPop + 0.08);
  const scale = 0.6 + 0.4 * bannerPop;
  ctx.save();
  ctx.translate(640, 300);
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(12,8,28,0.82)';
  roundRect(ctx, -260, -58, 520, 116, 18);
  ctx.fill();
  ctx.strokeStyle = '#ffd84d';
  ctx.lineWidth = 4;
  roundRect(ctx, -260, -58, 520, 116, 18);
  ctx.stroke();
  ctx.fillStyle = '#ffd84d';
  ctx.font = 'bold 64px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOAL!', 0, -10);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(match.message, 0, 34);
  ctx.restore();
}

function drawMenu() {
  ctx.fillStyle = 'rgba(16,8,34,0.72)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 84px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('SENJA CUP', 640, 250);
  ctx.fillStyle = '#ffffff';
  ctx.font = '28px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('Twilight street football — Senja FC vs Pantai FC', 640, 318);
  ctx.fillStyle = '#cbb8f5';
  ctx.font = '20px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('5-a-side  ·  3-minute match  ·  first to outscore the neighbours wins the street', 640, 356);
  const blink = Math.floor(performance.now() / 500) % 2 === 0;
  if (blink) {
    ctx.fillStyle = '#ffe14d';
    ctx.font = 'bold 24px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('CLICK OR PRESS ANY KEY TO KICK OFF', 640, 440);
  }
  ctx.fillStyle = '#e8e0ff';
  ctx.font = '18px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('WASD / arrows move   ·   SPACE pass   ·   hold SHIFT to charge, release to shoot   ·   X sprint   ·   click a teammate to switch', 640, 500);
}

function drawFulltime() {
  ctx.fillStyle = 'rgba(16,8,34,0.78)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const home = match.homeScore;
  const away = match.awayScore;
  const result = home > away ? 'SENJA FC WIN THE STREET!' : home < away ? 'PANTAI FC TAKE IT' : 'A DRAW UNDER THE LIGHTS';
  ctx.fillStyle = '#ffd84d';
  ctx.font = 'bold 56px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('FULL TIME', 640, 240);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(`SENJA ${home} — ${away} PANTAI`, 640, 320);
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 28px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(result, 640, 380);
  // The match story: every goal and the kickoff, as the ticker saw it.
  ctx.fillStyle = '#e8e0ff';
  ctx.font = '18px "Trebuchet MS", Verdana, sans-serif';
  const lines = match.events.slice(0, 5);
  lines.forEach((line, i) => {
    ctx.fillText(line, 640, 424 + i * 26);
  });
  const blink = Math.floor(performance.now() / 500) % 2 === 0;
  if (blink) {
    ctx.fillStyle = '#ffe14d';
    ctx.font = 'bold 22px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('PRESS R OR CLICK TO PLAY AGAIN', 640, 424 + lines.length * 26 + 18);
  }
}

function draw() {
  const now = performance.now();
  const celebrating = match.phase === 'goal' || isCheering(audio);
  drawSkyAndStands(ctx, crowd, now, celebrating);
  drawPitch(ctx);

  for (const p of match.away) drawPlayer(ctx, p, false, now);
  for (const p of match.home) drawPlayer(ctx, p, p === match.controlled && match.phase === 'play', now);
  drawPassTracer();
  drawBall(ctx, match.ball);
  drawShotMeter();
  drawConfetti();

  drawScoreboard(ctx, match.homeScore, match.awayScore, formatClock(match.clock), phaseLabel(match));
  drawStaminaBar();
  drawEventsTicker();
  drawKickoffBanner();
  drawBanner();
  if (match.phase === 'menu') drawMenu();
  if (match.phase === 'fulltime') drawFulltime();
}

function frame(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.033);
  lastTime = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}

// A small handle for automated play-testing; the game itself never uses it.
window.__senja = { match, input };

requestAnimationFrame(frame);
