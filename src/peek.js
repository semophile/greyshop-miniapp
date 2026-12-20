// "Peek" zoom, Instagram-style: pinch a product photo and it grows right where it is,
// above the page, following your fingers; let go and it springs back into the card.
// (The full-screen viewer with the counter opens only on a tap — see zoom.js.)

import { haptic } from './tg.js';
import { settled } from './util.js';

const MAX = 4;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

let p = null; // the active peek

const dist = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
const mid = (a, b) => ({ x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 });

export const peeking = () => p !== null;

/**
 * @param box   the element the photo sits in (its rect is where the photo is on screen)
 * @param img   the loaded <img> to lift
 * @param touches the two Touch objects that started the pinch
 */
export function startPeek(box, img, touches) {
  if (p || !img?.src) return false;
  const r = box.getBoundingClientRect();
  const shade = document.createElement('div');
  shade.className = 'peek-shade';
  const ghost = document.createElement('div');
  ghost.className = 'peek';
  Object.assign(ghost.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  const clone = document.createElement('img');
  clone.src = img.src;
  clone.alt = '';
  ghost.append(clone);
  document.body.append(shade, ghost);
  img.style.visibility = 'hidden';

  const m0 = mid(touches[0], touches[1]);
  p = {
    ghost, shade, img, r,
    d0: dist(touches[0], touches[1]),
    cx: m0.x - r.left, // the photo point under the fingers stays under them
    cy: m0.y - r.top,
    s: 1, tx: 0, ty: 0,
  };
  window.addEventListener('touchmove', onMove, { passive: false });
  window.addEventListener('touchend', onEnd);
  window.addEventListener('touchcancel', onEnd);
  return true;
}

function render() {
  p.ghost.style.transform = `translate3d(${p.tx}px, ${p.ty}px, 0) scale(${p.s})`;
  p.shade.style.opacity = String(Math.min(0.6, (p.s - 1) * 0.45));
}

function onMove(e) {
  if (!p) return;
  e.preventDefault(); // no page scroll / browser zoom while peeking
  if (e.touches.length < 2) return;
  const d = dist(e.touches[0], e.touches[1]);
  const m = mid(e.touches[0], e.touches[1]);
  let s = d / p.d0;
  if (s < 1) s = 1 - (1 - s) * 0.25;            // pinching in barely shrinks it
  if (s > MAX) s = MAX + (s - MAX) * 0.25;      // soft cap
  p.s = s;
  p.tx = m.x - p.r.left - p.cx * s;
  p.ty = m.y - p.r.top - p.cy * s;
  render();
}

async function onEnd(e) {
  if (!p || e.touches.length >= 2) return;
  // a finger lifted → spring back into the card
  const cur = p;
  p = null;
  window.removeEventListener('touchmove', onMove);
  window.removeEventListener('touchend', onEnd);
  window.removeEventListener('touchcancel', onEnd);
  if (cur.s > 1.05) haptic.tap();
  if (!reduce) {
    const from = cur.ghost.style.transform || 'none';
    await Promise.all([
      settled(cur.ghost.animate([{ transform: from }, { transform: 'translate3d(0,0,0) scale(1)' }],
        { duration: 340, easing: 'cubic-bezier(.25,1.35,.45,1)', fill: 'forwards' }), 600),
      settled(cur.shade.animate([{ opacity: cur.shade.style.opacity || 0 }, { opacity: 0 }],
        { duration: 260, easing: 'ease-out', fill: 'forwards' }), 600),
    ]);
  }
  cur.img.style.visibility = '';
  cur.ghost.remove();
  cur.shade.remove();
}
