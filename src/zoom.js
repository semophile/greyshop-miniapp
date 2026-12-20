// Full-screen photo viewer with pinch-zoom.
// • Two fingers on a product photo → the photo lifts out of the page exactly where it
//   was and the same gesture keeps zooming (no jump, no second gesture needed).
// • Tap a photo → the viewer opens from that photo.
// • In the viewer: pinch up to 5×, drag to look around, double-tap to zoom in/out,
//   swipe sideways for the next photo, swipe down (or Back) to close.
// • Desktop: wheel / trackpad pinch to zoom, drag to pan, double-click, ←/→/Esc.

import { haptic, backButton } from './tg.js';
import { cachedThumb, loadThumb, loadFull } from './images.js';

const MAX = 5;
const DOUBLE = 2.6;
const EASE = 'cubic-bezier(.2,.9,.25,1)';
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

let v = null; // the open viewer

const dist = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
const mid = (a, b) => ({ x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 });

// ---------- geometry ----------
function layout() {
  const vw = v.el.clientWidth;
  const vh = v.el.clientHeight;
  v.slides.forEach((sl) => {
    const a = sl.aspect || 0.8;
    let W = vw;
    let H = vw / a;
    if (H > vh) { H = vh; W = vh * a; }
    sl.base = { L: (vw - W) / 2, T: (vh - H) / 2, W, H };
    Object.assign(sl.wrap.style, { left: `${sl.base.L}px`, top: `${sl.base.T}px`, width: `${W}px`, height: `${H}px` });
  });
  v.vw = vw;
  v.vh = vh;
}

const cur = () => v.slides[v.i];

/** Legal position for a given zoom: the photo can't be dragged away from the screen edges. */
function bounds(s, tx, ty) {
  const { L, T, W, H } = cur().base;
  const Ws = W * s;
  const Hs = H * s;
  const x = Ws <= v.vw ? (v.vw - Ws) / 2 - L : Math.min(-L, Math.max(v.vw - Ws - L, tx));
  const y = Hs <= v.vh ? (v.vh - Hs) / 2 - T : Math.min(-T, Math.max(v.vh - Hs - T, ty));
  return { x, y };
}

function apply(animate = false) {
  const w = cur().wrap;
  w.style.transition = animate && !reduce ? `transform .28s ${EASE}` : 'none';
  w.style.transform = `translate3d(${v.tx}px, ${v.ty}px, 0) scale(${v.s})`;
  v.el.classList.toggle('is-zoomed', v.s > 1.01);
}

function settle() {
  let { s } = v;
  if (s < 1) s = 1;
  if (s > MAX) {
    // shrink back to MAX around the screen centre of the photo
    const cx = v.vw / 2;
    const cy = v.vh / 2;
    const { L, T } = cur().base;
    v.tx = cx - L - ((cx - L - v.tx) / v.s) * MAX;
    v.ty = cy - T - ((cy - T - v.ty) / v.s) * MAX;
    s = MAX;
  }
  v.s = s;
  const b = bounds(s, v.tx, v.ty);
  v.tx = b.x;
  v.ty = b.y;
  apply(true);
}

/** Zoom to `s` keeping the photo point under (px, py) in place. */
function zoomAt(px, py, s, animate) {
  const { L, T } = cur().base;
  const cx = (px - L - v.tx) / v.s;
  const cy = (py - T - v.ty) / v.s;
  v.s = s;
  v.tx = px - L - cx * s;
  v.ty = py - T - cy * s;
  if (animate) settle();
  else apply();
}

function resetSlide(sl) {
  sl.wrap.style.transition = 'none';
  sl.wrap.style.transform = 'none';
}

// ---------- touch ----------
let g = null; // current gesture

function startPinch(t1, t2) {
  g = { type: 'pinch', d0: dist(t1, t2), m0: mid(t1, t2), s0: v.s, tx0: v.tx, ty0: v.ty };
  v.el.classList.add('is-zoomed');
}

