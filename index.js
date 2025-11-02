// Mini Torts Bot - Node.js Telegram bot using Telegraf + Express
const express = require('express');
const bodyParser = require('body-parser');
const { Telegraf, Markup } = require('telegraf');
const fs = require('fs');
const path = require('path');

const CONFIG_PATH = path.join(__dirname, 'config.json');
const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));

const BOT_TOKEN = process.env.BOT_TOKEN || config.bot_token || '';
const PROVIDER_TOKEN = process.env.PROVIDER_TOKEN || config.provider_token || ''; // payments provider token (optional)
const ADMIN_ID = process.env.ADMIN_ID || config.admin_id || '';

const bot = new Telegraf(process.env.BOT_TOKEN || 'BOT_TOKEN_PLACEHOLDER');
const app = express();
app.use(bodyParser.json());

// In-memory sessions and orders (for demo)
const sessions = new Map();
const orders = []; // each order: { id, chatId, user, items, total, address, phone, status, paid, proofFileId }

function getSession(chatId) {
  if (!sessions.has(chatId)) sessions.set(chatId, { cart: [], lang: 'ru', step: null, orderDraft: null});
  return sessions.get(chatId);
}

const TEXT = {
  ru: {
    start: (name) => `Привет! Добро пожаловать в ${config.shop_name}. Используй /menu чтобы посмотреть каталог или /lang для смены языка.`,
    menu: 'Меню',
    cart: 'Корзина',
    checkout: 'Оформить заказ',
    pay_manual: 'Оплатить вручную (карта/QR)',
    pay_online: 'Оплатить онлайн (картой)',
    send_proof: 'Отправить скрин оплаты',
    back: 'Назад',
    added: 'Добавлено в корзину',
    cart_empty: 'Ваша корзина пуста',
    enter_address: 'Введите адрес доставки или напишите "самовывоз".',
    ask_phone: 'Отправьте номер телефона для связи.',
    order_sent: 'Заказ отправлен! Ожидайте подтверждения.',
    choose_lang: 'Выберите язык / Choose language',
    order_status: 'Статус заказа',
    manual_pay_instructions: 'Оплатите на карту: {card}\nИли по СБП/QR: {qr}\nПосле оплаты прикрепите скриншот оплаты кнопкой "Отправить скрин оплаты".',
    proof_received: 'Спасибо! Платежный скриншот получен, ожидайте подтверждения.'
  },
  en: {
    start: (name) => `Hi! Welcome to ${config.shop_name}. Use /menu to see catalog or /lang to change language.`,
    menu: 'Menu',
    cart: 'Cart',
    checkout: 'Checkout',
    pay_manual: 'Pay manually (card/QR)',
    pay_online: 'Pay online (card)',
    send_proof: 'Send payment proof',
    back: 'Back',
    added: 'Added to cart',
    cart_empty: 'Your cart is empty',
    enter_address: 'Enter delivery address or type "pickup".',
    ask_phone: 'Send a phone number for contact.',
    order_sent: 'Order submitted! Wait for confirmation.',
    choose_lang: 'Choose language / Выберите язык',
    order_status: 'Order status',
    manual_pay_instructions: 'Pay to card: {card}\nOr via QR/SBP: {qr}\nAfter payment attach screenshot using "Send payment proof".',
    proof_received: 'Thanks! Payment proof received, awaiting confirmation.'
  }
};

// Commands
bot.start((ctx) => {
  const s = getSession(ctx.chat.id);
  ctx.reply(TEXT[s.lang].start(config.shop_name), Markup.keyboard([[TEXT[s.lang].menu],[TEXT[s.lang].cart]]).resize());
});

bot.command('lang', (ctx) => {
  return ctx.reply(TEXT.ru.choose_lang, Markup.inlineKeyboard([
    Markup.button.callback('Русский', 'lang_ru'),
    Markup.button.callback('English', 'lang_en')
  ]));
});

bot.action('lang_ru', (ctx) => {
  const s = getSession(ctx.chat.id); s.lang = 'ru';
  ctx.answerCbQuery('Язык: русский');
  ctx.editMessageText('Язык установлен: русский');
});
bot.action('lang_en', (ctx) => {
  const s = getSession(ctx.chat.id); s.lang = 'en';
  ctx.answerCbQuery('Language: English');
  ctx.editMessageText('Language set: English');
});

