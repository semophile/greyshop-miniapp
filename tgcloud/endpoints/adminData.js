// Admin panel → everything, including sold items and category keywords.

import { requireAdmin } from '../lib/guard.js';
import { getCategories, getSettings } from '../lib/cats.js';
import { listProducts } from '../lib/store.js';

export default async function (input, ctx) {
  requireAdmin(ctx);
  const [products, categories, settings] = await Promise.all([listProducts({ all: true }), getCategories(), getSettings()]);
  return { products, categories, settings };
}
