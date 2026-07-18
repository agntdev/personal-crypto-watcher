import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { inlineButton, inlineKeyboard } from "../toolkit/index.js";
import { getStorage } from "../lib/storage.js";
import { getPopularCoins, getCoinName, fetchPrice, formatPrice } from "../lib/prices.js";

const POPULAR_BTNS = Object.entries(getPopularCoins()).map(([ticker, info]) => {
  return [inlineButton(`${info.name} (${ticker})`, `add:pick:${ticker}`)];
});

const backToMenu = inlineKeyboard([[inlineButton("⬅️ Back to menu", "menu:main")]]);

const composer = new Composer<Ctx>();

composer.callbackQuery("add_coin:start", async (ctx) => {
  await ctx.answerCallbackQuery();
  ctx.session.step = "add_coin_choosing";
  const kb = inlineKeyboard([
    ...POPULAR_BTNS,
    [inlineButton("✏️ Enter manually", "add:manual")],
    [inlineButton("⬅️ Back to menu", "menu:main")],
  ]);
  await ctx.editMessageText(
    "Pick a popular coin or type a ticker manually:",
    { reply_markup: kb },
  );
});

composer.callbackQuery("add:manual", async (ctx) => {
  await ctx.answerCallbackQuery();
  ctx.session.step = "add_coin_typing";
  await ctx.editMessageText(
    "Type the ticker symbol (e.g. BTC, ETH, SOL):",
    { reply_markup: inlineKeyboard([[inlineButton("❌ Cancel", "menu:main")]]) },
  );
});

composer.callbackQuery(/^add:pick:(.+)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  const ticker = ctx.match[1];
  const userId = ctx.from?.id;
  if (!userId) return;

  ctx.session.addCoinTicker = ticker;
  ctx.session.addCoinName = getCoinName(ticker);

  const storage = getStorage();
  const settings = await storage.getSettings(userId);
  const priceData = await fetchPrice(ticker, settings.fiatCurrency);

  if (priceData.status === "error") {
    await ctx.editMessageText(
      `Couldn't find price data for ${ticker}. Check the spelling and try again.`,
      { reply_markup: inlineKeyboard([[inlineButton("⬅️ Back to menu", "menu:main")]]) },
    );
    return;
  }

  const priceText = formatPrice(priceData.price);
  const kb = inlineKeyboard([
    [inlineButton("✅ Add to watchlist", `add:confirm:${ticker}`)],
    [inlineButton("❌ Cancel", "menu:main")],
  ]);

  await ctx.editMessageText(
    `${getCoinName(ticker)} (${ticker})\nPrice: ${priceText}\n\nAdd this coin to your watchlist?`,
    { reply_markup: kb },
  );
});

composer.callbackQuery(/^add:confirm:(.+)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  const ticker = ctx.match[1];
  const userId = ctx.from?.id;
  if (!userId) return;

  const storage = getStorage();
  await storage.addToWatchlist(userId, {
    ticker,
    friendlyName: getCoinName(ticker),
    enabled: true,
    percentAlert: 5,
  });

  ctx.session.addCoinTicker = undefined;
  ctx.session.addCoinName = undefined;
  ctx.session.step = undefined;

  await ctx.editMessageText(
    `✅ ${getCoinName(ticker)} (${ticker}) added to your watchlist.`,
    { reply_markup: inlineKeyboard([
      [inlineButton("➕ Add another", "add_coin:start")],
      [inlineButton("📋 View watchlist", "watchlist:view")],
      [inlineButton("⬅️ Back to menu", "menu:main")],
    ]) },
  );
});

composer.on("message:text", async (ctx, next) => {
  if (ctx.session.step !== "add_coin_typing") return next();

  const text = ctx.message.text.trim().toUpperCase();
  if (!/^[A-Z0-9]{1,10}$/.test(text)) {
    await ctx.reply(
      "That doesn't look like a valid ticker. Try again (e.g. BTC, ETH, SOL):",
    );
    return;
  }

  const userId = ctx.from.id;
  ctx.session.addCoinTicker = text;
  ctx.session.addCoinName = getCoinName(text);

  const storage = getStorage();
  const settings = await storage.getSettings(userId);
  const priceData = await fetchPrice(text, settings.fiatCurrency);

  if (priceData.status === "error") {
    await ctx.reply(
      `Couldn't find price data for ${text}. Check the spelling and try again.`,
    );
    return;
  }

  const priceText = formatPrice(priceData.price);
  ctx.session.step = undefined;

  const kb = inlineKeyboard([
    [inlineButton("✅ Add to watchlist", `add:confirm:${text}`)],
    [inlineButton("❌ Cancel", "menu:main")],
  ]);

  await ctx.reply(
    `${getCoinName(text)} (${text})\nPrice: ${priceText}\n\nAdd this coin to your watchlist?`,
    { reply_markup: kb },
  );
});

export default composer;
