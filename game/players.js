// players.js — the two teams: Senja FC in orange, Pantai FC in teal.
// Movement, stamina, tackling, and the simple brains that make teammates
// hold a shape, opponents press the ball, and goalkeepers guard the line.

import { PITCH } from './pitch.js';
import { kickBall } from './ball.js';

export const TEAMS = {
  home: { name: 'SENJA', color: '#ff7a1a', dark: '#c85a08', attackDir: 1 },
  away: { name: 'PANTAI', color: '#0fa3a3', dark: '#076b6b', attackDir: -1 },
};

// Home spots for a 5-a-side shape: goalkeeper, two defenders, a midfielder,
// a forward. Spots are fractions of the pitch; the away team mirrors them.
const SHAPE = [
  { fx: 0.06, fy: 0.50, role: 'GK' },
  { fx: 0.26, fy: 0.28, role: 'DF' },
  { fx: 0.26, fy: 0.72, role: 'DF' },
  { fx: 0.48, fy: 0.50, role: 'MF' },
  { fx: 0.68, fy: 0.50, role: 'FW' },
];

const NAMES_HOME = ['Bimo', 'Raka', 'Dimas', 'Fajar', 'Agus'];
const NAMES_AWAY = ['Made', 'Putu', 'Kadek', 'Nyoman', 'Komang'];

export function makeTeam(side, isHome) {
  const team = TEAMS[side];
  return SHAPE.map((spot, i) => {
    const fx = isHome ? spot.fx : 1 - spot.fx;
    return {
      team: side,
      role: spot.role,
      name: isHome ? NAMES_HOME[i] : NAMES_AWAY[i],
      number: i + 1,
      x: PITCH.left + fx * (PITCH.right - PITCH.left),
      y: PITCH.top + spot.fy * (PITCH.bottom - PITCH.top),
      homeX: PITCH.left + fx * (PITCH.right - PITCH.left),
      homeY: PITCH.top + spot.fy * (PITCH.bottom - PITCH.top),
      vx: 0,
      vy: 0,
      facing: isHome ? 0 : Math.PI,
      speed: spot.role === 'FW' ? 218 : spot.role === 'GK' ? 190 : 205,
      stamina: 100,
      sprinting: false,
      tackleCooldown: 0,
      pressTarget: null,
      diving: 0,      // seconds left of a goalkeeper dive, 0 when not diving
      makingRun: false, // off-the-ball run toward the opponent goal
    };
  });
}

function clampToPitch(p) {
  p.x = Math.max(PITCH.left + 12, Math.min(PITCH.right - 12, p.x));
  p.y = Math.max(PITCH.top + 12, Math.min(PITCH.bottom - 12, p.y));
}

function moveToward(p, tx, ty, speed, dt, sprint) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) { p.vx = 0; p.vy = 0; return; }
  const mult = sprint && p.stamina > 0 ? 1.45 : 1;
  p.vx = (dx / d) * speed * mult;
  p.vy = (dy / d) * speed * mult;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.facing = Math.atan2(dy, dx);
  p.sprinting = sprint && p.stamina > 0 && d > 30;
  if (p.sprinting) p.stamina = Math.max(0, p.stamina - 26 * dt);
  else p.stamina = Math.min(100, p.stamina + 12 * dt);
  clampToPitch(p);
}

// The human's player: WASD / arrows steer, X sprints.
export function updateControlled(p, input, dt) {
  let dx = 0;
  let dy = 0;
  if (input.left) dx -= 1;
  if (input.right) dx += 1;
  if (input.up) dy -= 1;
  if (input.down) dy += 1;
  if (dx === 0 && dy === 0) {
    p.vx = 0;
    p.vy = 0;
    p.sprinting = false;
    p.stamina = Math.min(100, p.stamina + 14 * dt);
    return;
  }
  const len = Math.hypot(dx, dy);
  const sprint = input.sprint && p.stamina > 0;
  const mult = sprint ? 1.45 : 1;
  p.vx = (dx / len) * p.speed * mult;
  p.vy = (dy / len) * p.speed * mult;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.facing = Math.atan2(dy, dx);
  p.sprinting = sprint;
  if (sprint) p.stamina = Math.max(0, p.stamina - 26 * dt);
  else p.stamina = Math.min(100, p.stamina + 10 * dt);
  clampToPitch(p);
}

