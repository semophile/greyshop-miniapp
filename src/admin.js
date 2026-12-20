// Admin panel (only for the shop admins): every product incl. sold ones, full editing,
// categories (rename, reorder, add, delete, auto-detect words) and shop settings.

import { call } from './api.js';
import { esc, rub, norm, settled } from './util.js';
import { haptic, backButton, confirm, openTelegramLink } from './tg.js';
import { observeThumbs } from './images.js';

const panel = document.querySelector('.admin-panel');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

const st = {
  open: false,
  tab: 'products',      // products | categories | settings
  editId: null,
  filter: 'active',     // active | sold
  q: '',
  data: null,           // { products, categories, settings }
  draftCats: null,
  busy: false,
};
let hooks = { onChanged: () => {}, toast: () => {} };

export const initAdmin = (h) => { hooks = h; };

const catLabel = (key) => st.data?.categories.find((c) => c.key === key)?.label ?? 'Другое';
const errText = (e) => (e?.type === 'ENDPOINT_ERROR' && e.message) || 'Не получилось сохранить. Проверь интернет и попробуй ещё раз.';

// ---------- open / close ----------
const onBack = () => {
  if (st.editId != null) {
    st.editId = null;
    render();
  } else close();
};

export async function openAdmin(editId = null) {
  if (st.open) return;
  st.open = true;
  st.tab = 'products';
  st.editId = editId;
  panel.hidden = false;
  document.documentElement.classList.add('is-locked');
  backButton.show(onBack);
  haptic.tap();
  if (!reduce) panel.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.16,1,.3,1)' });
  render();
  await reload();
}

async function close() {
  if (!st.open) return;
  st.open = false;
  backButton.hide(onBack);
  document.documentElement.classList.remove('is-locked');
  if (!reduce) {
    await settled(panel.animate([{ transform: 'none' }, { transform: 'translateY(100%)' }], { duration: 280, easing: 'cubic-bezier(.4,0,1,1)' }));
    panel.getAnimations().forEach((a) => a.cancel());
  }
  panel.hidden = true;
  panel.innerHTML = '';
  st.editId = null;
  st.draftCats = null;
}

async function reload() {
  try {
    st.data = await call('adminData');
    st.draftCats = null;
  } catch (e) {
    hooks.toast(errText(e));
  }
  render();
}

// ---------- rendering ----------
function render() {
  if (!st.open) return;
  const editing = st.editId != null;
  panel.innerHTML = `
    <header class="ap-head">
      <h2>${editing ? 'Товар' : 'Админка'}</h2>
      <button type="button" class="ap-x" data-a="${editing ? 'back' : 'close'}" aria-label="${editing ? 'Назад' : 'Закрыть'}">
        <svg viewBox="0 0 24 24" aria-hidden="true">${editing ? '<path d="M15 5 8 12l7 7" />' : '<path d="m7 7 10 10M17 7 7 17" />'}</svg>
      </button>
    </header>
    ${editing ? '' : `
    <nav class="ap-tabs" role="tablist">
      ${[['products', 'Товары'], ['categories', 'Категории'], ['settings', 'Настройки']].map(([k, l]) =>
        `<button type="button" role="tab" aria-selected="${st.tab === k}" data-tab="${k}">${l}</button>`).join('')}
    </nav>`}
    <div class="ap-body">${!st.data ? '<p class="ap-empty">Загружаю…</p>' : editing ? editView() : st.tab === 'products' ? productsView() : st.tab === 'categories' ? categoriesView() : settingsView()}</div>`;
  observeThumbs(panel);
}

