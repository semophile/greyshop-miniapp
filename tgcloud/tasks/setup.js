// One-time bot setup: menu button → Mini App, command lists.
// Run: npx tgcloud run tasks/setup '{}'

import { api } from 'sdk';
import { ADMINS, APP_URL } from '../lib/config.js';

export default async function () {
  const me = await api.getMe();
  await api.setChatMenuButton({ menu_button: { type: 'web_app', text: 'Каталог', web_app: { url: APP_URL } } });
  await api.setMyCommands({ commands: [{ command: 'start', description: 'Открыть каталог' }] });

  const adminCommands = [
    { command: 'start', description: 'Каталог и инструкция' },
    { command: 'list', description: 'Что сейчас в каталоге' },
  ];
  const admins = [];
  for (const id of ADMINS) {
    try {
      await api.setMyCommands({ commands: adminCommands, scope: { type: 'chat', chat_id: id } });
      admins.push(`${id}: ok`);
    } catch (e) {
      admins.push(`${id}: ${e.description ?? e}`); // admin hasn't pressed /start yet
    }
  }
  return { bot: `@${me.username}`, id: me.id, admins };
}