function onTouchStart(e) {
  if (!v || e.target.closest('.zv-close')) return;
  if (e.touches.length >= 2) {
    startPinch(e.touches[0], e.touches[1]);
    return;
  }
  const t = e.touches[0];
  g = { type: v.s > 1.01 ? 'pan' : 'idle', x0: t.clientX, y0: t.clientY, tx0: v.tx, ty0: v.ty, t0: Date.now(), moved: false };
}

function onTouchMove(e) {
  if (!v || !g) return;
  if (g.type === 'pinch') {
    if (e.touches.length < 2) return;
    e.preventDefault();
    const d = dist(e.touches[0], e.touches[1]);
    const m = mid(e.touches[0], e.touches[1]);
    let s = g.s0 * (d / g.d0);
    // soft limits: you can over-pinch a little, it springs back on release
    if (s > MAX) s = MAX + (s - MAX) * 0.3;
    if (s < 1 && g.s0 >= 1) s = 1 - (1 - s) * 0.5;
    const { L, T } = cur().base;
    const cx = (g.m0.x - L - g.tx0) / g.s0;
    const cy = (g.m0.y - T - g.ty0) / g.s0;
    v.s = s;
    v.tx = m.x - L - cx * s;
    v.ty = m.y - T - cy * s;
    apply();
    return;
  }
  const t = e.touches[0];
  const dx = t.clientX - g.x0;
  const dy = t.clientY - g.y0;
  if (Math.abs(dx) > 6 || Math.abs(dy) > 6) g.moved = true;
  if (g.type === 'pan') {
    e.preventDefault();
    const b = bounds(v.s, g.tx0 + dx, g.ty0 + dy);
    // rubber band past the edges
    v.tx = b.x + (g.tx0 + dx - b.x) * 0.35;
    v.ty = b.y + (g.ty0 + dy - b.y) * 0.35;
    apply();
    return;
  }
  if (g.type === 'idle' && g.moved) {
    // decide once: vertical drag down = close, otherwise let the photos scroll sideways
    g.type = dy > 0 && Math.abs(dy) > Math.abs(dx) * 1.2 ? 'dismiss' : 'scroll';
  }
  if (g.type === 'dismiss') {
    e.preventDefault();
    const k = Math.max(0, dy);
    v.track.style.transform = `translateY(${k}px) scale(${1 - Math.min(k / v.vh, 0.25) * 0.4})`;
    v.el.style.setProperty('--bg', String(Math.max(0, 1 - k / 400)));
  }
}

let lastTap = 0;
let lastTapPos = null;

function onTouchEnd(e) {
  if (!v || !g) return;
  if (g.type === 'pinch') {
    if (e.touches.length === 1) {
      // one finger lifted: keep going as a drag, without a jump
      const t = e.touches[0];
      g = { type: 'pan', x0: t.clientX, y0: t.clientY, tx0: v.tx, ty0: v.ty, t0: Date.now(), moved: true };
      return;
    }
    g = null;
    const shrinkCloses = v.closeOnShrink;
    v.closeOnShrink = false;
    // pinched in on the very first gesture → put the photo back
    if (v.s < 0.85 && shrinkCloses) return close();
    settle();
    return;
  }
  if (e.touches.length) return;
  const gest = g;
  g = null;
  if (gest.type === 'dismiss') {
    const dy = e.changedTouches[0].clientY - gest.y0;
    if (dy > 110) return close();
    v.track.style.transition = reduce ? 'none' : `transform .25s ${EASE}`;
    v.track.style.transform = 'none';
    v.el.style.setProperty('--bg', '1');
    setTimeout(() => { if (v) v.track.style.transition = ''; }, 260);
    return;
  }
  if (gest.type === 'pan') settle();
  // double tap → zoom in on that spot, or back out
  if (!gest.moved && Date.now() - gest.t0 < 300) {
    const p = { x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY };
    if (Date.now() - lastTap < 320 && lastTapPos && Math.hypot(p.x - lastTapPos.x, p.y - lastTapPos.y) < 40) {
      lastTap = 0;
      haptic.tap();
      if (v.s > 1.01) { v.s = 1; v.tx = 0; v.ty = 0; settle(); } else zoomAt(p.x, p.y, DOUBLE, true);
    } else {
      lastTap = Date.now();
      lastTapPos = p;
    }
  }
}

