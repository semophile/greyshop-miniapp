/** Wait for an animation, but never longer than `ms` (paused/throttled WebViews never finish it). */
export const settled = (anim, ms = 450) => Promise.race([anim.finished.catch(() => {}), new Promise((r) => setTimeout(r, ms))]);

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const rub = (n) => (n == null ? 'Цена по запросу' : `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} ₽`);

export function plural(n, one, few, many) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

const MAP = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p',
  р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};
export const norm = (s) => String(s ?? '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
/** "стон айленд" → "ston ailend", so Cyrillic typing still finds "Stone Island". */
export const translit = (s) => norm(s).replace(/[а-я]/g, (c) => MAP[c] ?? c);
