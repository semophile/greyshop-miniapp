// Photo loading: thumbnails are batched (6 per call), kept in memory and in IndexedDB,
// so the second visit shows the grid instantly. Full-size photos stay in memory only.

import { call } from './api.js';

const mem = new Map();          // `t:<id>` / `f:<id>` → data URL
const pending = new Map();      // id → [{ resolve, reject }]
let queue = [];
let coverQueue = [];
let inflight = 0;
let flushScheduled = false;

// must match the server's per-call limit (tgcloud/endpoints/images.js)
const BATCH = 4;

/** The endpoint answers [{ id, url }]. */
const toMap = (res) => new Map((Array.isArray(res) ? res : []).map((x) => [Number(x.id), x.url]));

// ---- IndexedDB (best effort: any failure just means no disk cache) ----
let dbp = null;
function idb() {
  dbp ??= new Promise((resolve) => {
    try {
      const req = indexedDB.open('greyshop', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('thumbs');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbp;
}
async function idbGet(id) {
  const db = await idb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const r = db.transaction('thumbs').objectStore('thumbs').get(id);
      r.onsuccess = () => resolve(r.result ?? null);
      r.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}
async function idbPut(id, url) {
  const db = await idb();
  if (!db) return;
  try {
    db.transaction('thumbs', 'readwrite').objectStore('thumbs').put(url, id);
  } catch { /* quota or private mode */ }
}

export const cachedThumb = (id) => mem.get(`t:${id}`) ?? null;

export async function loadThumb(id, cover = false) {
  const hit = mem.get(`t:${id}`);
  if (hit) return hit;
  const disk = await idbGet(id);
  if (disk) {
    mem.set(`t:${id}`, disk);
    return disk;
  }
  return new Promise((resolve, reject) => {
    if (!pending.has(id)) {
      pending.set(id, []);
      (cover ? coverQueue : queue).push(id);
      scheduleFlush();
    }
    pending.get(id).push({ resolve, reject });
  });
}

function scheduleFlush() {
  if (flushScheduled) return;
  flushScheduled = true;
  requestAnimationFrame(() => {
    flushScheduled = false;
    flush();
  });
}

function flush() {
  while ((coverQueue.length || queue.length) && inflight < 3) {
    const cover = coverQueue.length > 0;
    const batch = (cover ? coverQueue : queue).splice(0, BATCH);
    inflight++;
    call('images', { ids: batch, cover })
      .then((res) => {
        const map = toMap(res);
        for (const id of batch) {
          const url = map.get(id);
          const waiters = pending.get(id) ?? [];
          pending.delete(id);
          if (url) {
            mem.set(`t:${id}`, url);
            idbPut(id, url);
            waiters.forEach((w) => w.resolve(url));
          } else {
            waiters.forEach((w) => w.reject(new Error('no photo')));
          }
        }
      })
      .catch((err) => {
        for (const id of batch) {
          (pending.get(id) ?? []).forEach((w) => w.reject(err));
          pending.delete(id);
        }
      })
      .finally(() => {
        inflight--;
        if (queue.length || coverQueue.length) scheduleFlush();
      });
  }
}

const fullReq = new Map();
export function loadFull(id) {
  const hit = mem.get(`f:${id}`);
  if (hit) return Promise.resolve(hit);
  if (!fullReq.has(id)) {
    fullReq.set(id, call('images', { ids: [id], full: true }).then((res) => {
      const url = toMap(res).get(id);
      if (!url) throw new Error('no photo');
      mem.set(`f:${id}`, url);
      return url;
    }).finally(() => fullReq.delete(id)));
  }
  return fullReq.get(id);
}

/** Lazy-load every <img data-thumb> that comes near the viewport. */
const io = 'IntersectionObserver' in window
  ? new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      fillImg(e.target);
    }
  }, { rootMargin: '700px 0px' })
  : null;

function fillImg(img, attempt = 0) {
  const id = Number(img.dataset.thumb);
  loadThumb(id, img.hasAttribute('data-cover'))
    .then((url) => {
      if (img.dataset.thumb !== String(id)) return;
      img.src = url;
      img.decode?.().catch(() => {}).finally(() => img.classList.add('is-loaded'));
      if (!img.decode) img.classList.add('is-loaded');
    })
    .catch(() => {
      // one more try for a flaky connection, then show the placeholder
      if (attempt < 2) setTimeout(() => fillImg(img, attempt + 1), 1500 * (attempt + 1));
      else img.classList.add('is-failed');
    });
}

export function observeThumbs(root) {
  root.querySelectorAll('img[data-thumb]:not(.is-loaded)').forEach((img) => {
    const hit = cachedThumb(Number(img.dataset.thumb));
    if (hit) {
      img.src = hit;
      img.classList.add('is-loaded');
    } else if (io) io.observe(img);
    else fillImg(img);
  });
}