function productsView() {
  const all = st.data.products;
  const active = all.filter((p) => p.status !== 'sold');
  const sold = all.filter((p) => p.status === 'sold');
  const q = norm(st.q);
  const list = (st.filter === 'sold' ? sold : active)
    .filter((p) => !q || norm(`${p.title} ${p.size} ${catLabel(p.category)}`).includes(q));
  return `
    <div class="seg" role="radiogroup">
      <button type="button" role="radio" aria-checked="${st.filter === 'active'}" data-filter="active">В наличии <sup>${active.length}</sup></button>
      <button type="button" role="radio" aria-checked="${st.filter === 'sold'}" data-filter="sold">Продано <sup>${sold.length}</sup></button>
    </div>
    <input class="ap-input ap-search" type="search" placeholder="Найти товар" value="${esc(st.q)}" aria-label="Найти товар" />
    ${list.length ? `<ul class="ap-list">${list.map((p) => `
      <li><button type="button" class="ap-row" data-edit="${p.id}">
        <span class="ap-thumb">${p.photos[0] ? `<img data-thumb="${p.photos[0].id}" alt="" />` : ''}</span>
        <span class="ap-row-main"><b>${esc(p.brand || p.title)}</b><small>${esc([p.brand ? p.kind : '', p.size, catLabel(p.category)].filter(Boolean).join(', '))}</small></span>
        <span class="ap-row-price">${p.price == null ? '—' : rub(p.price)}</span>
      </button></li>`).join('')}</ul>`
      : `<p class="ap-empty">${all.length ? 'Здесь пусто.' : 'Товаров пока нет. Перешли боту пост из канала — он появится здесь и в каталоге.'}</p>`}`;
}

function editView() {
  const p = st.data.products.find((x) => x.id === st.editId);
  if (!p) return '<p class="ap-empty">Товар не найден — возможно, его уже удалили.</p>';
  const opts = st.data.categories.map((c) => `<option value="${c.key}"${c.key === p.category ? ' selected' : ''}>${esc(c.label)}</option>`).join('');
  return `
    ${p.photos.length ? `<div class="ap-photos">${p.photos.map((ph) => `<span class="ap-thumb ap-thumb--lg"><img data-thumb="${ph.id}" alt="" /></span>`).join('')}</div>` : ''}
    <form class="ap-form" data-id="${p.id}">
      <div class="seg" role="radiogroup" aria-label="Статус">
        <button type="button" role="radio" aria-checked="${p.status !== 'sold'}" data-status="active">В наличии</button>
        <button type="button" role="radio" aria-checked="${p.status === 'sold'}" data-status="sold">Продано</button>
      </div>
      <input type="hidden" name="status" value="${p.status === 'sold' ? 'sold' : 'active'}" />
      <div class="ap-field">Плашка «new» на карточке
        <div class="seg seg--mt" role="radiogroup" aria-label="Плашка new">
          ${[['auto', 'Авто, 3 дня'], ['on', 'Показать'], ['off', 'Скрыть']].map(([v, l]) =>
            `<button type="button" role="radio" aria-checked="${(p.badge ?? 'auto') === v}" data-badge="${v}">${l}</button>`).join('')}
        </div>
        <input type="hidden" name="badge" value="${p.badge ?? 'auto'}" />
      </div>
      <label class="ap-field">Бренд<input class="ap-input" name="brand" value="${esc(p.brand)}" placeholder="Stone Island" /></label>
      <label class="ap-field">Вещь<input class="ap-input" name="kind" value="${esc(p.kind)}" placeholder="Ветровка" /></label>
      <label class="ap-field">Категория<select class="ap-input" name="category">${opts}</select></label>
      <div class="ap-two">
        <label class="ap-field">Размер<input class="ap-input" name="size" value="${esc(p.size)}" placeholder="L-XL" /></label>
        <label class="ap-field">Состояние<input class="ap-input" name="cond" value="${esc(p.cond)}" placeholder="9/10" /></label>
      </div>
      <label class="ap-field">Цена, ₽<input class="ap-input" name="price" inputmode="numeric" value="${p.price ?? ''}" placeholder="Пусто — «цена по запросу»" /></label>
      <label class="ap-field">Нюансы состояния<input class="ap-input" name="condNote" value="${esc(p.condNote)}" placeholder="Например: затяжка на рукаве" /></label>
      <label class="ap-field">Описание<textarea class="ap-input" name="descr" rows="4" placeholder="Каждая строка — отдельный пункт">${esc((p.descr ?? []).join('\n'))}</textarea></label>
      <button type="submit" class="ap-primary">Сохранить</button>
      <div class="ap-row-actions">
        ${p.link ? '<button type="button" class="ap-link" data-a="post">Открыть пост в канале</button>' : ''}
        <button type="button" class="ap-link ap-danger" data-a="delete">Удалить товар</button>
      </div>
    </form>`;
}

