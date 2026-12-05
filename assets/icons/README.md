# The bot's icons

The Flareo AI 1.0 marks (design/v2/final). One source for every place the bot's icon shows: the widget (launcher, teaser, cards, chat header, "{name} · AI" labels), the wp-admin menu and the Settings header.

- `assistant.svg`: the plugin mark (default), the "Solar flare" (`logo/mark-mono.svg`): a disc and a flare arc. `viewBox` 0 0 128 128, two `currentColor` fills. The widget draws it in the brand colour on the deep tile (avatars) and in the on-brand colour on the launcher tab.
- `chat.svg`, `sparkles.svg`, `help.svg`: 1.5 px line icons, `viewBox` 0 0 24 24.
- `face`: `../bot-face.svg`, a speech bubble with three dots, with its own disc (`--flareo-face-fill`) and mark (`currentColor`).

Every mark uses `currentColor`, so the widget colours it with CSS. The wp-admin menu swaps it for black before base64, so wp-admin tints it like core icons. Change a path here and every place follows.
