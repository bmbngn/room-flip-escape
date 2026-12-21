// render.js — all canvas drawing for ROOM FLIP (logical 1280x800 frame).
// One room in a single frame, per the brief: clue painting in plain sight,
// a big door carrying three numbered padlocks plus the keypad / dials /
// rune panel, and a named inventory bar. Saturated palettes carry the
// unease; nothing important is smaller than ~15px so the cover still reads
// when shrunk. draw() returns the hitboxes main.js clicks against.

import { ROOMS, HOUSES, MODES, RUNES } from './rooms.js';
import { currentRoom, currentStage, locksOpen, hintWait, rushLeft, elapsed } from './engine.js';

export const W = 1280;
export const H = 800;
const FONT = '"Trebuchet MS","Segoe UI",system-ui,sans-serif';

function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function box(c, x, y, w, h, fill, stroke, lw = 3) {
  rr(c, x, y, w, h, Math.min(14, h / 3));
  c.fillStyle = fill; c.fill();
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}
function text(c, str, x, y, size, color, align = 'left', weight = 800) {
  c.font = `${weight} ${size}px ${FONT}`;
  c.textAlign = align; c.textBaseline = 'middle';
  c.fillStyle = color;
  c.fillText(str, x, y);
}
function shadowText(c, str, x, y, size, color, align = 'center') {
  c.font = `900 ${size}px ${FONT}`;
  c.textAlign = align; c.textBaseline = 'middle';
  c.lineWidth = Math.max(4, size / 7); c.strokeStyle = 'rgba(20,8,40,0.85)';
  c.strokeText(str, x, y);
  c.fillStyle = color; c.fillText(str, x, y);
}
// Draw text shrunk just enough to fit maxWidth — nothing may spill out of
// its chip / panel / painting frame (cover + boss + map review, L96-style).
function fitText(c, str, x, y, size, color, align, weight, maxWidth) {
  c.font = `${weight} ${size}px ${FONT}`;
  const w = c.measureText(str).width;
  const fitted = w > maxWidth ? Math.max(11, Math.floor(size * maxWidth / w)) : size;
  text(c, str, x, y, fitted, color, align, weight);
  return fitted;
}
// Split a label into two balanced lines at a word boundary.
function wrapTwoLines(label) {
  const words = label.split(' ');
  if (words.length < 2) return [label];
  let best = null;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ');
    const b = words.slice(i).join(' ');
    const score = Math.max(a.length, b.length);
    if (!best || score < best.score) best = { score, lines: [a, b] };
  }
  return best.lines;
}
export function fmtTime(sec) {
  sec = Math.max(0, Math.ceil(sec));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

// ---- furniture: one small vector painter per hotspot kind -----------------
function drawFurniture(c, spot, pal, t) {
  const { x, y, w, h, kind } = spot;
  c.save();
  if (kind === 'sofa') {
    box(c, x, y + h * 0.25, w, h * 0.62, '#c2185b', '#6a0f36', 4);
    box(c, x + 8, y, w - 16, h * 0.45, '#e91e63', '#6a0f36', 4);
    box(c, x - 6, y + h * 0.3, 44, h * 0.6, '#ad1457', '#6a0f36', 4);
    box(c, x + w - 38, y + h * 0.3, 44, h * 0.6, '#ad1457', '#6a0f36', 4);
    box(c, x + w * 0.18, y + h * 0.34, w * 0.26, h * 0.3, '#ffd54f', '#8d6e00', 3);
    box(c, x + w * 0.56, y + h * 0.34, w * 0.26, h * 0.3, '#4dd0e1', '#006064', 3);
  } else if (kind === 'bookshelf') {
    box(c, x, y, w, h, '#5d4037', '#3e2723', 5);
    const cols = ['#ef5350', '#ffb300', '#26a69a', '#5c6bc0', '#ab47bc', '#66bb6a'];
    for (let s = 0; s < 3; s++) {
      const sy = y + 16 + s * (h / 3);
      c.fillStyle = '#3e2723'; c.fillRect(x + 8, sy + h / 3 - 26, w - 16, 10);
      for (let i = 0; i < 9; i++) {
        c.fillStyle = cols[(i + s * 3) % cols.length];
        const bw = 20 + ((i * 7 + s * 11) % 14);
        c.fillRect(x + 18 + i * ((w - 40) / 9), sy + ((i * 13) % 12), bw, h / 3 - 38 - ((i * 13) % 12));
      }
    }
  } else if (kind === 'plant') {
    c.fillStyle = '#bf360c';
    c.beginPath(); c.moveTo(x + w * 0.22, y + h * 0.72); c.lineTo(x + w * 0.78, y + h * 0.72);
    c.lineTo(x + w * 0.66, y + h); c.lineTo(x + w * 0.34, y + h); c.closePath(); c.fill();
    c.strokeStyle = '#2e7d32'; c.lineWidth = 7;
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * 0.42;
      const sway = Math.sin(t * 1.4 + i) * 4;
      c.beginPath(); c.moveTo(x + w / 2, y + h * 0.74);
      c.quadraticCurveTo(x + w / 2 + Math.cos(a) * w * 0.4, y + h * 0.45,
        x + w / 2 + Math.cos(a) * w * 0.62 + sway, y + h * 0.74 + Math.sin(a) * h * 0.62);
      c.stroke();
      c.fillStyle = i % 2 ? '#43a047' : '#66bb6a';
      c.beginPath();
      c.ellipse(x + w / 2 + Math.cos(a) * w * 0.62 + sway, y + h * 0.74 + Math.sin(a) * h * 0.62, 17, 9, a, 0, 7);
      c.fill();
    }
  } else if (kind === 'aquarium') {
    box(c, x, y, w, h, '#4fc3f7', '#01579b', 6);
    const grad = c.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, 'rgba(179,229,252,0.85)'); grad.addColorStop(1, 'rgba(2,119,189,0.9)');
    rr(c, x + 6, y + 6, w - 12, h - 12, 10); c.fillStyle = grad; c.fill();
    // coral + kelp
    c.strokeStyle = '#ff7043'; c.lineWidth = 9; c.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const bx = x + 40 + i * (w / 4);
      c.beginPath(); c.moveTo(bx, y + h - 8);
      c.quadraticCurveTo(bx - 18, y + h - 60, bx + 8, y + h - 92 - (i % 2) * 26); c.stroke();
    }
    // fish
    for (let i = 0; i < 5; i++) {
      const fx = x + ((i * 97 + t * (26 + i * 7)) % (w - 60)) + 30;
      const fy = y + 44 + (i * 41) % (h - 110) + Math.sin(t * 2 + i * 2) * 7;
      c.fillStyle = ['#ffb300', '#ff5252', '#ffee58', '#ff8a65', '#ba68c8'][i];
      c.beginPath(); c.ellipse(fx, fy, 24, 13, 0, 0, 7); c.fill();
      c.beginPath(); c.moveTo(fx - 22, fy); c.lineTo(fx - 40, fy - 13); c.lineTo(fx - 40, fy + 13);
      c.closePath(); c.fill();
      c.fillStyle = '#10233b'; c.beginPath(); c.arc(fx + 12, fy - 3, 3.4, 0, 7); c.fill();
    }
    c.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 8; i++) {
      const bx = x + 30 + (i * 53) % (w - 60);
      const by = y + h - 16 - ((t * 34 + i * 47) % (h - 50));
      c.beginPath(); c.arc(bx, by, 4 + (i % 3) * 2, 0, 7); c.fill();
    }
  } else if (kind === 'fireplace') {
    box(c, x, y, w, h, '#8d4e2f', '#4e2a16', 5);
    box(c, x - 10, y - 14, w + 20, 26, '#5d4037', '#3e2723', 4);
    box(c, x + w * 0.22, y + h * 0.34, w * 0.56, h * 0.66, '#311b12', null);
    for (let i = 0; i < 3; i++) {
      const fh = h * (0.34 + 0.08 * Math.sin(t * 7 + i * 2.1));
      c.fillStyle = ['#ff7043', '#ffb300', '#ffee58'][i];
      c.beginPath();
      c.moveTo(x + w * (0.36 + i * 0.14), y + h - 8);
      c.quadraticCurveTo(x + w * (0.42 + i * 0.14), y + h - fh, x + w * (0.5 + i * 0.1), y + h - 8);
      c.closePath(); c.fill();
    }
  } else if (kind === 'clock') {
    box(c, x, y, w, h, '#6d4c2f', '#3e2723', 5);
    c.fillStyle = '#fff8e1'; c.beginPath(); c.arc(x + w / 2, y + 62, 48, 0, 7); c.fill();
    c.strokeStyle = '#3e2723'; c.lineWidth = 5; c.stroke();
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      c.fillStyle = '#3e2723';
      c.fillRect(x + w / 2 + Math.cos(a) * 38 - 2, y + 62 + Math.sin(a) * 38 - 2, 4, 4);
    }
    c.strokeStyle = '#263238'; c.lineWidth = 6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x + w / 2, y + 62); c.lineTo(x + w / 2 + 24, y + 40); c.stroke();
    c.beginPath(); c.moveTo(x + w / 2, y + 62); c.lineTo(x + w / 2 - 8, y + 28); c.stroke();
    const swing = Math.sin(t * 2.2) * 0.4;
    c.strokeStyle = '#ffb300'; c.lineWidth = 5;
    c.beginPath(); c.moveTo(x + w / 2, y + 118);
    c.lineTo(x + w / 2 + Math.sin(swing) * 92, y + 118 + Math.cos(swing) * 92); c.stroke();
    c.fillStyle = '#ffb300';
    c.beginPath(); c.arc(x + w / 2 + Math.sin(swing) * 92, y + 118 + Math.cos(swing) * 92, 19, 0, 7); c.fill();
  } else if (kind === 'safe' || kind === 'vault') {
    box(c, x, y, w, h, '#37474f', '#102027', 6);
    c.strokeStyle = '#90a4ae'; c.lineWidth = 6;
    c.beginPath(); c.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.3, 0, 7); c.stroke();
    for (let i = 0; i < 4; i++) {
      const a = t * 0.4 + i * Math.PI / 2;
      c.beginPath(); c.moveTo(x + w / 2, y + h / 2);
      c.lineTo(x + w / 2 + Math.cos(a) * Math.min(w, h) * 0.3, y + h / 2 + Math.sin(a) * Math.min(w, h) * 0.3);
      c.stroke();
    }
    c.fillStyle = '#ffd54f'; c.beginPath(); c.arc(x + w / 2, y + h / 2, 15, 0, 7); c.fill();
  } else if (kind === 'telescope') {
    c.save(); c.translate(x + w * 0.42, y + h * 0.42); c.rotate(-0.62);
    box(c, -w * 0.42, -24, w * 0.84, 48, '#ffb300', '#8d6e00', 4);
    box(c, w * 0.3, -32, 40, 64, '#ff8f00', '#8d6e00', 4);
    c.restore();
    c.strokeStyle = '#5d4037'; c.lineWidth = 11; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x + w * 0.42, y + h * 0.48); c.lineTo(x + w * 0.18, y + h); c.stroke();
    c.beginPath(); c.moveTo(x + w * 0.42, y + h * 0.48); c.lineTo(x + w * 0.68, y + h); c.stroke();
    c.beginPath(); c.moveTo(x + w * 0.42, y + h * 0.48); c.lineTo(x + w * 0.44, y + h); c.stroke();
  } else if (kind === 'gears') {
    const gear = (gx, gy, r, col, dir) => {
      c.save(); c.translate(gx, gy); c.rotate(t * 0.5 * dir);
      c.fillStyle = col;
      for (let i = 0; i < 8; i++) {
        c.save(); c.rotate(i * Math.PI / 4); c.fillRect(-r * 0.16, -r * 1.18, r * 0.32, r * 0.42); c.restore();
      }
      c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
      c.fillStyle = pal.wall2; c.beginPath(); c.arc(0, 0, r * 0.42, 0, 7); c.fill();
      c.restore();
    };
    gear(x + w * 0.3, y + h * 0.42, 62, '#ffb300', 1);
    gear(x + w * 0.66, y + h * 0.3, 46, '#ff7043', -1);
    gear(x + w * 0.6, y + h * 0.72, 54, '#4dd0e1', 1);
    gear(x + w * 0.22, y + h * 0.78, 36, '#ba68c8', -1);
  } else if (kind === 'desk' || kind === 'table') {
    box(c, x, y + h * 0.3, w, 26, '#8d5a2b', '#4e2a16', 4);
    c.fillStyle = '#6d4c2f';
    c.fillRect(x + 14, y + h * 0.3 + 24, 20, h * 0.66);
    c.fillRect(x + w - 34, y + h * 0.3 + 24, 20, h * 0.66);
    box(c, x + w * 0.12, y + h * 0.08, 74, 34, '#fff3e0', '#8d6e63', 3);
    box(c, x + w * 0.55, y + h * 0.02, 30, 46, '#26a69a', '#004d40', 3);
    c.fillStyle = '#ffd54f'; c.beginPath(); c.arc(x + w * 0.82, y + h * 0.2, 17, 0, 7); c.fill();
  } else if (kind === 'cabinet') {
    box(c, x, y, w, h, '#00897b', '#004d40', 5);
    for (let s = 0; s < 2; s++) for (let i = 0; i < 4; i++) {
      const jx = x + 22 + i * ((w - 44) / 4), jy = y + 24 + s * (h / 2);
      box(c, jx, jy, 40, h / 2 - 44, ['#ff8a65', '#ffd54f', '#aed581', '#f48fb1'][(i + s) % 4], '#37474f', 3);
      c.fillStyle = '#37474f'; c.fillRect(jx + 4, jy - 8, 32, 10);
    }
  } else if (kind === 'stove') {
    box(c, x, y, w, h, '#455a64', '#102027', 5);
    box(c, x + 18, y + h * 0.34, w - 36, h * 0.52, '#263238', '#ffb300', 4);
    for (let i = 0; i < 3; i++) {
      c.fillStyle = '#111'; c.beginPath(); c.arc(x + 42 + i * (w - 84) / 2, y + 30, 21, 0, 7); c.fill();
      c.strokeStyle = '#ff7043'; c.lineWidth = 4; c.stroke();
    }
    c.fillStyle = '#cfd8dc'; c.beginPath(); c.ellipse(x + w / 2, y + h * 0.6, 42, 26, 0, 0, 7); c.fill();
  } else if (kind === 'globe') {
    c.fillStyle = '#5d4037'; c.fillRect(x + w / 2 - 8, y + h * 0.62, 16, h * 0.34);
    box(c, x + w * 0.2, y + h * 0.94, w * 0.6, 12, '#5d4037', null);
    c.fillStyle = '#4fc3f7'; c.beginPath(); c.arc(x + w / 2, y + h * 0.34, w * 0.4, 0, 7); c.fill();
    c.fillStyle = '#66bb6a';
    c.beginPath(); c.ellipse(x + w * 0.36, y + h * 0.26, 26, 17, 0.5, 0, 7); c.fill();
    c.beginPath(); c.ellipse(x + w * 0.64, y + h * 0.44, 21, 14, -0.4, 0, 7); c.fill();
    c.strokeStyle = '#ffb300'; c.lineWidth = 5;
    c.beginPath(); c.arc(x + w / 2, y + h * 0.34, w * 0.46, 0.4, 2.6); c.stroke();
  } else if (kind === 'fountain') {
    c.fillStyle = '#90a4ae';
    c.beginPath(); c.ellipse(x + w / 2, y + h * 0.82, w * 0.5, h * 0.16, 0, 0, 7); c.fill();
    c.fillStyle = '#4fc3f7';
    c.beginPath(); c.ellipse(x + w / 2, y + h * 0.78, w * 0.44, h * 0.12, 0, 0, 7); c.fill();
    c.fillRect(x + w / 2 - 10, y + h * 0.3, 20, h * 0.5);
    c.strokeStyle = 'rgba(179,229,252,0.95)'; c.lineWidth = 6; c.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      c.beginPath(); c.moveTo(x + w / 2, y + h * 0.3);
      c.quadraticCurveTo(x + w / 2 + i * 34, y + h * 0.05, x + w / 2 + i * 52, y + h * 0.76);
      c.stroke();
    }
  } else if (kind === 'stage') {
    box(c, x, y + h * 0.62, w, h * 0.38, '#8d5a2b', '#4e2a16', 5);
    c.fillStyle = '#b71c1c';
    c.fillRect(x, y, 54, h * 0.66); c.fillRect(x + w - 54, y, 54, h * 0.66);
    c.fillRect(x, y, w, 34);
    c.fillStyle = '#ffd54f';
    for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(x + 30 + i * (w - 60) / 8, y + 17, 7, 0, 7); c.fill(); }
    c.fillStyle = '#fff8e1'; c.beginPath(); c.arc(x + w / 2, y + h * 0.42, 34, 0, 7); c.fill();
    text(c, '★', x + w / 2, y + h * 0.43, 42, '#ff8f00', 'center');
  } else if (kind === 'bell') {
    c.strokeStyle = '#5d4037'; c.lineWidth = 14;
    c.beginPath(); c.moveTo(x + 6, y + 26); c.lineTo(x + w - 6, y + 26); c.stroke();
    const sway = Math.sin(t * 1.8) * 0.07;
    c.save(); c.translate(x + w / 2, y + 26); c.rotate(sway);
    c.fillStyle = '#ffb300';
    c.beginPath();
    c.moveTo(-w * 0.3, h * 0.62);
    c.quadraticCurveTo(-w * 0.3, h * 0.1, 0, h * 0.04);
    c.quadraticCurveTo(w * 0.3, h * 0.1, w * 0.3, h * 0.62);
    c.lineTo(w * 0.38, h * 0.72); c.lineTo(-w * 0.38, h * 0.72);
    c.closePath(); c.fill();
    c.strokeStyle = '#8d6e00'; c.lineWidth = 5; c.stroke();
    c.fillStyle = '#8d6e00'; c.beginPath(); c.arc(0, h * 0.8, 17, 0, 7); c.fill();
    c.restore();
    c.strokeStyle = '#d7ccc8'; c.lineWidth = 7;
    c.beginPath(); c.moveTo(x + w * 0.78, y + 30); c.lineTo(x + w * 0.78, y + h * 0.92); c.stroke();
  } else if (kind === 'lighthouse') {
    for (let i = 0; i < 5; i++) {
      c.fillStyle = i % 2 ? '#eceff1' : '#e53935';
      const tw = w * (0.72 - i * 0.07);
      c.fillRect(x + (w - tw) / 2, y + h - (i + 1) * h * 0.17, tw, h * 0.17);
    }
    box(c, x + w * 0.24, y + h * 0.02, w * 0.52, h * 0.14, '#37474f', '#102027', 3);
    c.fillStyle = '#ffee58'; c.beginPath(); c.arc(x + w / 2, y + h * 0.09, 13, 0, 7); c.fill();
    const beam = 0.5 + 0.5 * Math.sin(t * 1.6);
    c.fillStyle = `rgba(255,238,88,${0.16 + beam * 0.2})`;
    c.beginPath(); c.moveTo(x + w / 2, y + h * 0.09);
    c.lineTo(x + w + 130, y - 26); c.lineTo(x + w + 130, y + h * 0.3); c.closePath(); c.fill();
  } else if (kind === 'toy') {
    c.fillStyle = '#90a4ae'; c.beginPath(); c.ellipse(x + w * 0.46, y + h * 0.62, w * 0.36, h * 0.3, 0, 0, 7); c.fill();
    c.fillStyle = '#b0bec5'; c.beginPath(); c.arc(x + w * 0.78, y + h * 0.44, w * 0.2, 0, 7); c.fill();
    c.fillStyle = '#f48fb1'; c.beginPath(); c.arc(x + w * 0.7, y + h * 0.26, 11, 0, 7); c.fill();
    c.fillStyle = '#10233b'; c.beginPath(); c.arc(x + w * 0.84, y + h * 0.42, 4, 0, 7); c.fill();
    c.strokeStyle = '#ffd54f'; c.lineWidth = 6;
    c.beginPath(); c.moveTo(x + w * 0.4, y + h * 0.36); c.lineTo(x + w * 0.4, y + h * 0.14); c.stroke();
    c.beginPath(); c.arc(x + w * 0.4, y + h * 0.12, 13, 0, 7); c.stroke();
    c.strokeStyle = '#f48fb1'; c.lineWidth = 6;
    c.beginPath(); c.moveTo(x + w * 0.12, y + h * 0.66);
    c.quadraticCurveTo(x - 14, y + h * 0.5, x + 4, y + h * 0.3); c.stroke();
  } else if (kind === 'lamp') {
    c.strokeStyle = '#37474f'; c.lineWidth = 6;
    c.beginPath(); c.moveTo(x + w / 2, y - 30); c.lineTo(x + w / 2, y + 22); c.stroke();
    c.strokeStyle = '#ffb300'; c.lineWidth = 7;
    c.beginPath(); c.arc(x + w / 2, y + 30, w * 0.42, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    for (let i = 0; i < 5; i++) {
      const lx = x + 18 + i * (w - 36) / 4;
      const ly = y + 34 + Math.sin((i / 4) * Math.PI) * 30;
      const glow = c.createRadialGradient(lx, ly, 2, lx, ly, 40);
      glow.addColorStop(0, 'rgba(255,241,118,0.95)'); glow.addColorStop(1, 'rgba(255,241,118,0)');
      c.fillStyle = glow; c.beginPath(); c.arc(lx, ly, 40, 0, 7); c.fill();
      c.fillStyle = '#fff9c4'; c.beginPath(); c.arc(lx, ly, 11, 0, 7); c.fill();
      c.strokeStyle = '#ff8f00'; c.lineWidth = 3; c.stroke();
    }
  } else { // tub and anything else: a cheerful generic prop
    box(c, x, y + h * 0.3, w, h * 0.6, pal.accent, pal.wall2, 4);
    c.fillStyle = 'rgba(255,255,255,0.5)';
    c.beginPath(); c.ellipse(x + w / 2, y + h * 0.32, w * 0.42, h * 0.14, 0, 0, 7); c.fill();
  }
  c.restore();
}

