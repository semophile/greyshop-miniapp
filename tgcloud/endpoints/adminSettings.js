// Admin panel → shop settings: { manager: "somedobr" } (who receives "Хочу купить")

import { EndpointError } from 'sdk';
import { requireAdmin } from '../lib/guard.js';
import { saveSettings } from '../lib/cats.js';

export default async function (input, ctx) {
  requireAdmin(ctx);
  const s = await saveSettings(input);
  if (!s) throw new EndpointError('Ник должен быть как в Telegram: латиница, цифры и _, от 5 символов', { code: 'BAD_USERNAME' });
  return { settings: s };
}
