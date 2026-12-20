// Parser tests on real Grey_Shop16 post formats. Run: node test/parse.test.mjs
import { parsePost, parsePrice } from '../tgcloud/lib/parse.js';
import assert from 'node:assert/strict';

let r = parsePost(`Анорак Napapijri

•Для настоящих вась🤙
•Красивый ярко-красный цвет
•На флисе

• Cond: 9/10

• Size:  L-XL

• Price: 6 990 RUB

За покупкой сюда: @somedobr`);
assert.equal(r.ok, true);
assert.equal(r.title, 'Анорак Napapijri');
assert.equal(r.kind, 'Анорак');
assert.equal(r.brand, 'Napapijri');
assert.equal(r.price, 6990);
assert.equal(r.size, 'L-XL');
assert.equal(r.cond, '9/10');
assert.equal(r.category, 'outer');
assert.deepEqual(r.descr, ['Для настоящих вась🤙', 'Красивый ярко-красный цвет', 'На флисе']);
assert.equal(r.sold, false);

r = parsePost(`ЗИПКА Pit bull Germany 🟠

• Cond: 8/10 (Ньюансы скину в ЛС)

• Size:  L-XL

• Price: ПРОДАНО ❌

За покупкой сюда: @somedobr`);
assert.equal(r.title, 'Зипка Pit Bull Germany');
assert.equal(r.category, 'hoodie');
assert.equal(r.sold, true);
assert.equal(r.price, null);
assert.equal(r.condNote, 'Ньюансы скину в ЛС');

r = parsePost(`Ветровка Stone island 💥

LIGHT SOFT SHELL

• Cond: 9/10

• Size:  M-L

• Price: МОМЕНТАЛЬНО ПРОДАНО ❌

За покупкой сюда: @somedobr`);
assert.equal(r.title, 'Ветровка Stone Island');
assert.deepEqual(r.descr, ['LIGHT SOFT SHELL']);
assert.equal(r.sold, true);

r = parsePost('Свитшот Weekend offender \n\n• Cond: 8/10\n\n• Size:  S\n\n• Price: 4500₽\n\nЗа покупкой сюда: @somedobr');
assert.equal(r.category, 'sweat');
assert.equal(r.price, 4500);
assert.equal(r.brand, 'Weekend Offender');

r = parsePost('Кофта Alpha industries \n\n• Cond:  10/10 \n\n• Size: XL\n\n• Price: 5.5к');
assert.equal(r.price, 5500);
assert.equal(r.category, 'sweat');

r = parsePost('Зипка  Ts \n\n• Cond: 7/10\n\n• Size:  XXL\n\n• Price: 3 000 ₽');
assert.equal(r.title, 'Зипка Ts');
assert.equal(r.size, 'XXL');

r = parsePost('Джинсы Levis 501\nРазмер: 32 / 32\nЦена: 3 500 руб');
assert.equal(r.category, 'pants');
assert.equal(r.size, '32/32');
assert.equal(r.price, 3500);

r = parsePost('Ваши отправки 🤝\n\nКаждому благодарен за доверие');
assert.equal(r.ok, false);
r = parsePost('Вас уже 900!\n\nСпасибо каждому подписанному на канал!');
assert.equal(r.ok, false);

assert.equal(parsePrice('12 500 руб'), 12500);
assert.equal(parsePrice('12 500 ₽'), 12500);
assert.equal(parsePrice('договорная'), null);
assert.equal(parsePrice('1.200.000'), 1200000);
console.log('parser: all tests passed');