function drawPainting(c, spot, room) {
  const { x, y, w, h } = spot;
  box(c, x - 10, y - 10, w + 20, h + 20, '#ffb300', '#8d6e00', 6);
  box(c, x, y, w, h, '#fff8e1', '#5d4037', 3);
  fitText(c, room.clue.title, x + w / 2, y + 34, 25, '#b71c1c', 'center', 900, w - 32);
  const lines = room.clue.lines;
  const size = lines.length > 2 ? 31 : 40;
  lines.forEach((line, i) => {
    // Long boss lines (VIOLET→EMBER→LEAF→WAVE) shrink to stay in the frame.
    fitText(c, line, x + w / 2, y + 82 + i * (size + 14), size, '#1a237e', 'center', 900, w - 36);
  });
  fitText(c, room.clue.note, x + w / 2, y + h - 24, 19, '#4e342e', 'center', 700, w - 32);
}

// state: 'open' (green ✓) | 'turning' (amber ↻, mid-flip) | 'locked' (red).
// scale shrinks the whole lock for the map, where it must not cover room names.
function drawPadlock(c, x, y, open, num, label, opts = {}) {
  const turning = opts.turning && !open;
  const col = open ? '#2e9e4f' : turning ? '#ff8f00' : '#d32f2f';
  c.save();
  c.translate(x, y);
  c.scale(opts.scale || 1, opts.scale || 1);
  c.strokeStyle = '#cfd8dc'; c.lineWidth = 8;
  c.beginPath(); c.arc(0, -16, 17, Math.PI, turning ? -0.6 : 0); c.stroke();
  box(c, -27, -16, 54, 48, col, '#10233b', 4);
  text(c, open ? '✓' : turning ? '↻' : String(num), 0, 9, 30, '#ffffff', 'center', 900);
  if (label) text(c, label, 0, 48, 15, '#ffffff', 'center', 800);
  c.restore();
}

