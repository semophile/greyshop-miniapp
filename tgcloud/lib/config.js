// Shop settings. Change here and `npm run deploy`.

/** Telegram user ids allowed to add/edit products. */
export const ADMINS = [2112569862, 839767456];

/** Username of the manager who receives "Хочу купить" messages (without @). */
export const MANAGER = 'somedobr';

/** Public channel username (without @) — fallback link for a product. */
export const CHANNEL = 'Grey_Shop16';

/** Where the Mini App is hosted (printed by `tgcloud push`). */
export const APP_URL = 'https://app9051417278.tgcloud.ai/';

export const isAdmin = (id) => ADMINS.includes(Number(id));
