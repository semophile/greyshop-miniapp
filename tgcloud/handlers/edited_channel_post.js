// Works only if the bot is an admin of the channel: when a post that is already
// in the catalog gets edited (new price, "ПРОДАНО ❌"), the card follows it.

import { db } from 'sdk';
import { eq } from 'sdk/db';
import { products } from '../schema.js';
import { parsePost } from '../lib/parse.js';
import { findBySource, setStatus } from '../lib/store.js';

export default async function (post) {
  const p = await findBySource(post.chat.id, post.message_id);
  if (!p) return;
  const parsed = parsePost(post.caption ?? post.text ?? '');
  if (!parsed.ok) return;
  if (parsed.sold) {
    await setStatus(p.id, 'sold', post.edit_date ?? post.date);
    return;
  }
  await db.update(products).set({
    title: parsed.title, kind: parsed.kind, brand: parsed.brand, descr: parsed.descr,
    cond: parsed.cond, condNote: parsed.condNote, size: parsed.size, price: parsed.price,
    updatedAt: post.edit_date ?? post.date,
  }).where(eq(products.id, p.id)).run();
}