function drawDoorPanel(c, state, room, hits, t) {
  const dx = 972, dy = 140, dw = 244, dh = 508;
  const locks = locksOpen(state);
  const stage = currentStage(state);
  // door slab
  box(c, dx - 12, dy - 12, dw + 24, dh + 24, '#4e2a16', '#2b1608', 5);
  const grad = c.createLinearGradient(dx, dy, dx + dw, dy);
  grad.addColorStop(0, room.boss ? '#5e35b1' : '#8d5a2b');
  grad.addColorStop(0.5, room.boss ? '#7e57c2' : '#a9713a');
  grad.addColorStop(1, room.boss ? '#4527a0' : '#7a4a21');
  rr(c, dx, dy, dw, dh, 16); c.fillStyle = grad; c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 3;
  for (let i = 1; i < 4; i++) {
    c.beginPath(); c.moveTo(dx + (dw / 4) * i, dy + 8); c.lineTo(dx + (dw / 4) * i, dy + dh - 8); c.stroke();
  }
  text(c, room.boss ? 'WARDEN VAULT' : 'EXIT DOOR', dx + dw / 2, dy + 30, 26, '#ffe082', 'center', 900);
  // three padlocks, numbered, green+check when open
  drawPadlock(c, dx + 44, dy + 84, locks.search, 1, 'SEARCH');
  drawPadlock(c, dx + dw / 2, dy + 84, locks.middle, 2, room.boss ? 'STAGES' : 'PUZZLE');
  drawPadlock(c, dx + dw - 44, dy + 84, locks.flip, 3, 'FLIP KEY',
    { turning: Boolean(state.flipping) });
  if (room.boss) {
    // five stage pips for the boss chain
    for (let i = 0; i < 5; i++) {
      const px = dx + 34 + i * ((dw - 68) / 4);
      c.fillStyle = locks.stageDone[i] ? '#69f0ae' : (i === state.stage ? '#ffee58' : '#546e7a');
      c.beginPath(); c.arc(px, dy + 158, 13, 0, 7); c.fill();
      c.strokeStyle = '#10233b'; c.lineWidth = 3; c.stroke();
      text(c, String(i + 1), px, dy + 159, 16, '#10233b', 'center', 900);
    }
    text(c, '5 VAULT STAGES', dx + dw / 2, dy + 184, 16, '#ffe082', 'center', 800);
  }
  const py = dy + (room.boss ? 196 : 168);
  // panel plate
  box(c, dx + 14, py, dw - 28, room.boss ? 226 : 234, '#263238', '#ffb300', 4);
  // A solved keypad keeps showing its full code while the flip begins, so
  // the cover moment reads arithmetically true: lock 2 green, code 3 1 4 7.
  const solvedKeypad = stage.type === 'flip' && state.codeEntry.length >= 4;
  if (stage.type === 'code' || solvedKeypad) {
    text(c, solvedKeypad ? 'KEYPAD ✓ OPEN' : 'KEYPAD', dx + dw / 2, py + 22, 20,
      solvedKeypad ? '#69f0ae' : '#ffe082', 'center', 900);
    const shown = (state.codeEntry + '····').slice(0, 4).split('').join(' ');
    box(c, dx + 44, py + 36, dw - 88, 36, '#10233b', solvedKeypad ? '#69f0ae' : '#4dd0e1', 3);
    text(c, shown, dx + dw / 2, py + 55, 28, '#69f0ae', 'center', 900);
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'];
    keys.forEach((k, i) => {
      const kx = dx + 30 + (i % 3) * 66;
      const rowY = py + 82 + Math.floor(i / 3) * 37;
      const inCode = solvedKeypad && state.codeEntry.includes(k);
      box(c, kx, rowY, 56, 33,
        inCode ? '#2e9e4f' : k === 'C' || k === '⌫' ? '#b71c1c' : '#37474f',
        inCode ? '#ffffff' : '#90a4ae', 2);
      text(c, k, kx + 28, rowY + 17, 21, '#ffffff', 'center', 900);
      hits.push({ id: `key-${k}`, x: kx, y: rowY, w: 56, h: 33, action: 'keypad', data: k, label: `Keypad ${k}` });
    });
  } else if (stage.type === 'dials') {
    text(c, 'TURN THE DIALS', dx + dw / 2, py + 24, 20, '#ffe082', 'center', 900);
    for (let i = 0; i < 3; i++) {
      const cx = dx + 52 + i * 70, cy = py + 104;
      c.fillStyle = '#ffb300'; c.beginPath(); c.arc(cx, cy, 33, 0, 7); c.fill();
      c.strokeStyle = '#8d6e00'; c.lineWidth = 5; c.stroke();
      for (let n = 0; n < 10; n++) {
        const a = -Math.PI / 2 + n * Math.PI / 5;
        c.fillStyle = n === state.dialValues[i] ? '#b71c1c' : '#5d4037';
        c.beginPath(); c.arc(cx + Math.cos(a) * 25, cy + Math.sin(a) * 25, 3.4, 0, 7); c.fill();
      }
      text(c, String(state.dialValues[i]), cx, cy + 1, 34, '#263238', 'center', 900);
      text(c, '▲', cx, cy - 48, 20, '#69f0ae', 'center', 900);
      text(c, '▼', cx, cy + 50, 20, '#ff8a65', 'center', 900);
      hits.push({ id: `dial-${i}-up`, x: cx - 34, y: cy - 66, w: 68, h: 66, action: 'dial', data: { index: i, dir: 1 }, label: `Dial ${i + 1} up` });
      hits.push({ id: `dial-${i}-down`, x: cx - 34, y: cy, w: 68, h: 66, action: 'dial', data: { index: i, dir: -1 }, label: `Dial ${i + 1} down` });
    }
    text(c, 'Click top or bottom', dx + dw / 2 + 10, py + 176, 16, '#b0bec5', 'center', 700);
    text(c, 'of a dial to turn it', dx + dw / 2 + 10, py + 198, 16, '#b0bec5', 'center', 700);
  } else if (stage.type === 'sequence') {
    text(c, 'PRESS THE RUNES', dx + dw / 2, py + 24, 20, '#ffe082', 'center', 900);
    RUNES.forEach((rune, i) => {
      const rx = dx + 30 + (i % 2) * 100, ry = py + 48 + Math.floor(i / 2) * 66;
      const lit = state.seqProgress > 0 && stage.sequence[state.seqProgress - 1] === rune.id;
      box(c, rx, ry, 92, 56, rune.color, lit ? '#ffffff' : '#10233b', lit ? 5 : 3);
      text(c, rune.label, rx + 46, ry + 29, 19, '#ffffff', 'center', 900);
      hits.push({ id: `rune-${rune.id}`, x: rx, y: ry, w: 92, h: 56, action: 'rune', data: rune.id, label: `${rune.label} rune` });
    });
    for (let i = 0; i < 4; i++) {
      c.fillStyle = i < state.seqProgress ? '#69f0ae' : '#546e7a';
      c.beginPath(); c.arc(dx + dw / 2 - 45 + i * 30, py + 184, 9, 0, 7); c.fill();
    }
  } else if (stage.type === 'search') {
    text(c, 'LOCK 1: SEARCH', dx + dw / 2, py + 34, 22, '#ffe082', 'center', 900);
    text(c, `Find the`, dx + dw / 2, py + 78, 21, '#ffffff', 'center', 700);
    text(c, room.lock1.itemLabel, dx + dw / 2, py + 112, 25, '#69f0ae', 'center', 900);
    text(c, 'Click the furniture!', dx + dw / 2, py + 152, 20, '#b0bec5', 'center', 700);
  } else if (stage.type === 'flip') {
    text(c, 'LOCK 3: FLIP!', dx + dw / 2, py + 34, 24, '#ffe082', 'center', 900);
    text(c, 'Turn the giant key.', dx + dw / 2, py + 76, 21, '#ffffff', 'center', 700);
    text(c, 'Gravity goes sideways.', dx + dw / 2, py + 108, 21, '#ffffff', 'center', 700);
    text(c, 'The room turns with it.', dx + dw / 2, py + 140, 21, '#69f0ae', 'center', 800);
  }
  // flip / exit button on the door
  const by = dy + dh - 76;
  if (state.flipped) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 5);
    box(c, dx + 24, by, dw - 48, 56, pulse > 0.5 ? '#2e9e4f' : '#43a047', '#ffffff', 4);
    text(c, 'EXIT  ▶', dx + dw / 2, by + 29, 30, '#ffffff', 'center', 900);
    hits.push({ id: 'exit', x: dx + 24, y: by, w: dw - 48, h: 56, action: 'exit', label: 'Exit the room' });
  } else {
    const ready = stage.type === 'flip';
    const turning = ready && state.flipping;
    box(c, dx + 24, by, dw - 48, 56, ready ? '#ff8f00' : '#546e7a', ready ? '#ffffff' : '#37474f', 4);
    text(c, turning ? '↻ FLIPPING!' : ready ? 'TURN THE KEY!' : 'FLIP KEY LOCKED',
      dx + dw / 2, by + 29, ready ? 27 : 21, '#ffffff', 'center', 900);
    hits.push({ id: 'flip', x: dx + 24, y: by, w: dw - 48, h: 56, action: 'flip', label: 'Turn the giant brass key' });
  }
  // door knob
  c.fillStyle = '#ffd54f'; c.beginPath(); c.arc(dx + 30, dy + dh / 2 + 118, 13, 0, 7); c.fill();
  c.strokeStyle = '#8d6e00'; c.lineWidth = 3; c.stroke();
  return { dx, dy, dw, dh };
}

