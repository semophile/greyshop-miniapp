// Fake catalog for previewing the UI in a normal browser (?demo). Never used inside Telegram.

const now = Math.floor(Date.now() / 1000);
const H = 3600;

const SHAPES = {
  outer: 'M150 70 L210 55 Q240 90 270 55 L330 70 L395 150 L370 360 L335 355 L330 455 L150 455 L145 355 L110 360 L85 150 Z',
  hoodie: 'M160 80 Q240 20 320 80 L395 160 L372 360 L335 352 L332 455 L148 455 L145 352 L108 360 L85 160 Z M205 85 Q240 150 275 85',
  sweat: 'M165 80 Q240 110 315 80 L395 160 L372 360 L335 352 L332 455 L148 455 L145 352 L108 360 L85 160 Z',
  tee: 'M165 90 Q240 125 315 90 L400 140 L370 215 L335 200 L335 440 L145 440 L145 200 L110 215 L80 140 Z',
  pants: 'M170 60 L310 60 L330 460 L262 460 L240 190 L218 460 L150 460 Z',
};

const ITEMS = [
  ['Анорак', 'Napapijri', 'outer', 'L-XL', '9/10', 6990, ['Для настоящих вась 🤙', 'Красивый ярко-красный цвет', 'На флисе'], '#B8211C', 2 * H],
  ['Ветровка', 'Stone Island', 'outer', 'M-L', '9/10', 14990, ['Light Soft Shell'], '#3E4A3D', 20 * H],
  ['Зипка', 'Pit Bull Germany', 'hoodie', 'L-XL', '8/10', 5490, [], '#E07A1F', 30 * H, 'Нюансы скину в ЛС'],
  ['Свитшот', 'Weekend Offender', 'sweat', 'XL', '9/10', 4990, ['Хлопок, плотный'], '#25324A', 50 * H],
  ['Кофта', 'Alpha Industries', 'sweat', 'XL', '10/10', 6490, [], '#5B5E63', 75 * H],
  ['Зипка', 'Ts', 'hoodie', 'M-L', '10/10', 3990, [], '#1E1E20', 90 * H],
  ['Футболка', 'Stone Island', 'tee', 'L', '9/10', 3490, ['Патч на рукаве'], '#E9E4D8', 120 * H],
  ['Джинсы', "Levi's 501", 'pants', '32/32', '8/10', 2990, [], '#3B5C86', 140 * H],
  ['Худи', 'Lyle & Scott', 'hoodie', 'S', '9/10', null, [], '#7A1F2B', 200 * H],
];

let pid = 0;
const products = ITEMS.map(([kind, brand, category, size, cond, price, descr, color, age, condNote], i) => ({
  id: i + 1,
  title: `${kind} ${brand}`,
  kind, brand, category, size, cond, condNote: condNote ?? '', price, descr,
  link: `https://t.me/Grey_Shop16/${329 - i * 4}`,
  createdAt: now - age,
  photos: [0, 1, 2].map((v) => ({ id: ++pid, w: 960, h: 1200, color, category, variant: v, brand })),
}));

const byPhoto = new Map(products.flatMap((p) => p.photos.map((ph) => [ph.id, ph])));

function svg(ph) {
  const shade = ph.variant === 1 ? 0.82 : ph.variant === 2 ? 0.92 : 1;
  const bg = ['#E4E2DE', '#D9D6D0', '#ECEAE6'][ph.variant];
  const s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 600">
<rect width="480" height="600" fill="${bg}"/>
<g transform="translate(0 50)" opacity="${shade}"><path d="${SHAPES[ph.category] ?? SHAPES.sweat}" fill="${ph.color}" stroke="rgba(0,0,0,.25)" stroke-width="3" stroke-linejoin="round"/></g>
<text x="24" y="572" font-family="sans-serif" font-size="20" fill="rgba(0,0,0,.35)">demo · ${ph.brand}</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let categories = [
  { key: 'outer', label: 'Куртки', keywords: ['куртк', 'ветровк', 'анорак'] },
  { key: 'hoodie', label: 'Худи и зипки', keywords: ['худи', 'зипк'] },
  { key: 'sweat', label: 'Свитшоты', keywords: ['свитшот', 'кофт'] },
  { key: 'tee', label: 'Футболки', keywords: ['футболк'] },
  { key: 'pants', label: 'Штаны', keywords: ['штан', 'джинс'] },
  { key: 'shoes', label: 'Обувь', keywords: ['кроссовк'] },
  { key: 'other', label: 'Другое', keywords: [] },
];
let settings = { manager: 'somedobr' };
products.forEach((p) => { p.status = 'active'; });
products[products.length - 1].status = 'sold';

const pub = (p) => ({ ...p, photos: p.photos.map(({ id, w, h }) => ({ id, w, h })) });

export async function call(name, input) {
  await wait(name === 'images' ? 250 + Math.random() * 400 : 400);
  const isAdmin = new URLSearchParams(location.search).has('admin');
  if (name === 'catalog') {
    return structuredClone({
      products: products.filter((p) => p.status === 'active').map(pub),
      categories: categories.map(({ key, label }) => ({ key, label })),
      manager: settings.manager, channel: 'Grey_Shop16', isAdmin,
    });
  }
  if (name === 'images') {
    return input.ids.slice(0, input.full ? 1 : 4).filter((id) => byPhoto.has(id)).map((id) => ({ id, url: svg(byPhoto.get(id)) }));
  }
  if (name === 'adminData') return structuredClone({ products: products.map(pub), categories, settings });
  if (name === 'adminProduct') {
    const i = products.findIndex((p) => p.id === input.id);
    if (input.delete) { products.splice(i, 1); return { deleted: input.id }; }
    const p = products[i];
    const x = input.patch;
    Object.assign(p, {
      brand: x.brand, kind: x.kind, size: x.size, cond: x.cond, condNote: x.condNote, category: x.category, status: x.status, badge: x.badge,
      price: Number(String(x.price).replace(/\D/g, '')) || null,
      descr: String(x.descr).split('\n').map((s) => s.trim()).filter(Boolean),
    });
    p.title = [p.kind, p.brand].filter(Boolean).join(' ');
    return structuredClone(pub(p));
  }
  if (name === 'adminCategories') {
    categories = input.categories.map((c, i) => ({
      key: c.key || `c${Date.now()}${i}`, label: c.label,
      keywords: String(c.keywords).split(',').map((s) => s.trim()).filter(Boolean),
    }));
    return { categories };
  }
  if (name === 'adminSettings') {
    const m = String(input.manager).replace(/^@/, '');
    if (!/^[a-zA-Z][a-zA-Z0-9_]{3,31}$/.test(m)) throw Object.assign(new Error('Ник должен быть как в Telegram: латиница, цифры и _, от 5 символов'), { type: 'ENDPOINT_ERROR' });
    settings = { manager: m };
    return { settings };
  }
  throw Object.assign(new Error('unknown endpoint'), { type: 'NOT_FOUND' });
}
