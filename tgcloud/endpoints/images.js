// Mini App → product photos as data URLs.
// { ids: [photoId…], cover: true } → grid covers (cached in the DB)
// { ids: [photoId…] } → other thumbnails (not cached server-side; the phone caches them)
// { ids: [photoId], full: true } → the big version for the product page
// Returns [{ id, url }]. (Not an { [id]: url } map: the platform can't send
// objects with numeric keys back to the Mini App.)

import { api, db, EndpointError } from 'sdk';
import { inArray } from 'sdk/db';
import { photos, thumbs } from '../schema.js';
import { dataUrl } from '../lib/b64.js';

export default async function (input) {
  const full = Boolean(input?.full);
  const cover = !full && Boolean(input?.cover);
  const ids = [...new Set((Array.isArray(input?.ids) ? input.ids : []).map(Number).filter(Number.isInteger))]
    .slice(0, full ? 1 : 4);
  if (!ids.length) throw new EndpointError('ids required', { code: 'BAD_INPUT' });

  const rows = await db.select().from(photos).where(inArray(photos.id, ids)).all();
  const found = new Map();
  if (cover) {
    const cached = await db.select().from(thumbs).where(inArray(thumbs.photoId, ids)).all();
    for (const c of cached) found.set(c.photoId, c.data);
  }

  await Promise.all(rows.filter((p) => !found.has(p.id)).map(async (p) => {
    try {
      const url = dataUrl(await api.getFileContent(full ? p.fullId : p.thumbId));
      found.set(p.id, url);
      if (cover) await db.insert(thumbs).values({ photoId: p.id, data: url }).onConflictDoNothing().run();
    } catch (e) {
      console.warn('photo failed', p.id, e?.description ?? e?.message ?? e);
    }
  }));
  return [...found].map(([id, url]) => ({ id, url }));
}