function drawCat(c, x, y, s, opts = {}) {
  c.save(); c.translate(x, y); c.scale(s, s);
  if (opts.hanging) c.rotate(0.5);
  // tail
  c.strokeStyle = '#263238'; c.lineWidth = 11; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-34, 26);
  c.quadraticCurveTo(-72, 6, -62, -38 + Math.sin(opts.t || 0) * 6); c.stroke();
  // body + head (the little cat-thief player character)
  c.fillStyle = '#37474f';
  c.beginPath(); c.ellipse(0, 18, 40, 34, 0, 0, 7); c.fill();
  c.beginPath(); c.arc(8, -30, 30, 0, 7); c.fill();
  // ears
  c.beginPath(); c.moveTo(-16, -50); c.lineTo(-10, -78); c.lineTo(4, -56); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(20, -56); c.lineTo(34, -78); c.lineTo(38, -48); c.closePath(); c.fill();
  c.fillStyle = '#f48fb1';
  c.beginPath(); c.moveTo(-11, -54); c.lineTo(-8, -68); c.lineTo(0, -56); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(25, -57); c.lineTo(32, -68); c.lineTo(34, -52); c.closePath(); c.fill();
  // burglar mask + eyes
  box(c, -24, -44, 64, 24, '#10233b', null);
  c.fillStyle = '#ffee58';
  c.beginPath(); c.ellipse(-6, -32, 7, 9, 0, 0, 7); c.fill();
  c.beginPath(); c.ellipse(22, -32, 7, 9, 0, 0, 7); c.fill();
  c.fillStyle = '#10233b';
  c.beginPath(); c.arc(-4, -32, 3, 0, 7); c.fill();
  c.beginPath(); c.arc(24, -32, 3, 0, 7); c.fill();
  c.fillStyle = '#f48fb1'; c.beginPath(); c.arc(8, -16, 4.5, 0, 7); c.fill();
  // scarf + paws
  box(c, -26, -6, 62, 16, '#e53935', '#7f1010', 3);
  c.fillStyle = '#37474f';
  c.beginPath(); c.ellipse(-26, 48, 15, 10, 0, 0, 7); c.fill();
  c.beginPath(); c.ellipse(28, 48, 15, 10, 0, 0, 7); c.fill();
  if (opts.hanging) {
    c.strokeStyle = '#37474f'; c.lineWidth = 13;
    c.beginPath(); c.moveTo(-18, -2); c.lineTo(-44, -66); c.stroke();
    c.beginPath(); c.moveTo(26, -2); c.lineTo(48, -62); c.stroke();
  }
  c.restore();
}

