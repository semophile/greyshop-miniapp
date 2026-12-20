// Admin buttons under a product card in the bot chat.

import { api, BotApiError } from 'sdk';
import { isAdmin } from '../lib/config.js';
import { getCategories } from '../lib/cats.js';
import { getProduct, setStatus, setCategory, deleteProduct } from '../lib/store.js';
import { productText, productKeyboard, categoryKeyboard, confirmDeleteKeyboard } from '../lib/bot.js';

export default async function (q) {
  const answer = (text) => api.answerCallbackQuery({ callback_query_id: q.id, text });
  if (!isAdmin(q.from.id)) return answer('Только для админов');

  const [cmd, rawId, arg] = String(q.data || '').split(':');
  const msg = q.message;
  const edit = async (text, reply_markup) => {
    try {
      await api.editMessageText({
        chat_id: msg.chat.id, message_id: msg.message_id, text, reply_markup,
        parse_mode: 'HTML', link_preview_options: { is_disabled: true },
      });
    } catch (e) {
      if (!(e instanceof BotApiError && /not modified/i.test(e.description))) throw e;
    }
  };
  const editMarkup = async (reply_markup) => {
    try {
      await api.editMessageReplyMarkup({ chat_id: msg.chat.id, message_id: msg.message_id, reply_markup });
    } catch (e) {
      if (!(e instanceof BotApiError && /not modified/i.test(e.description))) throw e;
    }
  };

  const cats = await getCategories();
  let p = await getProduct(rawId);
  if (!p) {
    await edit('🗑 Товар удалён из каталога.', { inline_keyboard: [] });
    return answer('Товара уже нет');
  }

  switch (cmd) {
    case 'cat':
      await editMarkup(categoryKeyboard(p, cats));
      return answer();
    case 'setcat':
      if (!cats.some((c) => c.key === arg)) return answer('Нет такой категории');
      p = await setCategory(p.id, arg);
      await edit(productText(p, 'category', cats), productKeyboard(p, cats));
      return answer('Готово');
    case 'sold':
      p = await setStatus(p.id, 'sold');
      await edit(productText(p, 'sold', cats), productKeyboard(p, cats));
      return answer('Убрано из каталога');
    case 'act':
      p = await setStatus(p.id, 'active');
      await edit(productText(p, 'restored', cats), productKeyboard(p, cats));
      return answer('Снова в каталоге');
    case 'del':
      await editMarkup(confirmDeleteKeyboard(p));
      return answer();
    case 'del!':
      await deleteProduct(p.id);
      await edit(`🗑 <b>Удалено:</b> ${p.title.replace(/</g, '&lt;')}`, { inline_keyboard: [] });
      return answer('Удалено');
    case 'back':
      await edit(productText(p, 'view', cats), productKeyboard(p, cats));
      return answer();
    default:
      return answer();
  }
}
