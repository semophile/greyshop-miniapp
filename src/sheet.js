// Product page: slides up from the tapped card (its photo flies into the gallery),
// swipe down or Telegram's Back button to close.

import { esc, rub, settled } from './util.js';
import { haptic, backButton, openTelegramLink } from './tg.js';
import { cachedThumb, loadThumb, loadFull } from './images.js';
import { openViewer, viewerOpen } from './zoom.js';
import { startPeek, peeking } from './peek.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sheet = document.querySelector('.sheet');
const backdrop = document.querySelector('.sheet-backdrop');

let current = null;
let ctx = null; // { manager, channel, isAdmin, onEdit }

export const initSheet = (c) => { ctx = c; };
export const isOpen = () => current !== null;

function buyText(p) {
  const bits = [p.size && `размер ${p.size}`, p.price != null && rub(p.price)].filter(Boolean).join(', ');
  return `Привет, хочу купить: ${p.title}${bits ? ` (${bits})` : ''}\n${p.link || `https://t.me/${ctx.channel}`}`;
}

function render(p) {
  const photos = p.photos.length ? p.photos : [{ id: 0 }];
  const facts = [
    p.size && `<div><dt>Размер</dt><dd>${esc(p.size)}</dd></div>`,
    p.cond && `<div><dt>Состояние</dt><dd>${esc(p.cond)}</dd></div>`,
  ].filter(Boolean).join('');

  sheet.innerHTML = `
    <div class="sheet-scroll">
      <div class="gallery">
        <div class="gallery-track">
          ${photos.map((ph, i) => `<figure class="slide"><img data-photo="${ph.id}" alt="${esc(p.title)}, фото ${i + 1}" ${ph.id ? '' : 'class="is-failed"'} /></figure>`).join('')}
        </div>
        ${photos.length > 1 ? `<div class="dots">${photos.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : ''}
        <button type="button" class="sheet-close" aria-label="Закрыть">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17" /></svg>
        </button>
      </div>
      <div class="sheet-body">
        <h2 class="p-brand">${esc(p.brand || p.title)}</h2>
        ${p.brand && p.kind ? `<p class="p-kind">${esc(p.kind)}</p>` : ''}
        ${facts ? `<dl class="facts">${facts}</dl>` : ''}
        ${p.condNote ? `<p class="p-note">${esc(p.condNote)}</p>` : ''}
        ${p.descr?.length ? `<ul class="p-descr">${p.descr.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>` : ''}
        ${p.link ? `<a class="p-post" href="${esc(p.link)}">Открыть пост в канале</a>` : ''}
        ${ctx.isAdmin ? '<button type="button" class="p-edit">Редактировать в админке</button>' : ''}
      </div>
    </div>
    <footer class="buybar">
      <div class="buybar-price">${rub(p.price)}</div>
      <button type="button" class="buy">
        <svg class="buy-brush" viewBox="0 0 300 64" preserveAspectRatio="none" aria-hidden="true">
          <path d="M9 9 48 5l70 3 78-5 98 2-7 10 9 8-9 9 10 9-10 8 6 11-96-3-74 4-68-3-58 4 7-10-9-9 8-9-10-9 9-9z" />
        </svg>
        <span>Купить</span>
      </button>
      <p class="buybar-hint">Откроется чат с @${esc(ctx.manager)}</p>
    </footer>`;

  sheet.querySelectorAll('img[data-photo]').forEach((img, i) => {
    const id = Number(img.dataset.photo);
    if (!id) return;
    const t = cachedThumb(id);
    if (t) {
      img.src = t;
      img.classList.add('is-loaded');
    }
    if (i < 2) upgrade(img, id);
  });
}

function upgrade(img, id) {
  if (img.dataset.full) return;
  img.dataset.full = '1';
  if (!img.src) {
    loadThumb(id).then((u) => {
      if (!img.dataset.big) { img.src = u; img.classList.add('is-loaded'); }
    }).catch(() => {});
  }
  loadFull(id).then((u) => {
    img.dataset.big = '1';
    img.src = u;
    img.classList.add('is-loaded');
  }).catch(() => {
    if (!img.src) img.classList.add('is-failed');
  });
}

function wire(p) {
  const track = sheet.querySelector('.gallery-track');
  const dots = [...sheet.querySelectorAll('.dots i')];
  const imgs = [...sheet.querySelectorAll('img[data-photo]')];
  let last = 0;
  track.addEventListener('scroll', () => {
    const i = Math.round(track.scrollLeft / track.clientWidth);
    if (i !== last) {
      last = i;
      haptic.select();
      dots.forEach((d, k) => d.classList.toggle('on', k === i));
      [i, i + 1].forEach((k) => imgs[k] && upgrade(imgs[k], Number(imgs[k].dataset.photo)));
    }
  }, { passive: true });

  // photos: two fingers = zoom in place (springs back on release); a tap = full-screen viewer
  const realPhotos = p.photos.filter((ph) => ph.id);
  const currentIndex = () => Math.round(track.scrollLeft / track.clientWidth);
  const fromSlide = (i) => {
    const slide = track.children[i];
    return {
      rect: slide.getBoundingClientRect(),
      img: slide.querySelector('img.is-loaded'),
      onClose: (j) => { if (j !== currentIndex()) track.scrollLeft = j * track.clientWidth; },
    };
  };
  track.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 2 || viewerOpen() || peeking()) return;
    const slide = track.children[currentIndex()];
    const img = slide?.querySelector('img.is-loaded');
    if (img && startPeek(slide, img, [e.touches[0], e.touches[1]])) e.preventDefault();
  }, { passive: false });
  track.addEventListener('click', (e) => {
    if (!e.target.closest('.slide') || !realPhotos.length || viewerOpen() || peeking()) return;
    const i = currentIndex();
    openViewer(realPhotos, i, { from: fromSlide(i) });
  });

  sheet.querySelector('.sheet-close').addEventListener('click', () => close());

  sheet.querySelector('.buy').addEventListener('click', () => {
    haptic.medium();
    openTelegramLink(`https://t.me/${ctx.manager}?text=${encodeURIComponent(buyText(p))}`);
  });

  const post = sheet.querySelector('.p-post');
  post?.addEventListener('click', (e) => {
    e.preventDefault();
    haptic.tap();
    openTelegramLink(p.link);
  });

  sheet.querySelector('.p-edit')?.addEventListener('click', async () => {
    await close();
    ctx.onEdit(p);
  });

  // swipe down (from the top of the page) to close.
  // The direction is decided once, after the first ~10px: a sideways swipe through the
  // photos (which always drifts a little vertically) must never move the page.
  const scroller = sheet.querySelector('.sheet-scroll');
  let start = null;   // { x, y } while a touch may still become a close-drag
  let dragging = false;
  let dy = 0;
  const reset = () => {
    start = null;
    if (dragging) sheet.style.transform = '';
    dragging = false;
  };
  scroller.addEventListener('touchstart', (e) => {
    dragging = false;
    dy = 0;
    start = scroller.scrollTop <= 0 && e.touches.length === 1 && !viewerOpen()
      ? { x: e.touches[0].clientX, y: e.touches[0].clientY }
      : null;
  }, { passive: true });
  scroller.addEventListener('touchmove', (e) => {
    if (!start) return;
    if (e.touches.length > 1 || viewerOpen() || peeking()) return reset();
    const mx = e.touches[0].clientX - start.x;
    const my = e.touches[0].clientY - start.y;
    if (!dragging) {
      if (Math.hypot(mx, my) < 10) return;
      // only a clearly downward drag closes the page; anything else is ignored for good
      if (my > 0 && my > Math.abs(mx) * 1.5) dragging = true;
      else { start = null; return; }
    }
    dy = Math.max(0, my);
    sheet.style.transform = `translateY(${dy * 0.85}px)`;
  }, { passive: true });
  scroller.addEventListener('touchend', () => {
    if (!dragging) { start = null; return; }
    start = null;
    dragging = false;
    if (dy > 110) close();
    else sheet.animate([{ transform: sheet.style.transform || 'none' }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.16,1,.3,1)' });
    sheet.style.transform = '';
  });
  scroller.addEventListener('touchcancel', reset);
}