function drawGiantKey(c, x, y, angle, scale = 1) {
  c.save(); c.translate(x, y); c.rotate(angle); c.scale(scale, scale);
  c.shadowColor = 'rgba(0,0,0,0.45)'; c.shadowBlur = 18; c.shadowOffsetY = 10;
  const grad = c.createLinearGradient(-160, -60, 220, 60);
  grad.addColorStop(0, '#ffe082'); grad.addColorStop(0.5, '#ffb300'); grad.addColorStop(1, '#ff8f00');
  c.fillStyle = grad; c.strokeStyle = '#7a4a00'; c.lineWidth = 7;
  // bow (ring handle) drawn as a thick gold ring so the room shows through
  c.strokeStyle = grad; c.lineWidth = 46;
  c.beginPath(); c.arc(-150, 0, 54, 0, 7); c.stroke();
  c.strokeStyle = '#7a4a00'; c.lineWidth = 6;
  c.beginPath(); c.arc(-150, 0, 77, 0, 7); c.stroke();
  c.beginPath(); c.arc(-150, 0, 31, 0, 7); c.stroke();
  // shaft
  box(c, -92, -23, 300, 46, grad, '#7a4a00', 6);
  // teeth
  box(c, 138, 20, 42, 74, grad, '#7a4a00', 6);
  box(c, 66, 20, 36, 52, grad, '#7a4a00', 6);
  c.shadowBlur = 0; c.shadowOffsetY = 0;
  // sparkle rivets
  c.fillStyle = '#fff8e1';
  [[-150, -52], [-196, 26], [0, 0], [120, 0]].forEach(([px, py]) => {
    c.beginPath(); c.arc(px, py, 8, 0, 7); c.fill();
  });
  c.restore();
}

