// Database access for products and their photos.

import { db } from 'sdk';
import { eq, and, asc, desc, inArray } from 'sdk/db';
import { products, photos, thumbs } from '../schema.js';
import { CHANNEL } from './config.js';

export const groupKeyOf = (msg) =>
  msg.media_group_id ? `g:${msg.media_group_id}` : `m:${msg.chat.id}:${msg.message_id}`;

/** Where a forwarded message came from: channel id, message id and a public link. */
export function sourceOf(msg) {
  const o = msg.forward_origin;
  const chat = o?.type === 'channel' ? o.chat : msg.forward_from_chat;
  const mid = o?.type === 'channel' ? o.message_id : msg.forward_from_message_id;
  if (!chat || !mid) return { srcChatId: null, srcMsg: null, link: `https://t.me/${CHANNEL}` };
  const link = chat.username
    ? `https://t.me/${chat.username}/${mid}`
    : `https://t.me/c/${String(chat.id).replace(/^-100/, '')}/${mid}`;
  return { srcChatId: chat.id, srcMsg: mid, link };
}

/** Picks a grid-size and a page-size version of a photo (or of a video's cover). */
export function photoSizes(msg) {
  let sizes = msg.photo;
  if (!sizes?.length && msg.video?.thumbnail) sizes = [msg.video.thumbnail];
  if (!sizes?.length) return null;
  const big = (s) => Math.max(s.width || 0, s.height || 0);
  const sorted = [...sizes].sort((a, b) => big(a) - big(b));
  const thumb = sorted.find((s) => big(s) >= 640) ?? sorted[sorted.length - 1];
  let full = [...sorted].reverse().find((s) => big(s) <= 1600) ?? sorted[0];
  if (big(full) < big(thumb)) full = thumb;
  return { thumbId: thumb.file_id, fullId: full.file_id, w: full.width, h: full.height };
}

export async function savePhoto(msg) {
  const s = photoSizes(msg);
  if (!s) return false;
  await db.insert(photos)
    .values({ groupKey: groupKeyOf(msg), msgId: msg.message_id, ...s })
    .onConflictDoNothing()
    .run();
  return true;
}

export const getProduct = (id) =>
  db.select().from(products).where(eq(products.id, Number(id))).get();

export async function findBySource(chatId, msgId) {
  if (chatId == null || msgId == null) return null;
  return db.select().from(products)
    .where(and(eq(products.srcChatId, chatId), eq(products.srcMsg, msgId)))
    .get();
}

async function dropPhotos(groupKey) {
  const rows = await db.select({ id: photos.id }).from(photos).where(eq(photos.groupKey, groupKey)).all();
  const ids = rows.map((r) => r.id);
  if (ids.length) await db.delete(thumbs).where(inArray(thumbs.photoId, ids)).run();
  await db.delete(photos).where(eq(photos.groupKey, groupKey)).run();
}

const fieldsOf = (p) => ({
  title: p.title, kind: p.kind, brand: p.brand, descr: p.descr,
  cond: p.cond, condNote: p.condNote, size: p.size, price: p.price,
});

/**
 * Creates or updates a product from a forwarded post.
 * Returns { action: 'created' | 'updated' | 'sold' | 'skip_sold', product? }.
 */
export async function upsertFromMessage(msg, parsed) {
  const gk = groupKeyOf(msg);
  const src = sourceOf(msg);
  const hasMedia = Boolean(msg.photo || msg.video || msg.media_group_id);
  const existing = (await findBySource(src.srcChatId, src.srcMsg))
    ?? (await db.select().from(products).where(eq(products.groupKey, gk)).get());

  if (parsed.sold) {
    if (!existing) return { action: 'skip_sold' };
    await setStatus(existing.id, 'sold', msg.date);
    return { action: 'sold', product: await getProduct(existing.id) };
  }

  if (existing) {
    const set = { ...fieldsOf(parsed), link: src.link, status: 'active', updatedAt: msg.date };
    if (src.srcChatId != null) Object.assign(set, { srcChatId: src.srcChatId, srcMsg: src.srcMsg });
    // A re-forwarded album brings fresh photos: switch to them.
    if (existing.groupKey !== gk && hasMedia) {
      set.groupKey = gk;
      await dropPhotos(existing.groupKey);
    }
    await db.update(products).set(set).where(eq(products.id, existing.id)).run();
    return { action: 'updated', product: await getProduct(existing.id) };
  }

  const values = {
    ...fieldsOf(parsed),
    groupKey: gk, ...src, category: parsed.category, status: 'active',
    addedBy: msg.from?.id ?? null, createdAt: msg.date, updatedAt: msg.date,
  };
  const [row] = await db.insert(products).values(values)
    .onConflictDoUpdate({ target: products.groupKey, set: { ...fieldsOf(parsed), updatedAt: msg.date } })
    .returning()
    .run();
  return { action: 'created', product: row };
}