const onBack = () => close();

export function open(p, fromImg) {
  if (current) return;
  current = p;
  render(p);
  wire(p);
  sheet.hidden = false;
  backdrop.hidden = false;
  document.documentElement.classList.add('is-locked');
  backButton.show(onBack);
  haptic.tap();
  if (reduce) return;

  backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, fill: 'both' });
  sheet.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.16,1,.3,1)' });

  // the card photo flies into the gallery
  const target = sheet.querySelector('.slide img');
  if (fromImg?.src && target) {
    const a = fromImg.getBoundingClientRect();
    const b = sheet.querySelector('.slide').getBoundingClientRect();
    const ghost = fromImg.cloneNode();
    ghost.className = 'ghost-img';
    Object.assign(ghost.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px` });
    document.body.append(ghost);
    target.style.opacity = '0';
    const sx = b.width / a.width;
    const sy = b.height / a.height;
    settled(ghost.animate([
      { transform: 'none', borderRadius: '14px' },
      { transform: `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(${sx}, ${sy})`, borderRadius: '0px' },
    ], { duration: 460, easing: 'cubic-bezier(.3,.9,.25,1)', fill: 'forwards' })).then(() => {
      target.style.opacity = '';
      ghost.remove();
    });
  }
}

export async function close() {
  if (!current) return;
  current = null;
  backButton.hide(onBack);
  document.documentElement.classList.remove('is-locked');
  if (!reduce) {
    const cur = getComputedStyle(sheet).transform;
    await Promise.all([
      settled(sheet.animate([{ transform: cur === 'none' ? 'none' : cur }, { transform: 'translateY(100%)' }], { duration: 300, easing: 'cubic-bezier(.4,0,1,1)' })),
      settled(backdrop.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' })),
    ]);
  }
  sheet.hidden = true;
  backdrop.hidden = true;
  sheet.innerHTML = '';
  sheet.style.transform = '';
  sheet.getAnimations().forEach((a) => a.cancel());
  backdrop.getAnimations().forEach((a) => a.cancel());
}

backdrop.addEventListener('click', () => close());
