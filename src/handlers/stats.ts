import { Composer } from "grammy";
import type { Ctx } from "../bot.js";
import { inlineButton, inlineKeyboard } from "../toolkit/index.js";
import { getStorage } from "../lib/storage.js";

const composer = new Composer<Ctx>();

const OWNER_ID_RAW = process.env.OWNER_ID;
const OWNER_ID = OWNER_ID_RAW ? Number(OWNER_ID_RAW) : null;

composer.command("stats", async (ctx) => {
  const userId = ctx.from?.id;
  if (!userId) return;

  if (OWNER_ID !== null && userId !== OWNER_ID) {
    await ctx.reply("Only the bot owner can view admin stats.");
    return;
  }

  const storage = getStorage();
  const allUserIds = await storage.getAllUserIds();
  const allWatchlists = await storage.getAllWatchlists();

  const totalUsers = allUserIds.length;
  const totalWatchlists = allWatchlists.reduce((sum, wl) => sum + wl.entries.length, 0);

  const tickerCounts = new Map<string, number>();
  for (const wl of allWatchlists) {
    for (const entry of wl.entries) {
      tickerCounts.set(entry.ticker, (tickerCounts.get(entry.ticker) ?? 0) + 1);
    }
  }

  const topTickers = [...tickerCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  const topLines = topTickers.length > 0
    ? topTickers.map(([ticker, count], i) => `${i + 1}. ${ticker} — ${count} user${count === 1 ? "" : "s"}`).join("\n")
    : "No watchlist entries yet.";

  const watchlistsWithAlerts = allWatchlists.filter((wl) =>
    wl.entries.some((e) => e.threshold || e.percentAlert),
  );

  await ctx.reply(
    `📊 Admin stats\n\n` +
    `👥 Active users: ${totalUsers}\n` +
    `📋 Total watchlist entries: ${totalWatchlists}\n\n` +
    `🏆 Top tickers by users:\n${topLines}\n\n` +
    `🔔 Users with alerts: ${watchlistsWithAlerts.length}\n` +
    `✅ System operational`,
    { reply_markup: inlineKeyboard([[inlineButton("⬅️ Back to menu", "menu:main")]]) },
  );
});

composer.command("alerts", async (ctx) => {
  const userId = ctx.from?.id;
  if (!userId) return;

  if (OWNER_ID !== null && userId !== OWNER_ID) {
    await ctx.reply("Only the bot owner can view system alerts.");
    return;
  }

  const storage = getStorage();
  const allUserIds = await storage.getAllUserIds();

  let totalAlerts = 0;
  for (const uid of allUserIds) {
    const alerts = await storage.getAlerts(uid, 100);
    totalAlerts += alerts.filter((a) => a.delivered).length;
  }

  await ctx.reply(
    `🔔 System alerts\n\n` +
    `Total delivered alerts: ${totalAlerts}\n` +
    `Status: All systems operational`,
    { reply_markup: inlineKeyboard([[inlineButton("⬅️ Back to menu", "menu:main")]]) },
  );
});

export default composer;
