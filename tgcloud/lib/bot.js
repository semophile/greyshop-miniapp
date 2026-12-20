// Bot messages and keyboards.

import { api } from 'sdk';
import { APP_URL } from './config.js';
import { categoryLabel } from './categories.js';

export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const rub = (n) => (n == null ? 'цена по запросу' : `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} ₽`);

export const openAppButton = (text = '🛍 Открыть каталог') => ({ text, web_app: { url: APP_URL } });

export async function sendWelcome(chatId, admin) {
  let text = '<b>GREY SHOP</b>\nШмот в наличии — смотри каталог 👇';
  if (admin) {
    text += '\n\n<b>Для админа</b>\n'
      + '• Перешли сюда пост из канала — товар сам появится в каталоге.\n'
      + '• Пост поменяли на «ПРОДАНО» — перешли его ещё раз, товар уберётся.\n'
      + '• Под каждым товаром есть кнопки: категория, продано, удалить.\n'
      + '• Полная админка (правка товаров, категории, настройки) — в каталоге, кнопка «Админка».\n'
      + '• /list — что сейчас в каталоге.';
  }
  await api.sendMessage({
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    reply_markup: { inline_keyboard: [[openAppButton()]] },
  });
  if (admin) {
    // admin-only command menu (can only be set once the admin has opened the chat)
    await api.setMyCommands({
      commands: [
        { command: 'start', description: 'Каталог и инструкция' },
        { command: 'list', description: 'Что сейчас в каталоге' },
      ],
      scope: { type: 'chat', chat_id: chatId },
    }).catch(() => {});
  }
}

const HEAD = {
  created: '✅ <b>Добавлено в каталог</b>',
  updated: '🔄 <b>Обновлено</b>',
  sold: '💸 <b>Продано — убрано из каталога</b>',
  restored: '↩️ <b>Снова в наличии</b>',
  category: '🗂 <b>Категория изменена</b>',
  view: '🧾 <b>Товар</b>',
};

export function productText(p, head = 'view', cats) {
  const meta = [rub(p.price), p.size && `📏 ${esc(p.size)}`, p.cond && `✨ ${esc(p.cond)}`].filter(Boolean).join('  ·  ');
  const lines = [
    HEAD[head] ?? HEAD.view,
    '',
    `<b>${esc(p.title)}</b>`,
    meta,
    `🗂 ${esc(categoryLabel(p.category, cats))}`,
  ];
  if (p.link) lines.push(`🔗 ${esc(p.link)}`);
  if (p.status === 'sold' && head !== 'sold') lines.push('', '⚠️ Сейчас скрыт из каталога (продано)');
  return lines.join('\n');
}

export function productKeyboard(p, cats) {
  const rows = [[{ text: `🗂 Категория: ${categoryLabel(p.category, cats)}`, callback_data: `cat:${p.id}` }]];
  rows.push(p.status === 'sold'
    ? [{ text: '↩️ Вернуть в наличие', callback_data: `act:${p.id}` }, { text: '🗑 Удалить', callback_data: `del:${p.id}` }]
    : [{ text: '💸 Продано', callback_data: `sold:${p.id}` }, { text: '🗑 Удалить', callback_data: `del:${p.id}` }]);
  rows.push([openAppButton()]);
  return { inline_keyboard: rows };
}

export function categoryKeyboard(p, cats) {
  const btns = cats.map((c) => ({
    text: (c.key === p.category ? '✓ ' : '') + c.label,
    callback_data: `setcat:${p.id}:${c.key}`,
  }));
  const rows = [];
  for (let i = 0; i < btns.length; i += 2) rows.push(btns.slice(i, i + 2));
  rows.push([{ text: '← Назад', callback_data: `back:${p.id}` }]);
  return { inline_keyboard: rows };
}

export function confirmDeleteKeyboard(p) {
  return {
    inline_keyboard: [[
      { text: '🗑 Да, удалить', callback_data: `del!:${p.id}` },
      { text: 'Отмена', callback_data: `back:${p.id}` },
    ]],
  };
}