// ---------- mouse / keyboard (Telegram Desktop & Web) ----------
function onWheel(e) {
  if (!v) return;
  e.preventDefault();
  const s = Math.min(MAX, Math.max(1, v.s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002))));
  zoomAt(e.clientX, e.clientY, s, false);
  clearTimeout(v.wheelT);
  v.wheelT = setTimeout(() => v && settle(), 150);
}
let drag = null;
function onMouseDown(e) {
  if (!v || e.button !== 0 || v.s <= 1.01 || e.target.closest('.zv-close')) return;
  e.preventDefault();
  drag = { x0: e.clientX, y0: e.clientY, tx0: v.tx, ty0: v.ty };
}
function onMouseMove(e) {
  if (!v || !drag) return;
  const b = bounds(v.s, drag.tx0 + e.clientX - drag.x0, drag.ty0 + e.clientY - drag.y0);
  v.tx = b.x;
  v.ty = b.y;
  apply();
}
const onMouseUp = () => { drag = null; };
function onDblClick(e) {
  if (!v || e.target.closest('.zv-close')) return;
  if (v.s > 1.01) { v.s = 1; v.tx = 0; v.ty = 0; settle(); } else zoomAt(e.clientX, e.clientY, DOUBLE, true);
}
function onKey(e) {
  if (!v) return;
  if (e.key === 'Escape') close();
  if (e.key === 'ArrowRight') goTo(v.i + 1);
  if (e.key === 'ArrowLeft') goTo(v.i - 1);
}
const blockGesture = (e) => e.preventDefault(); // iOS: no page zoom behind the viewer

function goTo(i) {
  if (i < 0 || i >= v.slides.length) return;
  v.track.scrollTo({ left: i * v.vw, behavior: reduce ? 'auto' : 'smooth' });
}

function onScroll() {
  const i = Math.round(v.track.scrollLeft / v.vw);
  if (i === v.i || i < 0 || i >= v.slides.length) return;
  resetSlide(cur());
  v.i = i;
  v.s = 1;
  v.tx = 0;
  v.ty = 0;
  v.el.classList.remove('is-zoomed');
  v.count.textContent = `${i + 1} / ${v.slides.length}`;
  haptic.select();
  // a fast flick can skip slides: make sure the one we landed on and its neighbours load
  [i, i + 1, i - 1].forEach(loadSlide);
}

function loadSlide(i) {
  const sl = v?.slides[i];
  if (!sl || sl.loading) return;
  sl.loading = true;
  const set = (url) => {
    if (!sl.img.dataset.big) sl.img.src = url;
  };
  const t = cachedThumb(sl.id);
  if (t) set(t);
  else loadThumb(sl.id).then(set).catch(() => {});
  loadFull(sl.id).then((url) => {
    sl.img.dataset.big = '1';
    sl.img.src = url;
  }).catch(() => {});
}

// ---------- open / close ----------
const onBack = () => close();

/**
 * @param photos  [{ id, w, h }]
 * @param index   which photo
 * @param from    { rect, img } — the gallery photo it opens from (for a seamless start)
 * @param touches two Touch objects if the viewer is opened by a pinch
 */
