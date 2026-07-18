# Personal Crypto Watcher — Bot specification

**Archetype:** custom

**Voice:** professional and concise — write every user-facing message, button label, error, and empty state in this voice.

A private Telegram bot for tracking cryptocurrency price movements with customizable alerts. Users manage watchlists of tickers, set price threshold and percentage change alerts, configure quiet hours, and receive morning summaries. The bot owner gains analytics on user activity and alert frequency through a dedicated admin interface.

> This is the complete contract for the bot. Implement EVERY entry point, flow, feature, integration, and edge case below. The completeness review checks the bot against this document after each build pass.

## Primary audience

- Individual crypto traders and investors
- Bot owner/administrator

## Success criteria

- Users successfully manage watchlists with alerts and quiet hours
- Admin receives accurate usage metrics and top alerts

## Entry points

Every feature must be reachable from the bot's command/button surface (button-first; only /start and /help are slash commands).

- **/start** (command, actor: user, command: /start) — Open onboarding and main menu
- **/price** (command, actor: user, command: /price) — Check current price of watchlist or specific ticker
- **Add coin** (button, actor: user, callback: add_coin:start) — Initiate coin addition flow with popular coin buttons or manual entry
- **Watchlist** (button, actor: user, callback: watchlist:view) — Display current watchlist entries with management options
- **/stats** (command, actor: owner, command: /stats) — Show admin analytics: user counts and top alerts

## Flows

### Onboarding
_Trigger:_ /start

1. Request timezone selection
2. Show tutorial and empty watchlist

_Data touched:_ User profile

### Add Coin
_Trigger:_ add_coin:start

1. Show popular coin buttons + manual entry
2. Confirm ticker validity
3. Set optional alerts

_Data touched:_ Watchlist entry

### Price Check
_Trigger:_ /price

1. Display watchlist prices or specific ticker price
2. Include 24h change and timestamp

_Data touched:_ Global ticker cache

### Admin Stats
_Trigger:_ /stats

1. Show active users
2. Display top N tickers by alerts
3. Show system health

_Data touched:_ Owner analytics

## Data entities

Durable data (must survive a restart) uses the toolkit's persistent store, never in-memory maps.

- **User profile** _(retention: persistent)_ — Telegram user metadata
  - fields: user_id, display_name, timezone, locale
- **Watchlist entry** _(retention: persistent)_ — User's crypto ticker monitoring configuration
  - fields: user_id, ticker, friendly_name, thresholds, percent_alert, last_notified, enabled
- **Global ticker cache** _(retention: session)_ — Latest known market prices
  - fields: ticker, price, timestamp, status
- **User settings** _(retention: persistent)_ — Notification and display preferences
  - fields: quiet_hours_start, quiet_hours_end, summary_time, cooldowns, fiat_currency
- **Alert event log** _(retention: persistent)_ — Record of triggered alerts
  - fields: timestamp, user_id, ticker, alert_type, old_price, new_price, delivered
- **Owner analytics** _(retention: persistent)_ — Aggregated usage metrics
  - fields: active_users, total_watchlists, top_tickers

## Integrations

- **Telegram** (required) — Bot API messaging
Call external APIs against their real contract (correct endpoints, ids, params); credentials from env. Do not fake responses.

## Owner controls

- /stats - View user counts and top alerts
- /alerts - View recent system health status
- Weekly digest configuration for admin reports

## Notifications

- Price threshold alerts with price change details
- Percentage move alerts with time window context
- Morning summary of watchlist prices
- Batched quiet hours alert summaries
- Admin incident notifications for price feed failures

## Permissions & privacy

- All user data is stored securely with access limited to owner
- Quiet hours suppress alerts during specified periods
- Watchlists remain private with no shared access

## Edge cases

- Unknown/invalid ticker handling with suggestions
- Price API failures with silent retries and admin alerts
- Alert cooldowns during market volatility
- Quiet hours alert batching and delivery timing

## Required tests

- Verify alert suppression during quiet hours with post-period delivery
- Test percentage alert triggering with 5% threshold over 1h
- Validate cooldown periods prevent repeated alerts

## Assumptions

- Default fiat currency is USD
- Popular coin buttons include BTC/ETH/TON
- Percentage alert defaults to 5% over 1h
- Price API failures trigger owner alerts but no user errors
