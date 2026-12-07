// pitch.js — geometry of the Senja Cup pitch and everything painted on it:
// the twilight sky, the floodlit grass with its mow stripes, the marked lines,
// the two goals and the crowd that rings the ground.

export const PITCH = {
  left: 96,
  top: 104,
  right: 1184,
  bottom: 616,
  goalTop: 296,
  goalBottom: 424,
  goalDepth: 30,
  centerX: 640,
  centerY: 360,
};

export function pitchWidth() { return PITCH.right - PITCH.left; }
export function pitchHeight() { return PITCH.bottom - PITCH.top; }

// Crowd dots: one fixed crowd, seeded so every render looks the same.
function mulberry(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const CROWD_COLORS = ['#ffd9a0', '#ffb3c1', '#bfe8ff', '#fff6d8', '#e6ccff', '#ffc46b', '#9fe8c9'];

export function makeCrowd() {
  const rnd = mulberry(20261207);
  const dots = [];
  const stands = [
    { x0: 70, y0: 40, x1: 1210, y1: 92, rows: 2 },   // north stand
    { x0: 70, y0: 628, x1: 1210, y1: 680, rows: 2 }, // south stand
    { x0: 30, y0: 130, x1: 78, y1: 590, rows: 1 },   // west stand
    { x0: 1202, y0: 130, x1: 1250, y1: 590, rows: 1 }, // east stand
  ];
  for (const st of stands) {
    const cols = Math.floor((st.x1 - st.x0) / 14);
    const rows = Math.floor((st.y1 - st.y0) / 16);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (rnd() < 0.16) continue; // a few empty seats
        dots.push({
          x: st.x0 + 7 + c * 14 + rnd() * 6,
          y: st.y0 + 8 + r * 16 + rnd() * 5,
          r: 3.4 + rnd() * 1.6,
          color: CROWD_COLORS[Math.floor(rnd() * CROWD_COLORS.length)],
          phase: rnd() * Math.PI * 2,
          cheer: 0,
        });
      }
    }
  }
  return dots;
}

