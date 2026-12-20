// Private messages to the bot.
// Admins forward channel posts here → each one becomes a catalog card.
// Everyone else gets a button that opens the catalog.

import { api } from 'sdk';
import { isAdmin } from '../lib/config.js';
import { parsePost } from '../lib/parse.js';
import { savePhoto, upsertFromMessage, listProducts } from '../lib/store.js';
import { getCategories } from '../lib/cats.js';
import { sendWelcome, productText, productKeyboard, esc, rub } from '../lib/bot.js';

export default async function (msg) {
  if (msg.chat?.type !== 'private') return;
  const chatId = msg.chat.id;
  const admin = isAdmin(msg.from?.id);
  const text = msg.caption ?? msg.text ?? '';

  if (!admin || /^\/(start|help)\b/.test(text)) {
    await sendWelcome(chatId, admin);
    return;
  }

  if (/^\/list\b/.test(text)) {
    const items = await listProducts();
    const lines = items.slice(0, 40).map((p) => `• ${esc(p.title)} — ${rub(p.price)}${p.size ? `, ${esc(p.size)}` : ''}`);
    await api.sendMessage({
      chat_id: chatId,
      parse_mode: 'HTML',
      text: items.length
        ? `<b>В каталоге: ${items.length}</b>\n\n${lines.join('\n')}${items.length > 40 ? '\n…' : ''}`
        : 'Каталог пока пуст. Перешли сюда пост из канала.',
    });
    return;
  }

  // Album photos come one message each; only one of them carries the caption.
  const hasPhoto = await savePhoto(msg);
  if (!text) {
    if (hasPhoto && !msg.media_group_id) {
      await api.sendMessage({ chat_id: chatId, text: 'Фото без описания. Перешли пост из канала целиком — с текстом.' });
    }
    return;
  }

  const cats = await getCategories();
  const parsed = parsePost(text, cats);
  if (!parsed.ok) {
    await api.sendMessage({
      chat_id: chatId,
      reply_parameters: { message_id: msg.message_id, allow_sending_without_reply: true },
      text: 'Не похоже на пост с товаром — не вижу строк Cond / Size / Price. Ничего не добавил.',
    });
    return;
  }

  const res = await upsertFromMessage(msg, parsed);
  if (res.action === 'skip_sold') {
    await api.sendMessage({
      chat_id: chatId,
      reply_parameters: { message_id: msg.message_id, allow_sending_without_reply: true },
      text: `«${parsed.title}» уже продан — в каталог не добавляю.`,
    });
    return;
  }
  await api.sendMessage({
    chat_id: chatId,
    reply_parameters: { message_id: msg.message_id, allow_sending_without_reply: true },
    parse_mode: 'HTML',
    text: productText(res.product, res.action, cats),
    reply_markup: productKeyboard(res.product, cats),
    link_preview_options: { is_disabled: true },
  });
}