export async function setStatus(id, status, now) {
  const p = await getProduct(id);
  if (!p) return null;
  await db.update(products).set({ status, updatedAt: now ?? Math.floor(Date.now() / 1000) })
    .where(eq(products.id, p.id)).run();
  if (status !== 'active') {
    // free the cached thumbnails of items that left the catalog
    const rows = await db.select({ id: photos.id }).from(photos).where(eq(photos.groupKey, p.groupKey)).all();
    if (rows.length) await db.delete(thumbs).where(inArray(thumbs.photoId, rows.map((r) => r.id))).run();
  }
  return getProduct(id);
}

export async function setCategory(id, category) {
  await db.update(products).set({ category }).where(eq(products.id, Number(id))).run();
  return getProduct(id);
}

export async function deleteProduct(id) {
  const p = await getProduct(id);
  if (!p) return false;
  await dropPhotos(p.groupKey);
  await db.delete(products).where(eq(products.id, p.id)).run();
  return true;
}

export async function photoCount(groupKey) {
  return db.$count(photos, eq(photos.groupKey, groupKey));
}

/** Products with their photo ids. Only items in stock unless  (admin panel). */
export async function listProducts({ all = false } = {}) {
  const q = db.select().from(products);
  const rows = await (all ? q : q.where(eq(products.status, 'active')))
    .orderBy(desc(products.createdAt), desc(products.id))
    .all();
  if (!rows.length) return [];
  const ph = await db.select({ id: photos.id, groupKey: photos.groupKey, w: photos.w, h: photos.h })
    .from(photos)
    .where(inArray(photos.groupKey, rows.map((r) => r.groupKey)))
    .orderBy(asc(photos.msgId))
    .all();
  const byGroup = {};
  for (const p of ph) (byGroup[p.groupKey] ??= []).push({ id: p.id, w: p.w, h: p.h });
  return rows.map((r) => ({
    id: r.id, title: r.title, kind: r.kind, brand: r.brand, category: r.category,
    descr: r.descr ?? [], cond: r.cond, condNote: r.condNote, size: r.size, price: r.price,
    link: r.link, status: r.status, badge: r.badge ?? 'auto', createdAt: r.createdAt, photos: byGroup[r.groupKey] ?? [],
  }));
}

const str = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Admin edit from the Mini App. Only known fields are taken. */
export async function updateProduct(id, patch, now) {
  const p = await getProduct(id);
  if (!p) return null;
  const set = { updatedAt: now };
  if ('brand' in patch) set.brand = str(patch.brand, 60);
  if ('kind' in patch) set.kind = str(patch.kind, 60);
  if ('size' in patch) set.size = str(patch.size, 30);
  if ('cond' in patch) set.cond = str(patch.cond, 20);
  if ('condNote' in patch) set.condNote = str(patch.condNote, 200);
  if ('category' in patch) set.category = str(patch.category, 30);
  if ('price' in patch) {
    const n = Math.round(Number(String(patch.price ?? '').replace(/[^\d.]/g, '')));
    set.price = Number.isFinite(n) && n > 0 ? n : null;
  }
  if ('descr' in patch) {
    const lines = Array.isArray(patch.descr) ? patch.descr : String(patch.descr ?? '').split('\n');
    set.descr = lines.map((l) => str(l, 200)).filter(Boolean).slice(0, 20);
  }
  if ('status' in patch && ['active', 'sold'].includes(patch.status)) set.status = patch.status;
  if ('badge' in patch && ['auto', 'on', 'off'].includes(patch.badge)) set.badge = patch.badge;
  const brand = set.brand ?? p.brand;
  const kind = set.kind ?? p.kind;
  set.title = [kind, brand].filter(Boolean).join(' ') || p.title;
  await db.update(products).set(set).where(eq(products.id, p.id)).run();
  if (set.status === 'sold' && p.status !== 'sold') await setStatus(p.id, 'sold', now);
  return getProduct(p.id);
}
