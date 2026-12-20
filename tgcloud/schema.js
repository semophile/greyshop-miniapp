import { table, integer, text, json, index, uniqueIndex } from 'sdk/db';

// One catalog item. Created when an admin forwards a channel post to the bot.
export const products = table('products', {
  id:        integer('id').primaryKey({ autoIncrement: true }),
  // Photos of a forwarded album arrive as separate messages sharing a media group;
  // this key ties them together: "g:<media_group_id>" or "m:<chat>:<message_id>".
  groupKey:  text('group_key').notNull().unique(),
  srcChatId: integer('src_chat_id'),        // channel the post was forwarded from
  srcMsg:    integer('src_msg'),            // message id in that channel
  link:      text('link'),                  // https://t.me/Grey_Shop16/329
  title:     text('title').notNull(),
  kind:      text('kind'),                  // "Анорак"
  brand:     text('brand'),                 // "Napapijri"
  category:  text('category').notNull().default('other'),
  descr:     json('descr'),                 // ["На флисе", …]
  cond:      text('cond'),                  // "9/10"
  condNote:  text('cond_note'),
  size:      text('size'),
  price:     integer('price'),              // RUB, null = по запросу
  status:    text('status').notNull().default('active'), // active | sold
  badge:     text('badge').notNull().default('auto'),    // "new" badge: auto (first 3 days) | on | off
  addedBy:   integer('added_by'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
}, (t) => ({
  src:    uniqueIndex('uidx_products_src').on(t.srcChatId, t.srcMsg),
  status: index('idx_products_status').on(t.status, t.createdAt),
}));

export const photos = table('photos', {
  id:       integer('id').primaryKey({ autoIncrement: true }),
  groupKey: text('group_key').notNull(),
  msgId:    integer('msg_id').notNull(),    // keeps album order
  thumbId:  text('thumb_id').notNull(),     // ~800px, for the grid
  fullId:   text('full_id').notNull(),      // ≤1600px, for the product page
  w:        integer('w'),
  h:        integer('h'),
}, (t) => ({
  msg:   uniqueIndex('uidx_photos_msg').on(t.groupKey, t.msgId),
}));

// Grid thumbnails as data URLs, so the catalog doesn't hit Telegram's file servers each time.
export const thumbs = table('thumbs', {
  photoId: integer('photo_id').primaryKey(),
  data:    text('data').notNull(),
});

// Catalog categories, editable in the admin panel (seeded from lib/categories.js).
export const categories = table('categories', {
  key:      text('key').primaryKey(),
  label:    text('label').notNull(),
  sort:     integer('sort').notNull().default(0),
  keywords: json('keywords'),             // word starts used to auto-detect the category
});
