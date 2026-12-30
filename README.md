# Telegram Deep Link Watcher

Clean, simple posts of every documented Telegram deep link — like @DeepLink,
but automatic and always up to date.

## Source

- HTML: https://corefork.telegram.org/api/links
- Markdown: https://corefork.telegram.org/api/links.md

Every run fetches both and cross-checks their inventories; a failed fetch or
mismatch stops the run before anything is posted.

## Post format

```
AI compose tone
tg:addstyle
tg://addstyle
t.me/addstyle/
▸ slug   (expandable blockquote)
```

Title, blank line, base link forms, blank line, parameters one per row in an expandable blockquote, blank line, ready-to-use links in a second expandable blockquote. Settings paths are split by section. `sample: true` in config sends only representative sections privately for verification. Every post ends with a blank line + `@TDeepLink` credit. Bot side: admin `/db` command (answered on the next watcher run) and a private notification after every run — posted, nothing new, sample, or failure.

## Behaviour

- `data/config.json` phase `private`: backlog posts to the bot's private chat
  (`TELEGRAM_CHAT_ID` workflow variable) for verification.
- Phase `channel`: the full backlog drops once to `config.channel`, then the
  watcher posts only newly documented links, directly to the channel.
- Backlog posts are silent; genuinely new links notify.
- State (`data/state.json`) is per destination and committed back, so an
  interrupted drop resumes without duplicates.

## Workflow

GitHub Actions checks every 15 minutes and on push. Secret:
`TELEGRAM_BOT_TOKEN`. Local preview: `npm run preview`.
