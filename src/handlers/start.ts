import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { registerMainMenuItem, mainMenuKeyboard, inlineButton, inlineKeyboard } from "../toolkit/index.js";
import { getStorage } from "../lib/storage.js";

registerMainMenuItem({ label: "💰 Price", data: "menu:price", order: 10 });
registerMainMenuItem({ label: "➕ Add coin", data: "add_coin:start", order: 20 });
registerMainMenuItem({ label: "📋 Watchlist", data: "watchlist:view", order: 30 });
registerMainMenuItem({ label: "📊 Stats", data: "menu:stats", order: 40 });

const WELCOME = "👋 Welcome! Tap a button below to get started.";

const TIMEZONE_KB = inlineKeyboard([
  [inlineButton("UTC", "tz:UTC"), inlineButton("US Eastern", "tz:America/New_York")],
  [inlineButton("US Pacific", "tz:America/Los_Angeles"), inlineButton("Europe/London", "tz:Europe/London")],
  [inlineButton("Asia/Tokyo", "tz:Asia/Tokyo"), inlineButton("Asia/Shanghai", "tz:Asia/Shanghai")],
]);

const TUTORIAL = "Here's what you can do:\n\n" +
  "💰 Check crypto prices\n" +
  "➕ Add coins to your watchlist\n" +
  "📋 View your watchlist\n" +
  "🔔 Set price alerts\n\n" +
  "Tap a button below to get started.";

const composer = new Composer<Ctx>();

composer.command("start", async (ctx) => {
  const userId = ctx.from?.id;
  if (!userId) return;
  const storage = getStorage();
  const existing = await storage.getUser(userId);
  if (!existing) {
    await storage.setUser({
      userId,
      displayName: ctx.from?.first_name ?? "User",
      timezone: "UTC",
      locale: "en",
    });
    await storage.setSettings(userId, { cooldowns: {}, fiatCurrency: "usd" });
    ctx.session.step = "awaiting_timezone";
    await ctx.reply(
      "👋 Welcome to Crypto Watcher!\n\nFirst, pick your timezone:",
      { reply_markup: TIMEZONE_KB },
    );
    return;
  }
  await ctx.reply(WELCOME, { reply_markup: mainMenuKeyboard() });
});

composer.callbackQuery("menu:main", async (ctx) => {
  await ctx.answerCallbackQuery();
  await ctx.editMessageText(WELCOME, { reply_markup: mainMenuKeyboard() });
});

composer.callbackQuery("menu:price", async (ctx) => {
  await ctx.answerCallbackQuery();
  const { formatPrice, formatChange, fetchPrices } = await import("../lib/prices.js");
  const storage = getStorage();
  const userId = ctx.from?.id;
  if (!userId) return;

  const watchlist = await storage.getWatchlist(userId);
  if (watchlist.length === 0) {
    await ctx.editMessageText(
      "Your watchlist is empty — tap ➕ Add coin to add your first coin.",
      { reply_markup: inlineKeyboard([[inlineButton("⬅️ Back to menu", "menu:main")]]) },
    );
    return;
  }

  const tickers = watchlist.filter((e) => e.enabled).map((e) => e.ticker);
  if (tickers.length === 0) {
    await ctx.editMessageText(
      "No active coins in your watchlist.",
      { reply_markup: inlineKeyboard([[inlineButton("⬅️ Back to menu", "menu:main")]]) },
    );
    return;
  }

  const prices = await fetchPrices(tickers);

  const lines = prices.map((p) => {
    if (p.status === "error") return `${p.ticker}: price unavailable`;
    return `${p.ticker}: ${formatPrice(p.price)} (${formatChange(p.change24h)})`;
  });

  await ctx.editMessageText(
    `📊 Prices\n\n${lines.join("\n")}`,
    { reply_markup: inlineKeyboard([[inlineButton("⬅️ Back to menu", "menu:main")]]) },
  );
});

composer.callbackQuery("menu:stats", async (ctx) => {
  await ctx.answerCallbackQuery();
  await ctx.editMessageText(
    "Only the bot owner can view admin stats. Use /stats instead.",
    { reply_markup: inlineKeyboard([[inlineButton("⬅️ Back to menu", "menu:main")]]) },
  );
});

composer.callbackQuery(/^tz:(.+)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  const tz = ctx.match[1];
  const userId = ctx.from?.id;
  if (!userId || ctx.session.step !== "awaiting_timezone") return;

  const storage = getStorage();
  const user = await storage.getUser(userId);
  if (user) {
    user.timezone = tz;
    await storage.setUser(user);
  }

  ctx.session.step = undefined;
  await ctx.editMessageText(
    `${TUTORIAL}\n\n✅ Timezone set to ${tz}.`,
    { reply_markup: mainMenuKeyboard() },
  );
});

export default composer;
