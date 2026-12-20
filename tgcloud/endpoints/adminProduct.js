// Admin panel → edit a product: { id, patch: { brand, kind, size, cond, condNote, price, category, descr, status } }
// or remove it: { id, delete: true }

import { EndpointError } from 'sdk';
import { requireAdmin, nowSec } from '../lib/guard.js';
import { categoryExists } from '../lib/cats.js';
import { updateProduct, deleteProduct, listProducts } from '../lib/store.js';

export default async function (input, ctx) {
  requireAdmin(ctx);
  const id = Number(input?.id);
  if (input?.delete) {
    if (!(await deleteProduct(id))) throw new EndpointError('Товар не найден', { code: 'NOT_FOUND' });
    return { deleted: id };
  }
  const patch = input?.patch ?? {};
  if ('category' in patch && !(await categoryExists(patch.category))) {
    throw new EndpointError('Нет такой категории', { code: 'BAD_CATEGORY' });
  }
  const p = await updateProduct(id, patch, nowSec());
  if (!p) throw new EndpointError('Товар не найден', { code: 'NOT_FOUND' });
  return (await listProducts({ all: true })).find((x) => x.id === p.id);
}