function drawRoomScene(c, state, opts, hits) {
  const room = currentRoom(state);
  const pal = room.palette;
  const t = opts.frozen ? 2.2 : opts.now;
  // tilt: cover staging is frozen mid-flip; live play animates the turn.
  // -9° plus a left/down shift keeps the whole door panel (EXIT DOOR title,
  // 3 locks, keypad) inside the frame instead of clipping the top-right.
  let tilt = 0;
  if (opts.shot === 'cover') tilt = -9;
  else if (state.flipped) {
    const p = Math.min(1, Math.max(0, (opts.now - state.flipStartedAt) / 1.2));
    tilt = -9 * Math.sin(p * Math.PI * 0.72) - 3 * p;
    if (opts.frozen) tilt = -6;
  }
  const shake = (!opts.frozen && opts.now < state.shakeUntil)
    ? Math.sin(opts.now * 70) * 6 : 0;
  const shiftX = opts.shot === 'cover' ? -28 : 0;
  const shiftY = opts.shot === 'cover' ? 34 : 0;

  c.save();
  c.translate(W / 2 + shake + shiftX, 400 + shiftY);
  c.rotate(tilt * Math.PI / 180);
  c.translate(-W / 2, -400);
  // walls: back + side suggestion, saturated, uneasy
  const wallGrad = c.createLinearGradient(0, 60, 0, 690);
  wallGrad.addColorStop(0, pal.wall); wallGrad.addColorStop(1, pal.wall2);
  c.fillStyle = wallGrad; c.fillRect(-160, 40, W + 320, 560);
  // wallpaper diamonds
  c.fillStyle = 'rgba(255,255,255,0.10)';
  for (let gx = 0; gx < 16; gx++) for (let gy = 0; gy < 7; gy++) {
    const px = gx * 84 + (gy % 2) * 42, py = 96 + gy * 72;
    c.save(); c.translate(px, py); c.rotate(Math.PI / 4); c.fillRect(-11, -11, 22, 22); c.restore();
  }
  // wainscot + floor boards
  c.fillStyle = pal.trim; c.fillRect(-160, 596, W + 320, 10);
  const floorGrad = c.createLinearGradient(0, 606, 0, 720);
  floorGrad.addColorStop(0, pal.floor); floorGrad.addColorStop(1, '#4e2a16');
  c.fillStyle = floorGrad; c.fillRect(-160, 606, W + 320, 130);
  c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 3;
  for (let i = 0; i < 12; i++) {
    c.beginPath(); c.moveTo(i * 120 - 60, 606); c.lineTo(i * 120 - 110, 736); c.stroke();
  }
  // rug
  c.fillStyle = pal.rug;
  c.beginPath(); c.ellipse(520, 652, 360, 44, 0, 0, 7); c.fill();
  c.strokeStyle = pal.accent; c.lineWidth = 5;
  c.beginPath(); c.ellipse(520, 652, 322, 34, 0, 0, 7); c.stroke();
  // window with moon (left wall light)
  box(c, 540, 120, 130, 170, '#1a237e', '#ffb300', 6);
  c.fillStyle = '#fff9c4'; c.beginPath(); c.arc(628, 168, 24, 0, 7); c.fill();
  c.fillStyle = '#1a237e'; c.beginPath(); c.arc(640, 158, 21, 0, 7); c.fill();
  c.fillStyle = '#ffffff';
  [[566, 150], [592, 210], [640, 240], [566, 258]].forEach(([sx, sy]) => {
    c.beginPath(); c.arc(sx, sy, 3.4, 0, 7); c.fill();
  });
  c.strokeStyle = '#ffb300'; c.lineWidth = 5;
  c.beginPath(); c.moveTo(605, 120); c.lineTo(605, 290); c.stroke();
  c.beginPath(); c.moveTo(540, 205); c.lineTo(670, 205); c.stroke();

  // Furniture slides when the room flips (README promise): the sofa travels
  // furthest, other floor pieces shift a little, painting/lamp stay put.
  // Cover staging slides the sofa up-right, clear of the giant key's bow.
  const flipping = opts.shot === 'cover' || state.flipped;
  for (const spot of room.hotspots) {
    let drawSpot = spot;
    if (flipping && spot.kind !== 'painting' && spot.kind !== 'lamp') {
      const wantX = spot.kind === 'sofa' ? (opts.shot === 'cover' ? 64 : 56) : 36;
      const slideX = Math.min(wantX, Math.max(0, 952 - (spot.x + spot.w)));
      const slideY = spot.kind === 'sofa' ? (opts.shot === 'cover' ? -84 : -30) : -10;
      drawSpot = { ...spot, x: spot.x + slideX, y: spot.y + slideY };
      if (spot.kind === 'sofa') {
        // motion streaks trailing the sliding sofa
        c.strokeStyle = 'rgba(255,238,88,0.85)'; c.lineWidth = 6; c.lineCap = 'round';
        for (let i = 0; i < 3; i++) {
          const sy = drawSpot.y + 34 + i * 42;
          c.beginPath(); c.moveTo(drawSpot.x - 74 + i * 14, sy + 26);
          c.lineTo(drawSpot.x - 12 + i * 14, sy); c.stroke();
        }
      }
    }
    if (spot.kind === 'painting') drawPainting(c, drawSpot, room);
    else drawFurniture(c, drawSpot, pal, t);
    // hover / keyboard focus ring + label
    if (opts.hoverId === spot.id || opts.focusId === spot.id) {
      c.strokeStyle = '#ffee58'; c.lineWidth = 5;
      rr(c, drawSpot.x - 8, drawSpot.y - 8, drawSpot.w + 16, drawSpot.h + 16, 16); c.stroke();
      box(c, drawSpot.x + drawSpot.w / 2 - 105, drawSpot.y - 46, 210, 34, '#10233b', '#ffee58', 3);
      text(c, spot.label, drawSpot.x + drawSpot.w / 2, drawSpot.y - 28, 19, '#ffffff', 'center', 800);
    }
    hits.push({ id: spot.id, x: drawSpot.x, y: drawSpot.y, w: drawSpot.w, h: drawSpot.h, action: 'hotspot', data: spot.id, label: spot.label });
  }

  if (room.boss) {
    // red laser tripwires across the vault floor
    c.strokeStyle = 'rgba(255,40,40,0.85)'; c.lineWidth = 4;
    const flick = opts.frozen ? 0 : Math.sin(t * 9) * 8;
    c.beginPath(); c.moveTo(90, 640 + flick); c.lineTo(950, 560 - flick); c.stroke();
    c.beginPath(); c.moveTo(90, 560 - flick); c.lineTo(950, 648 + flick); c.stroke();
    c.fillStyle = '#ff5252';
    c.beginPath(); c.arc(90, 600, 10, 0, 7); c.fill();
    c.beginPath(); c.arc(950, 604, 10, 0, 7); c.fill();
  }

  drawDoorPanel(c, state, room, hits, t);

  // the cat-thief: hanging from the chandelier whenever the room has
  // flipped (cover staging and live play alike), else on the rug
  if (opts.shot === 'cover' || state.flipped) drawCat(c, 520, 206, 1.15, { hanging: true, t });
  else drawCat(c, 520, 606, 1.0, { t });

  // sparkles while flipped
  if (state.flipped || opts.shot === 'cover') {
    c.fillStyle = '#ffee58';
    for (let i = 0; i < 26; i++) {
      const px = (i * 173) % 1180 + 50;
      const py = 120 + ((i * 97) % 480) + (opts.frozen ? 0 : Math.sin(t * 3 + i) * 9);
      const s = 5 + (i % 3) * 3;
      c.save(); c.translate(px, py); c.rotate(i);
      c.fillRect(-s, -2, s * 2, 4); c.fillRect(-2, -s, 4, s * 2);
      c.restore();
    }
  }
  c.restore();

  // THE giant key, foreground, mid-turn on the cover / during a flip
  if (opts.shot === 'cover') {
    // Key bow sits right of the slid sofa so the sofa stays readable.
    drawGiantKey(c, 692, 396, -0.5, 1.25);
    shadowText(c, 'THE ROOM FLIPPED!', 470, 116, 54, '#ffee58');
  } else if (state.flipped && !opts.frozen && opts.now - state.flipStartedAt < 1.4) {
    const p = (opts.now - state.flipStartedAt) / 1.4;
    drawGiantKey(c, 620, 430, -0.9 + p * 1.5, 1.15);
  } else if (currentStage(state).type === 'flip' && !state.flipped) {
    drawGiantKey(c, 600, 470, -0.35 + Math.sin(t * 2) * 0.05, 0.72);
  }
}

