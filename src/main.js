import '@fontsource/golos-text/cyrillic-400.css';
import '@fontsource/golos-text/latin-400.css';
import '@fontsource/golos-text/cyrillic-500.css';
import '@fontsource/golos-text/latin-500.css';
import '@fontsource/golos-text/cyrillic-600.css';
import '@fontsource/golos-text/latin-600.css';
import '@fontsource/dela-gothic-one/cyrillic-400.css';
import '@fontsource/dela-gothic-one/latin-400.css';
import './styles.css';

import { setupTelegram, inTelegram, haptic, startParam, openTelegramLink } from './tg.js';
import { call, demo } from './api.js';
import { observeThumbs } from './images.js';
import { runSplash } from './splash.js';
import { initSheet, open as openSheet, isOpen } from './sheet.js';
import { initAdmin, openAdmin } from './admin.js';
import { esc, rub, norm, translit } from './util.js';

const $ = (s) => document.querySelector(s);
const grid = $('.grid');
const chipsEl = $('.chips');
const stateEl = $('.state');
const input = $('.search input');
const clearBtn = $('.search-clear');
const sortBtn = $('.sort-btn');
const sortMenu = $('.sort-menu');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

const SORT_LABEL = { new: 'Новые', cheap: 'Дешевле', expensive: 'Дороже' };
const CACHE_KEY = 'gs:catalog:v1';
const NEW_FOR = 3 * 24 * 3600;

const state = {
  data: null,       // catalog endpoint response
  status: 'loading', // loading | ready | error | outside
  q: '',
  cat: 'all',
  sort: 'new',
  revealed: false,
};

setupTelegram();

// ---------- data ----------
function readCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY));
  } catch {
    return null;
  }
}

async function load() {
  if (!inTelegram && !demo) {
    state.status = 'outside';
    return render();
  }
  if (!state.data) {
    const cached = !demo && readCache();
    if (cached?.products) {
      state.data = cached;
      state.status = 'ready';
    }
  }
  try {
    const fresh = await call('catalog');
    state.data = fresh;
    state.status = 'ready';
    if (!demo) try { localStorage.setItem(CACHE_KEY, JSON.stringify(fresh)); } catch { /* full */ }
  } catch (err) {
    console.error(err);
    if (!state.data) state.status = 'error';
  }
  render();
  maybeOpenFromLink();
}

// ---------- filtering ----------
function visible() {
  const items = state.data?.products ?? [];
  const q = norm(state.q);
  const qt = translit(state.q);
  let list = items.filter((p) => {
    if (state.cat !== 'all' && p.category !== state.cat) return false;
    if (!q) return true;
    const hay = norm([p.brand, p.kind, p.title, p.size, ...(p.descr ?? [])].join(' '));
    return hay.includes(q) || translit(hay).includes(qt);
  });
  const price = (p, dir) => (p.price == null ? dir * Infinity : p.price);
  if (state.sort === 'cheap') list = [...list].sort((a, b) => price(a, 1) - price(b, 1));
  if (state.sort === 'expensive') list = [...list].sort((a, b) => price(b, -1) - price(a, -1));
  return list;
}

// ---------- rendering ----------
function card(p, i) {
  const ph = p.photos[0];
  const now = Date.now() / 1000;
  // admin choice wins; otherwise "new" for the first 3 days
  const fresh = p.badge === 'on' || (p.badge !== 'off' && now - p.createdAt < NEW_FOR);
  return `
    <button type="button" class="card" data-id="${p.id}" style="--i:${i}">
      <span class="card-photo">
        ${ph ? `<img data-thumb="${ph.id}" data-cover alt="" />` : '<img class="is-failed" alt="" />'}
        ${p.size ? `<span class="tag tag--size">${esc(p.size)}</span>` : ''}
        ${fresh ? '<span class="stamp">new</span>' : ''}
      </span>
      <span class="card-brand">${esc(p.brand || p.title)}</span>
      <span class="card-kind">${esc(p.brand ? p.kind : '')}${p.cond ? `<span class="card-cond">${esc(p.cond)}</span>` : ''}</span>
      <span class="card-price">${rub(p.price)}</span>
    </button>`;
}

function renderChips() {
  const items = state.data?.products ?? [];
  const counts = {};
  for (const p of items) counts[p.category] = (counts[p.category] ?? 0) + 1;
  const cats = (state.data?.categories ?? []).filter((c) => counts[c.key]);
  if (state.cat !== 'all' && !counts[state.cat]) state.cat = 'all';
  const chip = (key, label, n) => `<button type="button" class="chip${state.cat === key ? ' is-on' : ''}" data-cat="${key}" aria-pressed="${state.cat === key}">${esc(label)}<sup>${n}</sup></button>`;
  chipsEl.innerHTML = items.length > 0
    ? chip('all', 'Все', items.length) + cats.map((c) => chip(c.key, c.label, counts[c.key])).join('')
    : '';
}

function renderState(kind) {
  const views = {
    loading: '',
    error: `<p>Не получилось загрузить каталог. Проверь интернет и попробуй ещё раз.</p>
            <button type="button" class="btn" data-act="retry">Обновить</button>`,
    outside: `<p>Каталог открывается внутри Telegram.</p>
              <a class="btn" href="https://t.me/greyshoppbot">Открыть бота</a>`,
    empty: `<p>Вещи скоро появятся. Пока загляни в канал — там всё свежее.</p>
            <button type="button" class="btn" data-act="channel">Открыть канал</button>`,
    nothing: `<p>Ничего не нашлось. Попробуй другой бренд или сбрось фильтры.</p>
              <button type="button" class="btn" data-act="reset">Сбросить фильтры</button>`,
  };
  stateEl.hidden = !views[kind];
  stateEl.innerHTML = views[kind] ?? '';
}

