// Default catalog categories. Admins can rename / reorder / add / remove them in the
// Mini App admin panel — the live list is in the `categories` table (see lib/cats.js).
// `keywords` are matched against the start of each word of the item type
// ("Ветровка", "ЗИПКА", …), so "зипк" catches "зипка/зипку/зипки". First match wins.

export const OTHER = 'other';

export const DEFAULT_CATEGORIES = [
  { key: 'outer',  label: 'Куртки',       keywords: ['куртк', 'ветровк', 'анорак', 'пуховик', 'бомбер', 'парк', 'жилет', 'пальто', 'кожанк', 'софтшел', 'дождевик', 'овершот', 'харрингтон', 'jacket', 'windbreaker', 'parka', 'anorak', 'bomber', 'vest'] },
  { key: 'hoodie', label: 'Худи и зипки', keywords: ['худи', 'зипк', 'зип', 'толстовк', 'hoodie', 'hoody', 'zip'] },
  { key: 'sweat',  label: 'Свитшоты',     keywords: ['свитшот', 'кофт', 'свитер', 'джемпер', 'лонгслив', 'олимпийк', 'кардиган', 'полузип', 'sweatshirt', 'crewneck', 'sweater', 'longsleeve'] },
  { key: 'tee',    label: 'Футболки',     keywords: ['футболк', 'поло', 'майк', 'тишк', 'рубашк', 'tee', 't-shirt', 'polo', 'shirt'] },
  { key: 'pants',  label: 'Штаны',        keywords: ['штан', 'джинс', 'брюк', 'шорт', 'джоггер', 'карго', 'треник', 'pants', 'jeans', 'shorts', 'cargo', 'trousers'] },
  { key: 'set',    label: 'Костюмы',      keywords: ['костюм', 'комплект', 'tracksuit'] },
  { key: 'shoes',  label: 'Обувь',        keywords: ['кроссовк', 'кеды', 'кед', 'ботинк', 'обувь', 'туфл', 'лофер', 'слипон', 'сникер', 'sneakers', 'shoes', 'boots'] },
  { key: 'acc',    label: 'Аксессуары',   keywords: ['кепк', 'шапк', 'сумк', 'барсетк', 'панам', 'ремен', 'ремн', 'очки', 'рюкзак', 'перчатк', 'шарф', 'носк', 'бафф', 'балаклав', 'бейсболк', 'cap', 'beanie', 'bag', 'belt'] },
  { key: OTHER,    label: 'Другое',       keywords: [] },
];

export function categoryLabel(key, cats = DEFAULT_CATEGORIES) {
  return (cats.find((c) => c.key === key) ?? cats.find((c) => c.key === OTHER) ?? { label: 'Другое' }).label;
}

/** Guess a category from the item type / title. */
export function detectCategory(text, cats = DEFAULT_CATEGORIES) {
  const words = String(text || '').toLowerCase().replace(/ё/g, 'е').split(/[^a-zа-я0-9-]+/i).filter(Boolean);
  for (const c of cats) {
    const kws = (c.keywords ?? []).map((k) => String(k).toLowerCase().replace(/ё/g, 'е').trim()).filter(Boolean);
    for (const w of words) {
      if (kws.some((k) => w.startsWith(k))) return c.key;
    }
  }
  return OTHER;
}
