// ball.js — the ball: its ground position, its height when a shot rises,
// friction, bounces off posts and the touchline, and the motion trail that
// makes it read at speed.

import { PITCH } from './pitch.js';

export function makeBall() {
  return {
    x: PITCH.centerX,
    y: PITCH.centerY,
    z: 0,          // height above the grass, in pixels
    vz: 0,         // vertical speed
    vx: 0,
    vy: 0,
    trail: [],     // recent {x, y} samples for the motion trail
    owner: null,   // player currently dribbling it, or null when loose
    lastTouch: null,
  };
}

export function resetBall(ball, x, y) {
  ball.x = x;
  ball.y = y;
  ball.z = 0;
  ball.vz = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.trail.length = 0;
  ball.owner = null;
  ball.lastTouch = null;
}

// Kick the ball toward (tx, ty) with ground speed `speed` and an optional
// rising arc (`lift` sets the starting vertical speed).
export function kickBall(ball, tx, ty, speed, lift) {
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = lift || 0;
  ball.owner = null;
}

export function updateBall(ball, dt) {
  ball.trail.push({ x: ball.x, y: ball.y });
  if (ball.trail.length > 18) ball.trail.shift();

  if (ball.owner) {
    // Dribbling: the ball sits a step ahead of its owner.
    const o = ball.owner;
    ball.x = o.x + Math.cos(o.facing) * 20;
    ball.y = o.y + Math.sin(o.facing) * 20;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    return;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // The net catches the ball: it stops just inside the goal.
  if (ball.y > PITCH.goalTop && ball.y < PITCH.goalBottom) {
    if (ball.x < PITCH.left - 22) { ball.x = PITCH.left - 22; ball.vx = 0; }
    if (ball.x > PITCH.right + 22) { ball.x = PITCH.right + 22; ball.vx = 0; }
  }

  // Height arc: gravity pulls a rising shot back down.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 1400 * dt;
    if (ball.z <= 0) { ball.z = 0; ball.vz = 0; }
  }

  // Grass friction: a hard-hit ball keeps its pace, a slow one dies quickly.
  const speedNow = Math.hypot(ball.vx, ball.vy);
  const drag = speedNow > 400 ? Math.pow(0.55, dt) : Math.pow(0.35, dt);
  ball.vx *= drag;
  ball.vy *= drag;
  if (Math.hypot(ball.vx, ball.vy) < 6) { ball.vx = 0; ball.vy = 0; }

  // Bounce off the touchlines (top/bottom) and the goal posts.
  if (ball.y < PITCH.top + 8) { ball.y = PITCH.top + 8; ball.vy = Math.abs(ball.vy) * 0.6; }
  if (ball.y > PITCH.bottom - 8) { ball.y = PITCH.bottom - 8; ball.vy = -Math.abs(ball.vy) * 0.6; }
  for (const postY of [PITCH.goalTop, PITCH.goalBottom]) {
    for (const postX of [PITCH.left, PITCH.right]) {
      const dx = ball.x - postX;
      const dy = ball.y - postY;
      const d = Math.hypot(dx, dy);
      if (d < 14 && d > 0.01) {
        const nx = dx / d;
        const ny = dy / d;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx;
          ball.vy -= 2 * dot * ny;
          ball.vx *= 0.7;
          ball.vy *= 0.7;
        }
        ball.x = postX + nx * 14;
        ball.y = postY + ny * 14;
      }
    }
  }
}

// True while the ball has fully crossed a goal line inside the mouth.
export function ballCrossedLine(ball) {
  if (ball.x < PITCH.left - 6 && ball.y > PITCH.goalTop && ball.y < PITCH.goalBottom) return 'left';
  if (ball.x > PITCH.right + 6 && ball.y > PITCH.goalTop && ball.y < PITCH.goalBottom) return 'right';
  return null;
}

export function drawBall(ctx, ball) {
  // Trail: fading white ghosts behind a fast ball.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 180 && ball.trail.length > 2) {
    for (let i = 0; i < ball.trail.length; i++) {
      const t = ball.trail[i];
      const a = (i / ball.trail.length) * 0.35;
      ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y - ball.z * 0.4, 9 * (0.4 + 0.6 * (i / ball.trail.length)), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Shadow on the grass, shrinking as the ball rises.
  const shrink = 1 - Math.min(ball.z / 220, 0.55);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 5, 12 * shrink, 5 * shrink, 0, 0, Math.PI * 2);
  ctx.fill();

  // The ball itself, lifted by its height — and a little bigger, so it
  // reads at speed and at a glance.
  const bx = ball.x;
  const by = ball.y - ball.z;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(bx, by, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Classic pentagon patches, so it reads as a football at any speed.
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(bx, by, 4, 0, Math.PI * 2);
  ctx.fill();
  for (const a of [0.3, 2.1, 3.9]) {
    ctx.beginPath();
    ctx.arc(bx + Math.cos(a) * 7.8, by + Math.sin(a) * 7.8, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}
