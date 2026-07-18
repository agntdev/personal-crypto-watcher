import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { inlineButton, inlineKeyboard } from "../toolkit/index.js";
import { getStorage } from "../lib/storage.js";
import { fetchPrices, formatPrice, formatChange } from "../lib/prices.js";

const composer = new Composer<Ctx>();

composer.command("price", async (ctx) => {
  const userId = ctx.from?.id;
  if (!userId) return;

  const storage = getStorage();
  const watchlist = await storage.getWatchlist(userId);
  const settings = await storage.getSettings(userId);

  if (watchlist.length === 0) {
    await ctx.reply(
      "Your watchlist is empty — tap /start to add coins.",
      { reply_markup: inlineKeyboard([[inlineButton("➕ Add coin", "add_coin:start")]]) },
    );
    return;
  }

  const tickers = watchlist.filter((e) => e.enabled).map((e) => e.ticker);
  const prices = await fetchPrices(tickers, settings.fiatCurrency);

  const lines = prices.map((p) => {
    if (p.status === "error") return `${p.ticker}: price unavailable`;
    return `${p.ticker}: ${formatPrice(p.price)} (${formatChange(p.change24h)})`;
  });

  await ctx.reply(
    `📊 Watchlist prices\n\n${lines.join("\n")}`,
    { reply_markup: inlineKeyboard([[inlineButton("⬅️ Back to menu", "menu:main")]]) },
  );
});

export default composer;