function categoriesView() {
  st.draftCats ??= st.data.categories.map((c) => ({ ...c, keywords: (c.keywords ?? []).join(', ') }));
  const counts = {};
  for (const p of st.data.products) if (p.status !== 'sold') counts[p.category] = (counts[p.category] ?? 0) + 1;
  const n = st.draftCats.length;
  return `
    <p class="ap-hint">Порядок здесь — порядок кнопок в каталоге. По словам бот сам выбирает категорию, когда ты пересылаешь пост: «зипк» подходит к «Зипка», «ЗИПКУ».</p>
    <ol class="ap-cats">${st.draftCats.map((c, i) => {
      const other = c.key === 'other';
      return `
      <li class="ap-cat" data-i="${i}">
        <div class="ap-cat-top">
          <input class="ap-input ap-cat-label" value="${esc(c.label)}" aria-label="Название категории" maxlength="40" />
          <span class="ap-cat-count" title="Товаров в наличии">${counts[c.key] ?? 0}</span>
        </div>
        ${other
          ? '<p class="ap-cat-note">Сюда попадает всё, что не подошло к другим категориям. Удалить нельзя.</p>'
          : `<input class="ap-input ap-cat-kw" value="${esc(c.keywords)}" placeholder="Слова через запятую: куртк, ветровк" aria-label="Слова для автоопределения" />
        <div class="ap-cat-tools">
          <button type="button" data-move="-1" aria-label="Выше" ${i === 0 ? 'disabled' : ''}><svg viewBox="0 0 24 24"><path d="m6 15 6-6 6 6" /></svg></button>
          <button type="button" data-move="1" aria-label="Ниже" ${i >= n - 2 ? 'disabled' : ''}><svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6" /></svg></button>
          <button type="button" class="ap-danger" data-del-cat>Удалить</button>
        </div>`}
      </li>`;
    }).join('')}</ol>
    <button type="button" class="ap-secondary" data-a="add-cat">Добавить категорию</button>
    <button type="button" class="ap-primary" data-a="save-cats">Сохранить категории</button>`;
}

function settingsView() {
  return `
    <form class="ap-form ap-settings">
      <label class="ap-field">Кому пишут покупатели
        <input class="ap-input" name="manager" value="@${esc(st.data.settings.manager)}" autocapitalize="off" autocomplete="off" spellcheck="false" />
        <small>По кнопке «Купить» откроется чат с этим человеком и готовым сообщением.</small>
      </label>
      <button type="submit" class="ap-primary">Сохранить</button>
    </form>
    <section class="ap-help">
      <h3>Как добавить товар</h3>
      <ol>
        <li>Открой пост в канале и перешли его боту — целиком, с фото и текстом.</li>
        <li>Бот сам разберёт бренд, размер, состояние и цену и пришлёт карточку с кнопками.</li>
        <li>Поправить что-то можно здесь, во вкладке «Товары».</li>
        <li>Вещь продана — нажми «Продано» под карточкой в боте или здесь. Ещё можно поменять цену в посте на «ПРОДАНО» и переслать его снова.</li>
      </ol>
    </section>`;
}

// ---------- actions ----------
async function saveProduct(form) {
  if (st.busy) return;
  const f = new FormData(form);
  const patch = Object.fromEntries(['brand', 'kind', 'category', 'size', 'cond', 'price', 'condNote', 'descr', 'status', 'badge'].map((k) => [k, f.get(k) ?? '']));
  st.busy = true;
  try {
    const p = await call('adminProduct', { id: Number(form.dataset.id), patch });
    st.data.products = st.data.products.map((x) => (x.id === p.id ? p : x));
    haptic.ok();
    hooks.toast('Сохранено');
    st.editId = null;
    st.filter = p.status === 'sold' ? 'sold' : 'active';
    render();
    hooks.onChanged();
  } catch (e) {
    haptic.warn();
    hooks.toast(errText(e));
  } finally {
    st.busy = false;
  }
}

async function deleteProduct(id) {
  const p = st.data.products.find((x) => x.id === id);
  if (!p || !(await confirm(`Удалить «${p.title}» насовсем? Вернуть не получится — только переслать пост заново.`))) return;
  try {
    await call('adminProduct', { id, delete: true });
    st.data.products = st.data.products.filter((x) => x.id !== id);
    haptic.ok();
    hooks.toast('Удалено');
    st.editId = null;
    render();
    hooks.onChanged();
  } catch (e) {
    haptic.warn();
    hooks.toast(errText(e));
  }
}

