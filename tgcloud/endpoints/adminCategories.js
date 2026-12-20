// Admin panel → save the whole category list: { categories: [{ key?, label, keywords }] } (order = array order)

import { requireAdmin } from '../lib/guard.js';
import { saveCategories } from '../lib/cats.js';

export default async function (input, ctx) {
  requireAdmin(ctx);
  return { categories: await saveCategories(input?.categories) };
}