export function openViewer(photos, index, { from, touches } = {}) {
  if (v || !photos.length) return;
  const el = document.createElement('div');
  el.className = 'zv';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Фото');
  el.innerHTML = `
    <div class="zv-track">${photos.map(() => '<div class="zv-slide"><div class="zv-img"><img alt="" draggable="false" /></div></div>').join('')}</div>
    <div class="zv-count">${index + 1} / ${photos.length}</div>
    <button type="button" class="zv-close" aria-label="Закрыть"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17" /></svg></button>`;
  document.body.append(el);

  v = {
    el,
    track: el.querySelector('.zv-track'),
    count: el.querySelector('.zv-count'),
    slides: [...el.querySelectorAll('.zv-slide')].map((node, k) => ({
      id: photos[k].id,
      aspect: photos[k].w && photos[k].h ? photos[k].w / photos[k].h : 0,
      wrap: node.querySelector('.zv-img'),
      img: node.querySelector('img'),
    })),
    i: index,
    s: 1,
    tx: 0,
    ty: 0,
    closeOnShrink: false,
  };
  if (photos.length < 2) v.count.hidden = true;
  layout();
  v.track.scrollLeft = index * v.vw;
  v.slides.forEach((sl, k) => {
    sl.img.addEventListener('load', () => {
      if (!sl.aspect && sl.img.naturalWidth) {
        sl.aspect = sl.img.naturalWidth / sl.img.naturalHeight;
        layout();
      }
    });
    if (Math.abs(k - index) <= 1) loadSlide(k);
  });
  if (from?.img?.src) cur().img.src = from.img.src;

  // start exactly where the photo was on the page (object-fit: cover math)
  if (from?.rect) {
    const { L, T, W } = cur().base;
    const a = cur().aspect || from.rect.width / from.rect.height;
    const r = from.rect;
    let rw = r.width;
    let rh = r.width / a;
    if (rh < r.height) { rh = r.height; rw = r.height * a; }
    v.s = rw / W;
    v.tx = r.left + (r.width - rw) / 2 - L;
    v.ty = r.top + (r.height - rh) / 2 - T;
    apply();
  }

  el.style.setProperty('--bg', '0');
  requestAnimationFrame(() => {
    if (!v) return;
    el.classList.add('is-open');
    el.style.setProperty('--bg', '1');
  });

  if (touches) {
    // keep the very same two-finger gesture going
    v.closeOnShrink = true;
    startPinch(touches[0], touches[1]);
  } else if (from?.rect) {
    v.s = 1; v.tx = 0; v.ty = 0;
    apply(true);
  }

  backButton.show(onBack);
  haptic.tap();
  el.querySelector('.zv-close').addEventListener('click', close);
  v.track.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('touchstart', onTouchStart, { passive: true });
  window.addEventListener('touchmove', onTouchMove, { passive: false });
  window.addEventListener('touchend', onTouchEnd);
  window.addEventListener('touchcancel', onTouchEnd);
  el.addEventListener('wheel', onWheel, { passive: false });
  el.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);
  el.addEventListener('dblclick', onDblClick);
  window.addEventListener('keydown', onKey);
  document.addEventListener('gesturestart', blockGesture);
  window.addEventListener('resize', onResize);
  v.onClose = from?.onClose;
}

function onResize() {
  if (!v) return;
  layout();
  v.track.scrollLeft = v.i * v.vw;
  settle();
}

export function close() {
  if (!v) return;
  const { el, i } = v;
  const done = v.onClose;
  window.removeEventListener('touchstart', onTouchStart);
  window.removeEventListener('touchmove', onTouchMove);
  window.removeEventListener('touchend', onTouchEnd);
  window.removeEventListener('touchcancel', onTouchEnd);
  window.removeEventListener('mousemove', onMouseMove);
  window.removeEventListener('mouseup', onMouseUp);
  window.removeEventListener('keydown', onKey);
  window.removeEventListener('resize', onResize);
  document.removeEventListener('gesturestart', blockGesture);
  backButton.hide(onBack);
  v = null;
  g = null;
  drag = null;
  done?.(i);
  el.classList.remove('is-open');
  el.classList.add('is-closing');
  setTimeout(() => el.remove(), reduce ? 0 : 220);
}

export const viewerOpen = () => v !== null;