function drawHud(c, state, opts, hits) {
  const room = currentRoom(state);
  // top banner: room, objective, timer / score / mode
  box(c, 0, -8, W, 74, '#10233b', null);
  c.fillStyle = room.palette.accent; c.fillRect(0, 64, W, 5);
  text(c, `ROOM ${state.roomIndex + 1}/12 · ${room.name}`, 22, 24, 27, '#ffffff', 'left', 900);
  text(c, room.objective, 22, 52, 19, '#ffe082', 'left', 700);
  const timer = state.mode === 'rush'
    ? `TIME ${fmtTime(rushLeft(state, opts.now))}`
    : `TIME ${fmtTime(elapsed(state, opts.now))}`;
  text(c, `${timer}   SCORE ${state.score}   ${state.mode.toUpperCase()}`,
    W - 22, 24, 24, state.mode === 'rush' && rushLeft(state, opts.now) < 30 ? '#ff5252' : '#ffffff', 'right', 900);
  text(c, `${HOUSES[room.house].name} · ${state.completed.length} escaped`,
    W - 22, 52, 18, '#b0bec5', 'right', 700);
  // message strip
  box(c, 0, 646, W, 42, 'rgba(16,35,59,0.94)', null);
  text(c, state.message, 22, 667, 21, '#ffffff', 'left', 700);
  // inventory bar
  box(c, 0, 688, W, 112, '#1b2f4a', null);
  c.fillStyle = room.palette.accent; c.fillRect(0, 688, W, 5);
  text(c, 'INVENTORY', 22, 716, 20, '#ffe082', 'left', 900);
  const items = state.inventory.slice(-6);
  if (!items.length) text(c, 'empty — search the furniture', 22, 756, 19, '#90a4ae', 'left', 700);
  items.forEach((item, i) => {
    const ix = 22 + i * 148;
    box(c, ix, 730, 138, 56, '#fff8e1', '#ffb300', 3);
    // little tool glyph: a key for the flip key, a hook/star otherwise
    c.strokeStyle = '#8d6e00'; c.lineWidth = 5;
    c.beginPath(); c.arc(ix + 22, 752, 11, 0, 7); c.stroke();
    c.beginPath(); c.moveTo(ix + 31, 760); c.lineTo(ix + 46, 776); c.stroke();
    c.beginPath(); c.moveTo(ix + 40, 770); c.lineTo(ix + 50, 766); c.stroke();
    // Balanced two lines, font shrunk to the chip: "Giant Brass" must end
    // inside the chip, never past its right edge.
    const lines = wrapTwoLines(item.label);
    lines.forEach((line, li) => {
      fitText(c, line, ix + 95, lines.length > 1 ? 748 + li * 22 : 759,
        16, '#263238', 'center', 800, 76);
    });
    hits.push({ id: `inv-${item.id}`, x: ix, y: 730, w: 138, h: 56, action: 'inventory', data: item, label: item.label });
  });
  // hint button: grey with countdown until the room has stalled
  const wait = hintWait(state, opts.now);
  const hx = W - 392;
  box(c, hx, 712, 176, 64, wait > 0 ? '#546e7a' : '#ffb300', wait > 0 ? '#37474f' : '#ffffff', 4);
  text(c, wait > 0 ? `HINT IN ${fmtTime(wait)}` : 'HINT READY!', hx + 88, 745, 22,
    wait > 0 ? '#cfd8dc' : '#263238', 'center', 900);
  hits.push({ id: 'hint', x: hx, y: 712, w: 176, h: 64, action: 'hint', label: 'Hint' });
  box(c, W - 200, 712, 84, 64, '#37474f', '#90a4ae', 3);
  text(c, 'MAP', W - 158, 745, 22, '#ffffff', 'center', 900);
  hits.push({ id: 'map', x: W - 200, y: 712, w: 84, h: 64, action: 'map', label: 'Map' });
  box(c, W - 104, 712, 84, 64, '#37474f', '#90a4ae', 3);
  text(c, 'RESET', W - 62, 745, 20, '#ffffff', 'center', 900);
  hits.push({ id: 'restart', x: W - 104, y: 712, w: 84, h: 64, action: 'restart', label: 'Restart room' });
  // centre banner (flip / alarm / boss); the vault banner shifts right and
  // shrinks so it never covers the clue painting's title
  if (state.banner && (opts.frozen || opts.now < state.bannerUntil) && opts.shot !== 'cover') {
    if (state.banner.includes('WARDEN')) shadowText(c, state.banner, 780, 102, 38, '#ffee58');
    else shadowText(c, state.banner, W / 2, 116, 52, '#ffee58');
  }
}

