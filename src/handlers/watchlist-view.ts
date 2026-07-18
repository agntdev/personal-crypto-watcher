import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { inlineButton, inlineKeyboard } from "../toolkit/index.js";
import { getStorage, type WatchlistEntry } from "../lib/storage.js";
import { fetchPrice, formatPrice, formatChange, getCoinName } from "../lib/prices.js";

const composer = new Composer<Ctx>();

composer.callbackQuery("watchlist:view", async (ctx) => {
  await ctx.answerCallbackQuery();
  const userId = ctx.from?.id;
  if (!userId) return;

  const storage = getStorage();
  const watchlist = await storage.getWatchlist(userId);
  const settings = await storage.getSettings(userId);

  if (watchlist.length === 0) {
    await ctx.editMessageText(
      "Your watchlist is empty — tap ➕ Add coin to add your first coin.",
      { reply_markup: inlineKeyboard([[inlineButton("⬅️ Back to menu", "menu:main")]]) },
    );
    return;
  }

  const tickers = watchlist.filter((e) => e.enabled).map((e) => e.ticker);
  const prices = await fetchPrice(tickers[0]!, settings.fiatCurrency).then(async (first) => {
    const rest = await Promise.all(
      tickers.slice(1).map((t) => fetchPrice(t, settings.fiatCurrency)),
    );
    return [first, ...rest];
  });

  const priceMap = new Map(prices.map((p) => [p.ticker, p]));

  const lines = watchlist.map((entry) => {
    const p = priceMap.get(entry.ticker);
    const status = entry.enabled ? "" : " (paused)";
    if (!p || p.status === "error") return `${entry.friendlyName} (${entry.ticker})${status}: price unavailable`;
    return `${entry.friendlyName} (${entry.ticker})${status}: ${formatPrice(p.price)} ${formatChange(p.change24h)}`;
  });

  const manageButtons = watchlist.slice(0, 5).flatMap((entry) => [
    [
      inlineButton(
        `${entry.enabled ? "⏸" : "▶️"} ${entry.ticker}`,
        `wl:toggle:${entry.ticker}`,
      ),
      inlineButton("🗑", `wl:remove:${entry.ticker}`),
    ],
  ]);

  await ctx.editMessageText(
    `📋 Your watchlist\n\n${lines.join("\n")}`,
    {
      reply_markup: inlineKeyboard([
        ...manageButtons,
        [inlineButton("➕ Add coin", "add_coin:start")],
        [inlineButton("⬅️ Back to menu", "menu:main")],
      ]),
    },
  );
});

composer.callbackQuery(/^wl:toggle:(.+)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  const ticker = ctx.match[1];
  const userId = ctx.from?.id;
  if (!userId) return;

  const storage = getStorage();
  const watchlist = await storage.getWatchlist(userId);
  const entry = watchlist.find((e) => e.ticker === ticker);
  if (!entry) {
    await ctx.answerCallbackQuery({ text: "Coin not found." });
    return;
  }

  entry.enabled = !entry.enabled;
  await storage.setWatchlist(userId, watchlist);

  await ctx.answerCallbackQuery({
    text: `${ticker} ${entry.enabled ? "resumed" : "paused"}.`,
  });
});

composer.callbackQuery(/^wl:remove:(.+)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  const ticker = ctx.match[1];
  const userId = ctx.from?.id;
  if (!userId) return;

  const storage = getStorage();
  await storage.removeFromWatchlist(userId, ticker);

  const watchlist = await storage.getWatchlist(userId);
  if (watchlist.length === 0) {
    await ctx.editMessageText(
      "Your watchlist is empty — tap ➕ Add coin to add your first coin.",
      { reply_markup: inlineKeyboard([[inlineButton("⬅️ Back to menu", "menu:main")]]) },
    );
    return;
  }

  const settings = await storage.getSettings(userId);
  const tickers = watchlist.filter((e) => e.enabled).map((e) => e.ticker);
  const prices = await Promise.all(tickers.map((t) => fetchPrice(t, settings.fiatCurrency)));
  const priceMap = new Map(prices.map((p) => [p.ticker, p]));

  const lines = watchlist.map((entry) => {
    const p = priceMap.get(entry.ticker);
    const status = entry.enabled ? "" : " (paused)";
    if (!p || p.status === "error") return `${entry.friendlyName} (${entry.ticker})${status}: price unavailable`;
    return `${entry.friendlyName} (${entry.ticker})${status}: ${formatPrice(p.price)} ${formatChange(p.change24h)}`;
  });

  const manageButtons = watchlist.slice(0, 5).flatMap((entry) => [
    [
      inlineButton(
        `${entry.enabled ? "⏸" : "▶️"} ${entry.ticker}`,
        `wl:toggle:${entry.ticker}`,
      ),
      inlineButton("🗑", `wl:remove:${entry.ticker}`),
    ],
  ]);

  await ctx.editMessageText(
    `📋 Your watchlist\n\n${lines.join("\n")}`,
    {
      reply_markup: inlineKeyboard([
        ...manageButtons,
        [inlineButton("➕ Add coin", "add_coin:start")],
        [inlineButton("⬅️ Back to menu", "menu:main")],
      ]),
    },
  );
});

export default composer;