function render({ animate = false } = {}) {
  if (state.status !== 'ready') {
    grid.innerHTML = state.status === 'loading'
      ? Array.from({ length: 6 }, () => '<div class="card card--skel"><span class="card-photo"></span><span></span><span></span></div>').join('')
      : '';
    renderState(state.status);
    return;
  }
  const total = state.data.products.length;
  adminBtn.hidden = !state.data.isAdmin;
  renderChips();
  const list = visible();
  const draw = () => {
    grid.innerHTML = list.map(card).join('');
    grid.classList.toggle('is-entering', animate && !reduce);
    observeThumbs(grid);
  };
  if (!animate && !reduce && document.startViewTransition && state.revealed) document.startViewTransition(draw);
  else draw();
  renderState(total === 0 ? 'empty' : list.length === 0 ? 'nothing' : null);
}

// ---------- interactions ----------
grid.addEventListener('click', (e) => {
  const el = e.target.closest('.card[data-id]');
  if (!el) return;
  const p = state.data.products.find((x) => x.id === Number(el.dataset.id));
  if (p) openSheet(p, el.querySelector('img.is-loaded'));
});

chipsEl.addEventListener('click', (e) => {
  const b = e.target.closest('.chip');
  if (!b || b.dataset.cat === state.cat) return;
  haptic.select();
  state.cat = b.dataset.cat;
  b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
  render();
  scrollToGrid();
});

let typing;
input.addEventListener('input', () => {
  clearBtn.hidden = !input.value;
  clearTimeout(typing);
  typing = setTimeout(() => {
    state.q = input.value;
    render();
  }, 120);
});
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') input.blur();
});
clearBtn.addEventListener('click', () => {
  haptic.tap();
  input.value = '';
  clearBtn.hidden = true;
  state.q = '';
  render();
  input.focus();
});

function setSortOpen(open) {
  sortMenu.hidden = !open;
  sortBtn.setAttribute('aria-expanded', String(open));
  if (open) sortMenu.querySelectorAll('li').forEach((li) => li.setAttribute('aria-selected', String(li.dataset.sort === state.sort)));
}
sortBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  haptic.tap();
  setSortOpen(sortMenu.hidden);
});
sortMenu.addEventListener('click', (e) => {
  const li = e.target.closest('li[data-sort]');
  if (!li) return;
  haptic.select();
  state.sort = li.dataset.sort;
  $('.sort-label').textContent = SORT_LABEL[state.sort];
  setSortOpen(false);
  render();
  scrollToGrid();
});
document.addEventListener('click', (e) => {
  if (!sortMenu.hidden && !e.target.closest('.sort')) setSortOpen(false);
});

stateEl.addEventListener('click', (e) => {
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (!act) return;
  haptic.tap();
  if (act === 'retry') {
    state.status = 'loading';
    render();
    load();
  }
  if (act === 'reset') {
    state.q = '';
    state.cat = 'all';
    input.value = '';
    clearBtn.hidden = true;
    render();
  }
  if (act === 'channel') openTelegramLink(`https://t.me/${state.data?.channel ?? 'Grey_Shop16'}`);
});

/** After changing a filter deep in the list, jump back to the top of the results. */
function scrollToGrid() {
  const top = $('.bar-sentinel').getBoundingClientRect().top + scrollY;
  if (scrollY > top) scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
}

// sticky bar: the small bulldog shows up once the big logo is gone
new IntersectionObserver(([e]) => {
  document.body.classList.toggle('is-stuck', !e.isIntersecting);
}, { threshold: 0 }).observe($('.bar-sentinel'));

// background chains drift slower than the page
if (!reduce) {
  const bg = $('.bg-chains');
  let ticking = false;
  addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      bg.style.backgroundPositionY = `${Math.round(-scrollY * 0.35)}px`;
      ticking = false;
    });
  }, { passive: true });
}

// ---------- toast ----------
const toastEl = $('.toast');
let toastTimer;
function toast(text) {
  toastEl.textContent = text;
  toastEl.hidden = false;
  toastEl.classList.remove('is-out');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.add('is-out');
    setTimeout(() => { toastEl.hidden = true; }, 300);
  }, 2200);
}

// ---------- product deep link: startapp=p<id> ----------
let linkHandled = false;
function maybeOpenFromLink() {
  if (linkHandled || !state.revealed || state.status !== 'ready') return;
  linkHandled = true;
  const m = /^p(\d+)$/.exec(startParam() ?? '');
  const p = m && state.data.products.find((x) => x.id === Number(m[1]));
  if (p && !isOpen()) openSheet(p, null);
}

// ---------- boot ----------
initSheet({
  get manager() { return state.data?.manager ?? 'somedobr'; },
  get channel() { return state.data?.channel ?? 'Grey_Shop16'; },
  get isAdmin() { return Boolean(state.data?.isAdmin); },
  onEdit: (p) => openAdmin(p.id),
});
initAdmin({ onChanged: () => load(), toast });

const adminBtn = $('.admin-open');
adminBtn.addEventListener('click', () => openAdmin());

render();
load();
runSplash({
  onReveal() {
    state.revealed = true;
    document.body.classList.add('is-revealed');
    render({ animate: true });
    maybeOpenFromLink();
  },
});
