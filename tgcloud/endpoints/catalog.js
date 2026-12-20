// Mini App → the catalog (items in stock), categories, shop settings, and who is looking.

import { isAdmin, CHANNEL } from '../lib/config.js';
import { getCategories, getSettings } from '../lib/cats.js';
import { listProducts } from '../lib/store.js';

export default async function (input, ctx) {
  const [products, cats, settings] = await Promise.all([listProducts(), getCategories(), getSettings()]);
  return {
    products,
    categories: cats.map(({ key, label }) => ({ key, label })),
    manager: settings.manager,
    channel: CHANNEL,
    isAdmin: isAdmin(ctx.initData?.user?.id),
  };
}