// Show menu
bot.hears(new RegExp('^(' + TEXT.ru.menu + '|' + TEXT.en.menu + ')$','i'), (ctx) => {
  const s = getSession(ctx.chat.id);
  const lang = s.lang;
  const items = config.catalog;
  const rows = items.map(it => Markup.button.callback(`${it.name} — ${it.price}`, `add_${it.id}`));
  ctx.reply('📋 ' + (lang === 'ru' ? 'Каталог' : 'Catalog'), Markup.inlineKeyboard(
    rows.map(r => [r])
  ));
});

// Add item actions
(function registerItems(){
  const items = config.catalog;
  items.forEach(it => {
    bot.action('add_' + it.id, (ctx) => {
      const s = getSession(ctx.chat.id);
      s.cart.push(it);
      ctx.answerCbQuery();
      ctx.reply((s.lang === 'ru' ? TEXT.ru.added : TEXT.en.added) + `: ${it.name}`);
    });
  });
})();

// View cart
bot.hears(new RegExp('^(' + TEXT.ru.cart + '|' + TEXT.en.cart + ')$','i'), (ctx) => {
  const s = getSession(ctx.chat.id);
  if (!s.cart.length) return ctx.reply(TEXT[s.lang].cart_empty);
  let text = '🧾 ' + (s.lang === 'ru' ? 'Ваша корзина:' : 'Your cart:') + '\n\n';
  let total = 0;
  s.cart.forEach((it, idx) => {
    text += `${idx+1}) ${it.name} — ${it.price}\n`;
    total += Number(it.price);
  });
  text += `\n💵 Total: $${total}`;
  ctx.reply(text, Markup.inlineKeyboard([
    [Markup.button.callback((s.lang==='ru'?'Оформить':'Checkout'), 'checkout')],
    [Markup.button.callback((s.lang==='ru'?TEXT.ru.pay_manual:TEXT.en.pay_manual), 'manual_pay')]
  ]));
});

// Checkout flow
bot.action('checkout', (ctx) => {
  const s = getSession(ctx.chat.id);
  if (!s.cart.length) return ctx.reply(TEXT[s.lang].cart_empty);
  s.step = 'await_address';
  ctx.reply(TEXT[s.lang].enter_address);
});

// Manual payment option
bot.action('manual_pay', (ctx) => {
  const s = getSession(ctx.chat.id);
  const tpl = (s.lang==='ru' ? TEXT.ru.manual_pay_instructions : TEXT.en.manual_pay_instructions);
  const msg = tpl.replace('{card}', config.payment.card).replace('{qr}', config.payment.qr);
  ctx.reply(msg, Markup.inlineKeyboard([[Markup.button.callback((s.lang==='ru'?TEXT.ru.send_proof:TEXT.en.send_proof), 'send_proof')]]));
});

// Handler for sending proof (or users can send photo)
bot.action('send_proof', (ctx) => {
  const s = getSession(ctx.chat.id);
  s.step = 'await_proof';
  ctx.reply((s.lang==='ru'?TEXT.ru.send_proof:TEXT.en.send_proof));
});

bot.on('photo', async (ctx) => {
  const s = getSession(ctx.chat.id);
  if (s.step === 'await_proof') {
    const photos = ctx.message.photo;
    const fileId = photos[photos.length-1].file_id;
    // find last order by this chat that is unpaid and new
    const ord = orders.slice().reverse().find(o => o.chatId === ctx.chat.id && !o.paid);
    if (ord) {
      ord.proofFileId = fileId;
      ord.paid = true;
      ord.status = 'paid_pending';
      await ctx.reply((s.lang==='ru'?TEXT.ru.proof_received:TEXT.en.proof_received));
      // notify admin
      await bot.telegram.sendPhoto(ADMIN_ID, fileId, { caption: `Оплата - заказ #${ord.id} от ${ctx.from.username || ctx.from.first_name}` });
      await bot.telegram.sendMessage(ADMIN_ID, `Заказ #${ord.id} помечен как оплаченный (пришёл скрин).`);
      s.step = null;
    } else {
      ctx.reply('Нет активного заказа для прикрепления скриншота.');
    }
    return;
  }
  // otherwise ignore or reply
});

