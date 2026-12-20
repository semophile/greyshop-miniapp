// Live categories (editable from the admin panel) and shop settings.

import { db, kv } from 'sdk';
import { asc, notInArray } from 'sdk/db';
import { categories, products } from '../schema.js';
import { DEFAULT_CATEGORIES, OTHER } from './categories.js';
import { MANAGER } from './config.js';

export async function getCategories() {
  let rows = await db.select().from(categories).orderBy(asc(categories.sort)).all();
  if (!rows.length) {
    await db.insert(categories)
      .values(DEFAULT_CATEGORIES.map((c, i) => ({ ...c, sort: i })))
      .onConflictDoNothing()
      .run();
    rows = await db.select().from(categories).orderBy(asc(categories.sort)).all();
  }
  // "Другое" always exists and always comes last
  const other = rows.find((c) => c.key === OTHER) ?? { key: OTHER, label: 'Другое', keywords: [] };
  return [...rows.filter((c) => c.key !== OTHER), other].map((c) => ({ key: c.key, label: c.label, keywords: c.keywords ?? [] }));
}

const clean = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Replaces the whole list (order = array order). Items of removed categories go to "Другое". */
export async function saveCategories(list) {
  const seen = new Set();
  const next = [];
  for (const raw of Array.isArray(list) ? list.slice(0, 40) : []) {
    const label = clean(raw?.label, 40);
    if (!label) continue;
    let key = clean(raw?.key, 24).replace(/[^a-z0-9_]/gi, '');
    if (!key || seen.has(key)) key = `c${Date.now().toString(36)}${next.length}`;
    seen.add(key);
    const keywords = (Array.isArray(raw?.keywords) ? raw.keywords : String(raw?.keywords ?? '').split(','))
      .map((k) => clean(k, 30).toLowerCase()).filter(Boolean).slice(0, 60);
    next.push({ key, label, keywords: key === OTHER ? [] : keywords });
  }
  if (!next.some((c) => c.key === OTHER)) next.push({ key: OTHER, label: 'Другое', keywords: [] });

  const keys = next.map((c) => c.key);
  await db.update(products).set({ category: OTHER }).where(notInArray(products.category, keys)).run();
  await db.delete(categories).where(notInArray(categories.key, keys)).run();
  for (const [i, c] of next.entries()) {
    await db.insert(categories).values({ ...c, sort: i })
      .onConflictDoUpdate({ target: categories.key, set: { label: c.label, keywords: c.keywords, sort: i } })
      .run();
  }
  return getCategories();
}

export async function categoryExists(key) {
  return (await getCategories()).some((c) => c.key === key);
}

// ---------- settings ----------
export async function getSettings() {
  const s = (await kv.get('settings')) ?? {};
  return { manager: s.manager || MANAGER };
}

export async function saveSettings(input) {
  const manager = String(input?.manager ?? '').trim().replace(/^@/, '').replace(/^https?:\/\/t\.me\//, '');
  if (!/^[a-zA-Z][a-zA-Z0-9_]{3,31}$/.test(manager)) return null;
  await kv.set('settings', { manager });
  return getSettings();
}

