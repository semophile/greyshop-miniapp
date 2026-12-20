import { EndpointError } from 'sdk';
import { isAdmin } from './config.js';

/** Throws unless the Mini App user is one of the shop admins. */
export function requireAdmin(ctx) {
  if (!isAdmin(ctx?.initData?.user?.id)) throw new EndpointError('Только для админов', { code: 'FORBIDDEN' });
}

export const nowSec = () => Math.floor(Date.now() / 1000);
