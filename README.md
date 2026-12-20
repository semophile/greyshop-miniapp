# Grey Shop — Telegram Mini App

Каталог магазина одежды внутри Telegram: витрина с категориями, карточки с фото, админка прямо в мини-аппе и импорт товаров из постов канала.

- **Открыть в Telegram:** [@greyshoppbot](https://t.me/greyshoppbot?startapp)
- **Стек:** Vite, JavaScript, Telegram Serverless (tgcloud): SQLite, endpoints, обработчики бота

> Код опубликован для портфолио. Токены ботов, `.env`, базы данных, служебные файлы деплоя и сборки в репозиторий не входят.

---

## Как устроено

- `src/`, `index.html` — интерфейс мини-аппа (Vite).
- `tgcloud/schema.js` — таблицы SQLite.
- `tgcloud/endpoints/` — API мини-аппа: `catalog`, `images`, `adminProduct`, `adminCategories`, `adminSettings`, `adminData`.
- `tgcloud/handlers/` — обработчики бота: `message`, `callback_query`, `edited_channel_post` (подхват правок постов канала).
- `tgcloud/lib/` — общая логика: категории, разбор постов, работа с Bot API.
- `test/` — тесты разбора постов и логики каталога.

## Запуск

```bash
npm install
npm run dev     # локальный интерфейс
npm run build   # сборка в dist/ для публикации через tgcloud
```

Подробнее о платформе — в [AGENTS.md](AGENTS.md) и [docs/](docs/).
