// Calls the bot's Serverless endpoints (tgcloud/endpoints/*).
// Outside Telegram, `?demo` switches to fake data so the UI can be previewed in a browser.

import { tg, inTelegram } from './tg.js';

export const demo = !inTelegram && (import.meta.env.DEV || new URLSearchParams(location.search).has('demo'));

let demoApi = null;

export async function call(name, input = {}) {
  if (demo) {
    demoApi ??= await import('./demo.js');
    return demoApi.call(name, input);
  }
  return new Promise((resolve, reject) => {
    tg.Serverless.call(name, input, (err, res) => (err ? reject(err) : resolve(res)));
  });
}