// A teammate without the ball: hold the shape, shifted toward the ball,
// and push up when our side has it so a pass has somewhere to go.
export function updateTeammateAI(p, ball, hasBall, dt) {
  const shift = (ball.x - PITCH.centerX) * 0.22;
  let tx = p.homeX + shift;
  let ty = p.homeY + (ball.y - PITCH.centerY) * 0.18;
  // A forward run: drift toward the opponent goal and away from the
  // carrier, so a through pass has a runner to find.
  p.makingRun = hasBall && (p.role === 'FW' || p.role === 'MF');
  if (hasBall) {
    const dir = TEAMS[p.team].attackDir;
    tx = p.homeX + shift + dir * 60;
    ty = p.homeY + (ball.y - PITCH.centerY) * 0.3;
  }
  // Never crowd the ball carrier.
  if (ball.owner && ball.owner !== p) {
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < 46) {
      tx = p.x + (p.x - ball.x);
      ty = p.y + (p.y - ball.y);
    }
  }
  moveToward(p, tx, ty, p.speed * 0.82, dt, false);
}

// An opponent: the carrier dribbles at goal; the two nearest press the
// carrier, the rest hold shape; the goalkeeper shuffles along his line
// tracking the ball, and distributes when he has it.
export function updateOpponentAI(p, ball, players, dt) {
  p.diving = Math.max(0, (p.diving || 0) - dt);
  if (p.role === 'GK') {
    if (ball.owner === p) {
      // Goal kick: distribute to a teammate up the pitch.
      const mates = players.filter((q) => q !== p && q.role !== 'GK');
      const mate = mates[Math.floor(Math.random() * mates.length)];
      if (mate) {
        kickBall(ball, mate.x + mate.vx * 0.2, mate.y + mate.vy * 0.2, 540, 40);
        ball.lastTouch = p;
      }
      return;
    }
    const goalX = p.team === 'home' ? PITCH.left + 16 : PITCH.right - 16;
    // Dive: a fast loose ball heading for our goal — rush to cut it off,
    // stretched full length toward the ball.
    const threatens = p.team === 'home' ? ball.vx < -350 : ball.vx > 350;
    if (!ball.owner && threatens && Math.abs(ball.x - goalX) < 460) {
      p.diving = Math.max(p.diving, 0.55);
      p.facing = ball.y > p.y ? Math.PI / 2 : -Math.PI / 2;
      moveToward(p, goalX, ball.y, p.speed * 1.5, dt, false);
      return;
    }
    const ty = PITCH.centerY + (ball.y - PITCH.centerY) * 0.42;
    const tx = goalX + (ball.x - goalX) * 0.06;
    moveToward(p, tx, ty, p.speed, dt, false);
    return;
  }
  if (ball.owner === p) {
    // Dribble at the goal we attack.
    const gx = p.team === 'home' ? PITCH.right : PITCH.left;
    const gy = PITCH.centerY + (ball.y - PITCH.centerY) * 0.3;
    moveToward(p, gx, gy, p.speed * 0.85, dt, false);
    return;
  }
  const carrier = ball.owner;
  const dBall = Math.hypot(p.x - ball.x, p.y - ball.y);
  const others = players.filter((q) => q.team === p.team && q.role !== 'GK');
  others.sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
  const pressing = others.slice(0, 2).includes(p);
  if (carrier && carrier.team !== p.team && pressing) {
    // Press: chase a point just beyond the ball to cut the carrier off.
    const dir = TEAMS[p.team].attackDir;
    moveToward(p, ball.x + dir * 10, ball.y, p.speed * 1.02, dt, dBall > 120);
  } else if (!carrier) {
    // Loose ball: the nearest opponent hunts it.
    if (others[0] === p) moveToward(p, ball.x, ball.y, p.speed * 1.05, dt, dBall > 120);
    else updateTeammateAI(p, ball, false, dt);
  } else {
    // Mark: sit goal-side of the shape, shifted toward the ball.
    const shift = (ball.x - PITCH.centerX) * 0.2;
    moveToward(p, p.homeX + shift, p.homeY + (ball.y - PITCH.centerY) * 0.16, p.speed * 0.8, dt, false);
  }
}