// Text handler for address/phone flow
bot.on('text', async (ctx) => {
  const s = getSession(ctx.chat.id);
  const text = ctx.message.text.trim();
  if (s.step === 'await_address') {
    s.orderDraft = {
      address: text,
      phone: null,
      items: s.cart.slice(),
      total: s.cart.reduce((a,b)=>a+Number(b.price),0),
      status: 'new',
      paid: false
    };
    s.step = 'await_phone';
    return ctx.reply(TEXT[s.lang].ask_phone);
  } else if (s.step === 'await_phone') {
    s.orderDraft.phone = text;
    // finalize order: create order object and notify admin
    const id = orders.length + 1;
    const order = {
      id, chatId: ctx.chat.id, user: ctx.from.username || ctx.from.first_name || ctx.chat.id,
      items: s.orderDraft.items, total: s.orderDraft.total, address: s.orderDraft.address,
      phone: s.orderDraft.phone, status: 'new', paid: false, proofFileId: null
    };
    orders.push(order);
    // notify admin
    await bot.telegram.sendMessage(ADMIN_ID, `Новый заказ #${id} от ${order.user}\nСумма: $${order.total}\nАдрес: ${order.address}\nТелефон: ${order.phone}\nТовары: ${order.items.map(i=>i.name).join(', ')}`);
    await ctx.reply(TEXT[s.lang].order_sent);
    s.step = null;
    s.cart = [];
    s.orderDraft = null;
    return;
  }
  // fallback: simple commands
  if (/^\/start$/i.test(text)) return bot.start(ctx);
  ctx.reply('✅');
});

// Admin commands (view orders, set status)
bot.command('orders', async (ctx) => {
  if (String(ctx.from.id) !== String(ADMIN_ID)) return ctx.reply('⛔️ Нет доступа');
  if (!orders.length) return ctx.reply('Нет заказов');
  for (const o of orders.slice().reverse()) {
    const paidText = o.paid ? '✅ Оплачен' : '❌ Неоплачен';
    await ctx.reply(`Заказ #${o.id} — $${o.total} — ${paidText}\nСтатус: ${o.status}\nАдрес: ${o.address}\nТелефон: ${o.phone}\nТовары: ${o.items.map(i=>i.name).join(', ')}`, Markup.inlineKeyboard([
      [Markup.button.callback('Пометить готов', `set_ready_${o.id}`), Markup.button.callback('В пути', `set_onway_${o.id}`)],
      [Markup.button.callback('Выполнен', `set_done_${o.id}`)]
    ]));
  }
});

// Actions to update order status by admin
bot.action(/set_ready_(\d+)/, async (ctx) => {
  if (String(ctx.from.id) !== String(ADMIN_ID)) return ctx.answerCbQuery('No access');
  const id = Number(ctx.match[1]);
  const o = orders.find(x=>x.id===id);
  if (o) { o.status = 'ready'; await bot.telegram.sendMessage(o.chatId, 'Ваш заказ готов.'); ctx.answerCbQuery('OK'); ctx.editMessageText('Статус обновлён'); }
});
bot.action(/set_onway_(\d+)/, async (ctx) => {
  if (String(ctx.from.id) !== String(ADMIN_ID)) return ctx.answerCbQuery('No access');
  const id = Number(ctx.match[1]);
  const o = orders.find(x=>x.id===id);
  if (o) { o.status = 'onway'; await bot.telegram.sendMessage(o.chatId, 'Ваш заказ в пути.'); ctx.answerCbQuery('OK'); ctx.editMessageText('Статус обновлён'); }
});
bot.action(/set_done_(\d+)/, async (ctx) => {
  if (String(ctx.from.id) !== String(ADMIN_ID)) return ctx.answerCbQuery('No access');
  const id = Number(ctx.match[1]);
  const o = orders.find(x=>x.id===id);
  if (o) { o.status = 'done'; await bot.telegram.sendMessage(o.chatId, 'Ваш заказ доставлен. Спасибо!'); ctx.answerCbQuery('OK'); ctx.editMessageText('Статус обновлён'); }
});

// Express routes for webhook (optional)
app.post('/webhook', (req, res) => {
  bot.handleUpdate(req.body).then(()=>res.send('ok')).catch(e=>{console.error(e); res.status(500).send('error');});
});

app.get('/', (req,res) => {
  res.send('Mini Torts Bot is running');
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log('Server listening on', PORT);
});

// Launch bot
bot.launch().then(()=>console.log('Bot launched')).catch(console.error);
