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

Title, base link forms, parameters in an expandable blockquote. Settings paths are split by section.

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