// A goalkeeper of the human side, same tracking as the away one.
export function updateHomeGoalkeeper(p, ball, teammates, dt) {
  updateOpponentAI(p, ball, teammates, dt);
}

// Who should the human control? The outfield teammate nearest the ball,
// or the carrier when we have it.
export function pickControlled(homePlayers, ball) {
  if (ball.owner && ball.owner.team === 'home') return ball.owner;
  let best = null;
  let bestD = Infinity;
  for (const p of homePlayers) {
    if (p.role === 'GK') continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best || homePlayers[0];
}

// Steal: an opponent touching the carrier wins the ball after a short
// cooldown, so pressing matters but cannot spam.
export function tryTackles(players, ball, dt) {
  if (!ball.owner) return null;
  const carrier = ball.owner;
  for (const p of players) {
    if (p.team === carrier.team) continue;
    p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
    if (p.tackleCooldown > 0) continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < 30) {
      p.tackleCooldown = 1.4;
      ball.owner = p;
      ball.lastTouch = p;
      return p;
    }
  }
  return null;
}

// Pick up a loose ball when close and slow enough.
export function tryPickup(players, ball) {
  if (ball.owner) return null;
  if (Math.hypot(ball.vx, ball.vy) > 420) return null;
  let best = null;
  let bestD = 32;
  for (const p of players) {
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (best) {
    ball.owner = best;
    ball.lastTouch = best;
  }
  return best;
}

export function drawPlayer(ctx, p, isControlled, time) {
  const team = TEAMS[p.team];
  // Ring under the controlled player, plus a stamina arc when sprinting.
  if (isControlled) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
    ctx.stroke();
    // Sprint marker: the stamina arc around the ring.
    if (p.sprinting) {
      ctx.strokeStyle = '#ffe14d';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 30, -Math.PI / 2, -Math.PI / 2 + (p.stamina / 100) * Math.PI * 2);
      ctx.stroke();
    }
  }

  // A teammate making a forward run shows a chevron above them, so a
  // through pass has a visible target before it is played.
  if (p.makingRun) {
    const dir = TEAMS[p.team].attackDir;
    ctx.fillStyle = 'rgba(255, 225, 77, 0.95)';
    ctx.beginPath();
    ctx.moveTo(p.x + dir * 14, p.y - 30);
    ctx.lineTo(p.x + dir * 4, p.y - 24);
    ctx.lineTo(p.x + dir * 4, p.y - 36);
    ctx.closePath();
    ctx.fill();
  }

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 15, 14, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Body: a kit-coloured disc with a darker band, number on top. A diving
  // goalkeeper stretches out full length toward the ball.
  const diving = p.diving > 0;
  ctx.save();
  if (diving) {
    ctx.translate(p.x, p.y);
    ctx.rotate(p.facing);
    ctx.scale(1.5, 0.8);
    ctx.translate(-p.x, -p.y);
  }
  ctx.fillStyle = team.color;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.dark;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(p.x - 17, p.y - 2, 34, 6);
  ctx.restore();

  // Head.
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath();
  ctx.arc(p.x, p.y - 5, 8, 0, Math.PI * 2);
  ctx.fill();

  // Direction tick: which way the player faces.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x + Math.cos(p.facing) * 24, p.y + Math.sin(p.facing) * 24);
  ctx.stroke();

  // Shirt number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), p.x, p.y + 1);

  // Name tag for the controlled player.
  if (isControlled) {
    ctx.fillStyle = 'rgba(12,8,28,0.85)';
    const label = `${p.name}  ·  ${p.role}`;
    ctx.font = 'bold 13px "Trebuchet MS", Verdana, sans-serif';
    const w = ctx.measureText(label).width + 14;
    ctx.beginPath();
    ctx.roundRect(p.x - w / 2, p.y - 54, w, 20, 10);
    ctx.fill();
    ctx.fillStyle = '#ffe14d';
    ctx.fillText(label, p.x, p.y - 44);
  }
  void time;
}