export function drawSkyAndStands(ctx, crowd, time, celebrating) {
  // Twilight gradient above the ground.
  const sky = ctx.createLinearGradient(0, 0, 0, 110);
  sky.addColorStop(0, '#241145');
  sky.addColorStop(0.55, '#5b2a6e');
  sky.addColorStop(1, '#c65f3c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1280, 720);

  // Low sun sinking behind the west stand.
  const sun = ctx.createRadialGradient(150, 96, 4, 150, 96, 90);
  sun.addColorStop(0, 'rgba(255, 214, 130, 0.95)');
  sun.addColorStop(0.35, 'rgba(255, 150, 80, 0.55)');
  sun.addColorStop(1, 'rgba(255, 150, 80, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(40, 0, 220, 190);

  // Floodlight glow in the corners.
  for (const fx of [110, 1170]) {
    const glow = ctx.createRadialGradient(fx, 96, 4, fx, 96, 150);
    glow.addColorStop(0, 'rgba(255, 244, 200, 0.35)');
    glow.addColorStop(1, 'rgba(255, 244, 200, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(fx - 160, 0, 320, 240);
  }

  // Stands: dark terraces behind the crowd.
  ctx.fillStyle = '#241a3a';
  ctx.fillRect(56, 30, 1168, 72);
  ctx.fillRect(56, 618, 1168, 72);
  ctx.fillRect(16, 120, 66, 480);
  ctx.fillRect(1198, 120, 66, 480);

  // The crowd itself. On a goal the dots bounce and wave.
  for (let i = 0; i < crowd.length; i++) {
    const d = crowd[i];
    const jump = celebrating ? Math.abs(Math.sin(time * 0.012 + d.phase)) * 10 : 0;
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.arc(d.x, d.y - jump, d.r, 0, Math.PI * 2);
    ctx.fill();
    if (celebrating) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(d.x - 0.8, d.y - jump - d.r - 7, 1.6, 7);
      // A few fans wave little flags when their side scores.
      if (i % 53 === 0) {
        const wave = Math.sin(time * 0.02 + d.phase) * 5;
        ctx.fillStyle = i % 2 === 0 ? '#ff7a1a' : '#0fa3a3';
        ctx.beginPath();
        ctx.moveTo(d.x, d.y - jump - d.r - 7);
        ctx.lineTo(d.x + 12 + wave, d.y - jump - d.r - 11);
        ctx.lineTo(d.x, d.y - jump - d.r - 15);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // String lights above the stands.
  ctx.strokeStyle = 'rgba(255, 220, 150, 0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(56, 34);
  ctx.quadraticCurveTo(640, 66, 1224, 34);
  ctx.stroke();
  ctx.fillStyle = '#ffd98a';
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const x = 56 + t * 1168;
    const y = 34 + Math.sin(t * Math.PI) * 26;
    ctx.beginPath();
    ctx.arc(x, y + 3, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawPitch(ctx) {
  const { left, top, right, bottom, centerX, centerY, goalTop, goalBottom, goalDepth } = PITCH;

  // Mow stripes.
  const stripes = 10;
  const sw = (right - left) / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3a8f3e' : '#33853a';
    ctx.fillRect(left + i * sw, top, sw + 1, bottom - top);
  }

  // Apron around the pitch.
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 8;
  ctx.strokeRect(left - 10, top - 10, right - left + 20, bottom - top + 20);

  // Line markings.
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(left, top, right - left, bottom - top);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(centerX, top);
  ctx.lineTo(centerX, bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(centerX, centerY, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(centerX, centerY, 4, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes and six-yard boxes, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? left : right;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(x0, centerY - 132, dir * 148, 264);
    ctx.strokeRect(x0, centerY - 74, dir * 62, 148);
    // Penalty spot.
    ctx.beginPath();
    ctx.arc(x0 + dir * 104, centerY, 4, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    const cy = side === 0 ? top : top;
    void cy;
  }
  for (const [cx, cy] of [[left, top], [right, top], [left, bottom], [right, bottom]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Corner flags: little pennants on the four corners.
  for (const [cx, cy, col] of [
    [left, top, '#ff7a1a'], [right, top, '#0fa3a3'],
    [left, bottom, '#0fa3a3'], [right, bottom, '#ff7a1a'],
  ]) {
    const up = cy === top ? -1 : 1;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx, cy + up * 22);
    ctx.stroke();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(cx, cy + up * 22);
    ctx.lineTo(cx + (cx === left ? 14 : -14), cy + up * 17);
    ctx.lineTo(cx, cy + up * 12);
    ctx.closePath();
    ctx.fill();
  }

  drawGoal(ctx, left, goalTop, goalBottom, -goalDepth, '#ff8c1a');
  drawGoal(ctx, right, goalTop, goalBottom, goalDepth, '#0fa3a3');
}

function drawGoal(ctx, x, goalTop, goalBottom, depth, tint) {
  // Net: pale mesh behind the mouth, posts in team tint.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(Math.min(x, x + depth), goalTop, Math.abs(depth), goalBottom - goalTop);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  for (let gy = goalTop; gy <= goalBottom; gy += 12) {
    ctx.beginPath();
    ctx.moveTo(Math.min(x, x + depth), gy);
    ctx.lineTo(Math.max(x, x + depth), gy);
    ctx.stroke();
  }
  for (let gx = Math.min(x, x + depth); gx <= Math.max(x, x + depth); gx += 10) {
    ctx.beginPath();
    ctx.moveTo(gx, goalTop);
    ctx.lineTo(gx, goalBottom);
    ctx.stroke();
  }
  ctx.strokeStyle = tint;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, goalTop);
  ctx.lineTo(x + depth, goalTop);
  ctx.lineTo(x + depth, goalBottom);
  ctx.lineTo(x, goalBottom);
  ctx.stroke();
  ctx.lineCap = 'butt';
}

export function drawScoreboard(ctx, home, away, clockText, phaseLabel) {
  // Floodlit scoreboard bar across the top centre.
  const w = 460;
  const x = (1280 - w) / 2;
  const y = 8;
  ctx.fillStyle = 'rgba(12, 8, 28, 0.88)';
  roundRect(ctx, x, y, w, 52, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 200, 120, 0.7)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, 52, 10);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 24px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('SENJA', x + 78, y + 26);
  ctx.fillStyle = '#2dd4bf';
  ctx.fillText('PANTAI', x + w - 78, y + 26);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(`${home} — ${away}`, x + w / 2, y + 24);

  ctx.fillStyle = '#ffd98a';
  ctx.font = 'bold 16px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(clockText, x + w / 2, y + 44);

  ctx.fillStyle = '#cbb8f5';
  ctx.font = '13px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SENJA CUP', 14, 26);
  ctx.textAlign = 'right';
  ctx.fillText(phaseLabel, 1266, 26);
  ctx.textAlign = 'center';
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
