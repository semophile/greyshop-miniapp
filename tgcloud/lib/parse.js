// Turns a channel post caption into product fields. Pure code (no SDK) so it can
// be unit-tested with plain Node.
//
// Expected post shape (Grey_Shop16):
//   Анорак Napapijri 🔥
//   •Для настоящих вась🤙          ← optional description (often a blockquote)
//   •На флисе
//   • Cond: 9/10 (нюансы в ЛС)
//   • Size:  L-XL
//   • Price: 6 990 RUB            ← or "ПРОДАНО ❌"
//   За покупкой сюда: @somedobr    ← dropped

import { detectCategory } from './categories.js';

const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0E}\u{FE0F}\u{200D}\u{20E3}\u{1F3FB}-\u{1F3FF}]/gu;
const BULLET = /^[\s•·●▪▫◦‣⁃∙\-–—*>|✓✔️]+/u;
const SEP = '\\s*[:：\\-–—]\\s*';

const FIELDS = {
  cond: new RegExp(`^(?:cond(?:ition)?|состояние|сост\\.?|кондиция)${SEP}(.+)$`, 'i'),
  size: new RegExp(`^(?:sizes?|размеры?|р-р|рр|разм\\.?)${SEP}(.+)$`, 'i'),
  price: new RegExp(`^(?:price|цена|стоимость|прайс)${SEP}(.+)$`, 'i'),
};

const FOOTER = /(за\s*покупк|для\s*покупк|по\s*покупк|покупк[аи]?\s*(тут|здесь|сюда)|заказ\s*(тут|здесь|сюда)|^пиши(те)?\b|^писать\b|^@\w+$|t\.me\/|^#)/i;
const NOT_TITLE = /^(новинк\w*|new|в\s*наличии|наличие|поступлени\w*|дроп|drop)$/i;
const SOLD = /прода(н|но|на|ны)|sold|бронь|забронир/i;

const clean = (s) => s.replace(EMOJI, ' ').replace(/[   ]/g, ' ').replace(/\s+/g, ' ').trim();

function capitalize(word) {
  if (!word) return word;
  return word[0].toUpperCase() + word.slice(1);
}

/** "ЗИПКА Pit bull Germany" → { kind: "Зипка", brand: "Pit Bull Germany" } */
export function splitTitle(title) {
  const words = title.split(' ').filter(Boolean);
  const cyr = [];
  const lat = [];
  for (const w of words) (/[а-яё]/i.test(w) ? cyr : lat).push(w);
  let kind = cyr.join(' ');
  if (kind && kind === kind.toUpperCase()) kind = kind.toLowerCase();
  kind = capitalize(kind);
  const brand = lat
    .map((w) => (w === w.toLowerCase() ? capitalize(w) : w))
    .join(' ');
  return { kind, brand };
}

/** "6 990 RUB" → 6990, "6.5к" → 6500, "договорная" → null */
export function parsePrice(raw) {
  const s = String(raw || '').replace(/[   ]/g, ' ');
  const joined = s.replace(/(\d)[ .,'](?=\d{3}(?!\d))/g, '$1');
  const m = joined.match(/(\d+(?:[.,]\d+)?)\s*(к|k|тыс)?/i);
  if (!m) return null;
  let n = parseFloat(m[1].replace(',', '.'));
  if (m[2]) n *= 1000;
  n = Math.round(n);
  return n > 0 && n < 10_000_000 ? n : null;
}

export function parsePost(text, cats) {
  const lines = String(text || '').split(/\r?\n/);
  const out = { ok: false, title: '', kind: '', brand: '', descr: [], cond: '', condNote: '', size: '', price: null, sold: false, category: 'other' };
  let hasField = false;
  let priceRaw = '';

  for (const rawLine of lines) {
    const line = clean(rawLine.replace(BULLET, ''));
    const bare = line.replace(BULLET, '').trim();
    if (!bare) continue;

    const cond = bare.match(FIELDS.cond);
    const size = bare.match(FIELDS.size);
    const price = bare.match(FIELDS.price);
    if (cond) {
      hasField = true;
      const v = cond[1].trim();
      const m = v.match(/^(\d+(?:[.,]\d+)?\s*\/\s*10)\s*(?:\((.*)\)|[-–—,]\s*(.*))?$/);
      out.cond = m ? m[1].replace(/\s+/g, '') : v;
      out.condNote = m ? (m[2] || m[3] || '').trim() : '';
      continue;
    }
    if (size) {
      hasField = true;
      out.size = size[1].replace(/\s*([-/–])\s*/g, '$1').replace(/–/g, '-').trim().toUpperCase();
      continue;
    }
    if (price) {
      hasField = true;
      priceRaw = price[1];
      continue;
    }
    if (FOOTER.test(bare)) continue;

    if (!out.title) {
      if (NOT_TITLE.test(bare)) continue;
      out.title = bare.replace(/[.!,:;]+$/, '');
      continue;
    }
    const d = clean(rawLine).replace(BULLET, '').trim();
    if (d && !FOOTER.test(d)) out.descr.push(rawLine.replace(BULLET, '').replace(/\s+/g, ' ').trim());
  }

  if (priceRaw) {
    out.sold = SOLD.test(priceRaw);
    out.price = out.sold ? null : parsePrice(priceRaw);
  }
  if (!out.title) return out;

  const { kind, brand } = splitTitle(out.title);
  out.kind = kind;
  out.brand = brand;
  out.title = [kind, brand].filter(Boolean).join(' ') || out.title;
  out.category = detectCategory(kind, cats);
  if (out.category === 'other') out.category = detectCategory(out.title, cats);
  // A product post has at least one of Cond/Size/Price.
  out.ok = hasField;
  return out;
}