async function saveCats() {
  if (st.busy) return;
  const cats = st.draftCats.map((c) => ({ key: c.key, label: c.label.trim(), keywords: c.keywords }));
  if (cats.some((c) => !c.label)) {
    haptic.warn();
    hooks.toast('У каждой категории должно быть название');
    return;
  }
  st.busy = true;
  try {
    const res = await call('adminCategories', { categories: cats });
    st.data.categories = res.categories;
    st.draftCats = null;
    await reload();
    haptic.ok();
    hooks.toast('Категории сохранены');
    hooks.onChanged();
  } catch (e) {
    haptic.warn();
    hooks.toast(errText(e));
  } finally {
    st.busy = false;
  }
}

async function saveSettings(form) {
  try {
    const res = await call('adminSettings', { manager: new FormData(form).get('manager') });
    st.data.settings = res.settings;
    haptic.ok();
    hooks.toast('Сохранено');
    render();
    hooks.onChanged();
  } catch (e) {
    haptic.warn();
    hooks.toast(errText(e));
  }
}

panel.addEventListener('click', async (e) => {
  const t = e.target;
  const tab = t.closest('[data-tab]');
  if (tab) {
    haptic.select();
    st.tab = tab.dataset.tab;
    return render();
  }
  const filter = t.closest('[data-filter]');
  if (filter) {
    haptic.select();
    st.filter = filter.dataset.filter;
    return render();
  }
  const edit = t.closest('[data-edit]');
  if (edit) {
    haptic.tap();
    st.editId = Number(edit.dataset.edit);
    render();
    panel.querySelector('.ap-body').scrollTop = 0;
    return;
  }
  const status = t.closest('[data-status]');
  if (status) {
    haptic.select();
    const form = status.closest('form');
    form.elements.status.value = status.dataset.status;
    form.querySelectorAll('[data-status]').forEach((b) => b.setAttribute('aria-checked', String(b === status)));
    return;
  }
  const badge = t.closest('[data-badge]');
  if (badge) {
    haptic.select();
    const form = badge.closest('form');
    form.elements.badge.value = badge.dataset.badge;
    form.querySelectorAll('[data-badge]').forEach((b) => b.setAttribute('aria-checked', String(b === badge)));
    return;
  }
  const move = t.closest('[data-move]');
  if (move) {
    const i = Number(move.closest('[data-i]').dataset.i);
    const j = i + Number(move.dataset.move);
    if (j < 0 || j >= st.draftCats.length - 1) return;
    haptic.select();
    [st.draftCats[i], st.draftCats[j]] = [st.draftCats[j], st.draftCats[i]];
    return render();
  }
  if (t.closest('[data-del-cat]')) {
    const i = Number(t.closest('[data-i]').dataset.i);
    const c = st.draftCats[i];
    if (!(await confirm(`Удалить категорию «${c.label}»? Её товары переедут в «Другое». Изменение применится после «Сохранить категории».`))) return;
    st.draftCats.splice(i, 1);
    return render();
  }
  const a = t.closest('[data-a]')?.dataset.a;
  if (!a) return;
  if (a === 'close') return close();
  if (a === 'back') return onBack();
  if (a === 'add-cat') {
    haptic.tap();
    st.draftCats.splice(st.draftCats.length - 1, 0, { key: '', label: '', keywords: '' });
    render();
    const inputs = panel.querySelectorAll('.ap-cat-label');
    inputs[inputs.length - 2]?.focus();
    return;
  }
  if (a === 'save-cats') return saveCats();
  if (a === 'delete') return deleteProduct(st.editId);
  if (a === 'post') {
    const p = st.data.products.find((x) => x.id === st.editId);
    if (p?.link) openTelegramLink(p.link);
  }
});

panel.addEventListener('input', (e) => {
  const t = e.target;
  if (t.classList.contains('ap-search')) {
    st.q = t.value;
    const pos = t.selectionStart;
    render();
    const s = panel.querySelector('.ap-search');
    s.focus();
    s.setSelectionRange(pos, pos);
    return;
  }
  const li = t.closest('[data-i]');
  if (li && st.draftCats) {
    const c = st.draftCats[Number(li.dataset.i)];
    if (t.classList.contains('ap-cat-label')) c.label = t.value;
    if (t.classList.contains('ap-cat-kw')) c.keywords = t.value;
  }
});

panel.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  if (form.classList.contains('ap-settings')) saveSettings(form);
  else saveProduct(form);
});