function drawMap(c, state, opts, hits) {
  const grad = c.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#0d4f57'); grad.addColorStop(0.55, '#283593'); grad.addColorStop(1, '#4a148c');
  c.fillStyle = grad; c.fillRect(0, 0, W, H);
  shadowText(c, 'ROOM FLIP', W / 2, 58, 64, '#ffee58');
  text(c, 'every key turns the room — pick a house, pick a room', W / 2, 104, 24, '#ffffff', 'center', 700);
  HOUSES.forEach((house, hi) => {
    const hx = 40 + hi * 408;
    box(c, hx, 132, 384, 448, 'rgba(16,35,59,0.88)', house.color, 5);
    text(c, house.name, hx + 192, 168, 31, '#ffffff', 'center', 900);
    text(c, house.tag, hx + 192, 198, 18, '#ffe082', 'center', 700);
    ROOMS.forEach((room, ri) => {
      if (room.house !== hi) return;
      const slot = ri - hi * 4;
      const ry = 224 + slot * 86;
      const done = state.completed.includes(ri);
      const open = ri <= state.unlocked;
      box(c, hx + 20, ry, 344, 72,
        done ? '#2e9e4f' : open ? room.palette.wall : '#37474f',
        ri === state.roomIndex ? '#ffee58' : '#10233b', ri === state.roomIndex ? 5 : 3);
      fitText(c, `${ri + 1}. ${room.name}`, hx + 38, ry + 26, 21, '#ffffff', 'left', 900,
        open ? 308 : 258);
      text(c, done ? 'ESCAPED ✓' : open ? (room.boss ? 'BOSS · 5 STAGES' : '3 LOCKS · FLIP TO EXIT') : 'LOCKED',
        hx + 38, ry + 52, 16, done ? '#e8f5e9' : '#ffe082', 'left', 800);
      // Small lock in the corner — never over the room name.
      if (!open) drawPadlock(c, hx + 320, ry + 34, false, '', '', { scale: 0.62 });
      hits.push({ id: `room-${ri}`, x: hx + 20, y: ry, w: 344, h: 72, action: 'room', data: ri, label: room.name });
    });
  });
  text(c, 'MODE', 40, 618, 22, '#ffe082', 'left', 900);
  MODES.forEach((mode, i) => {
    const mx = 40 + i * 308;
    const active = state.mode === mode.id;
    box(c, mx, 644, 292, 104, active ? '#ffb300' : 'rgba(16,35,59,0.9)', active ? '#ffffff' : '#90a4ae', 4);
    text(c, mode.name, mx + 146, 672, 28, active ? '#263238' : '#ffffff', 'center', 900);
    // Mode descriptions wrap to two fitted lines inside the box.
    wrapTwoLines(mode.tag).forEach((line, li) => {
      fitText(c, line, mx + 146, 704 + li * 23, 16,
        active ? '#4e342e' : '#b0bec5', 'center', 700, 264);
    });
    hits.push({ id: `mode-${mode.id}`, x: mx, y: 644, w: 292, h: 104, action: 'mode', data: mode.id, label: mode.name });
  });
  drawCat(c, 1180, 92, 0.8, { t: opts.now });
  drawGiantKey(c, 150, 86, -0.4, 0.42);
}

function drawTitle(c, state, opts, hits) {
  drawRoomScene(c, state, opts, []); // the room lives behind the title
  c.fillStyle = 'rgba(10,20,50,0.45)'; c.fillRect(0, 0, W, H);
  shadowText(c, 'ROOM FLIP', W / 2, 196, 110, '#ffee58');
  shadowText(c, 'every key turns the room', W / 2, 268, 40, '#ffffff');
  text(c, '12 rooms · 3 houses · keypads, dials & runes · one giant brass key',
    W / 2, 322, 25, '#ffe082', 'center', 800);
  box(c, W / 2 - 190, 372, 380, 84, '#ffb300', '#ffffff', 5);
  text(c, '▶  PLAY', W / 2, 415, 40, '#263238', 'center', 900);
  hits.push({ id: 'play', x: W / 2 - 190, y: 372, w: 380, h: 84, action: 'play', label: 'Play' });
  box(c, W / 2 - 190, 478, 380, 64, '#10233b', '#90a4ae', 4);
  text(c, 'HOUSES & MODES', W / 2, 511, 28, '#ffffff', 'center', 900);
  hits.push({ id: 'map', x: W / 2 - 190, y: 478, w: 380, h: 64, action: 'map', label: 'Houses and modes' });
  text(c, 'Click furniture to search · read the clue painting · flip gravity to exit',
    W / 2, 596, 22, '#ffffff', 'center', 700);
  text(c, 'Keys: Tab cycle · Enter use · digits keypad · H hint · M map · R reset',
    W / 2, 632, 20, '#b0bec5', 'center', 700);
  drawCat(c, W / 2 + 330, 420, 1.3, { t: opts.now });
}

function drawWin(c, state, opts, hits) {
  drawRoomScene(c, state, { ...opts, shot: 'cover' }, []);
  c.fillStyle = 'rgba(10,20,50,0.5)'; c.fillRect(0, 0, W, H);
  shadowText(c, 'YOU FLIPPED EVERY ROOM!', W / 2, 230, 66, '#ffee58');
  text(c, `All 12 rooms escaped · score ${state.score} · ${state.attempts} wrong tries · ${state.hintsUsed} hints`,
    W / 2, 306, 27, '#ffffff', 'center', 800);
  text(c, 'The Warden is still looking for his vault. It is on the ceiling now.',
    W / 2, 350, 24, '#ffe082', 'center', 700);
  box(c, W / 2 - 200, 420, 400, 80, '#ffb300', '#ffffff', 5);
  text(c, 'PLAY AGAIN', W / 2, 461, 36, '#263238', 'center', 900);
  hits.push({ id: 'again', x: W / 2 - 200, y: 420, w: 400, h: 80, action: 'again', label: 'Play again' });
  box(c, W / 2 - 200, 524, 400, 64, '#10233b', '#90a4ae', 4);
  text(c, 'HOUSES & MODES', W / 2, 557, 28, '#ffffff', 'center', 900);
  hits.push({ id: 'map', x: W / 2 - 200, y: 524, w: 400, h: 64, action: 'map', label: 'Houses and modes' });
  drawCat(c, W / 2, 668, 1.2, { t: opts.now });
}

// opts: {now, hoverId, focusId, shot, frozen} — shot staging is frozen and
// deterministic so screenshots always show the same composed moment.
export function draw(c, state, opts = {}) {
  const o = { now: 0, hoverId: null, focusId: null, shot: null, frozen: false, ...opts };
  const hits = [];
  c.clearRect(0, 0, W, H);
  if (state.screen === 'map') {
    drawMap(c, state, o, hits);
  } else if (state.screen === 'title') {
    drawTitle(c, state, o, hits);
  } else if (state.screen === 'win') {
    drawWin(c, state, o, hits);
  } else {
    drawRoomScene(c, state, o, hits);
    drawHud(c, state, o, hits);
  }
  return hits;
}
