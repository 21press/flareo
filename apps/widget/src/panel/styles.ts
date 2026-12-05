// Panel CSS, from the design spec v1. Tokens live in ../bubble-css.ts.
// 0.1.2 spacing (owner feedback): chat turns 24px apart, label→body 8px, Markdown blocks 12px,
// list items 6px, line-height 1.55, chips and notice 16px below the answer, body padding 20px from 640px.
// Changed on purpose: px instead of rem (theme root font-size must not reach the widget); explicit resets on
// buttons/inputs (`all: unset` is not used on form controls so focus rings and a11y stay native); a few states the
// reference CSS didn't cover (loading, link-style buttons, left side, forced colours).
export const panelCss = `
.flareo-sr{position:absolute!important;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
button,input,textarea{font:inherit;color:inherit;margin:0;letter-spacing:inherit}
p,h2{margin:0}
.flareo-panel{position:fixed;z-index:var(--flareo-z);bottom:calc(var(--flareo-launcher-offset-y) + env(safe-area-inset-bottom) + 72px);right:var(--flareo-launcher-offset-x);width:380px;max-width:calc(100vw - 32px);height:min(640px,calc(100vh - 120px - var(--flareo-panel-reserve,0px)));height:min(640px,calc(100dvh - 120px - var(--flareo-panel-reserve,0px)));display:flex;flex-direction:column;overflow:hidden;background:var(--flareo-surface);color:var(--flareo-ink);border:var(--flareo-bw) solid var(--flareo-border);border-radius:var(--flareo-radius-lg);box-shadow:var(--flareo-shadow);font:400 var(--flareo-text-md)/var(--flareo-leading) var(--flareo-font);letter-spacing:normal;text-align:left;text-transform:none;-webkit-font-smoothing:antialiased;transform-origin:bottom right;animation:flareo-in var(--flareo-base) var(--flareo-curve-in)}
:host([data-side=left]) .flareo-panel{right:auto;left:var(--flareo-launcher-offset-x);transform-origin:bottom left}
.flareo-panel[hidden]{display:none}
@keyframes flareo-in{from{opacity:0;transform:translateY(8px) scale(.98)}}
@media (prefers-reduced-motion:reduce){.flareo-panel{animation:none}}
@media (max-width:639.98px){.flareo-panel,:host([data-side=left]) .flareo-panel{inset:0;width:100%;max-width:none;height:100%;height:100dvh;border:0;border-radius:0;box-shadow:none;padding-bottom:env(safe-area-inset-bottom)}}
/* A2 modes. Inline: in the page's flow at the block's height (never taller than the screen). Fullscreen: over the
   viewport, below the admin bar (WordPress sets --wp-admin--admin-bar--height on <html>; it reaches the shadow root). */
:host([data-mode=inline]) .flareo-panel{position:relative;inset:auto;z-index:auto;width:100%;max-width:none;height:min(var(--flareo-embed-h,600px),calc(100vh - 32px));height:min(var(--flareo-embed-h,600px),calc(100dvh - 32px));border:var(--flareo-bw) solid var(--flareo-border);border-radius:var(--flareo-radius-lg);box-shadow:none;padding-bottom:0;animation:none}
:host([data-mode=fullscreen]) .flareo-panel{inset:var(--wp-admin--admin-bar--height,0px) 0 0;width:auto;max-width:none;height:auto;border:0;border-radius:0;box-shadow:none;animation:none;padding-bottom:env(safe-area-inset-bottom)}
:host([data-mode=fullscreen]) .flareo-body,:host([data-mode=fullscreen]) .flareo-footer{padding-inline:max(16px,calc((100% - 760px)/2))}

.flareo-header{flex:none;display:flex;align-items:center;gap:4px;min-height:56px;padding:0 4px;border-bottom:var(--flareo-bw) solid var(--flareo-border);background:var(--flareo-header-bg,var(--flareo-surface));color:var(--flareo-header-ink,var(--flareo-ink))}
.flareo-header__id{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:12px;padding-left:12px}
.flareo-header__btn+.flareo-header__id{padding-left:0}
.flareo-header__logo{flex:none;width:24px;height:24px;border-radius:var(--flareo-radius-sm);object-fit:contain}
.flareo-header__id .flareo-bot-av{border-radius:50%;box-shadow:var(--flareo-avatar-ring)}
.flareo-header__text{min-width:0;display:flex;flex-direction:column}
.flareo-header__name{font:var(--flareo-weight-strong) var(--flareo-text-lg)/1.3 var(--flareo-font);letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--flareo-header-ink,var(--flareo-ink))}
.flareo-header__status{font-size:var(--flareo-text-xs);line-height:1.4;color:var(--flareo-header-muted,var(--flareo-ink-muted))}
.flareo-header__btn{flex:none;width:44px;height:44px;display:grid;place-items:center;padding:0;border:0;border-radius:var(--flareo-radius-full);background:transparent;color:var(--flareo-header-ink,var(--flareo-ink));cursor:pointer;transition:background-color var(--flareo-fast) var(--flareo-curve)}
.flareo-header__btn:hover{background:var(--flareo-header-hover,var(--flareo-surface-hover))}
.flareo-header__btn:disabled{color:var(--flareo-header-muted,var(--flareo-ink-muted));opacity:.6;cursor:default;background:transparent}
.flareo-header__new{margin-right:-4px}
.flareo-header__btn svg{width:20px;height:20px}

.flareo-body{position:relative;flex:1 1 auto;overflow-y:auto;overscroll-behavior:contain;padding:16px;display:flex;flex-direction:column;gap:16px;background:var(--flareo-surface-body)}
/* Home on the body tint like the chat, so the two option cards (on the panel colour) stand out. */
.flareo-body--home{background:var(--flareo-surface-body)}
@media (min-width:640px){.flareo-body{padding:20px}}
.flareo-center{align-items:center;justify-content:center;text-align:center;gap:12px}
.flareo-log{display:flex;flex-direction:column;gap:24px}
.flareo-log:empty{display:none}

.flareo-greeting{display:flex;flex-direction:column;gap:8px;padding-bottom:12px}
.flareo-ai{display:inline-block;margin-left:6px;padding:1px 5px;border:1px solid var(--flareo-border-control);border-radius:4px;font:600 10px/1.3 var(--flareo-font-mono);letter-spacing:.04em;color:var(--flareo-ink-muted);vertical-align:1px}
.flareo-eyebrow,.flareo-msg__label{font:400 12px/1.3 var(--flareo-font-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--flareo-ink-muted)}
.flareo-greeting__title{font:var(--flareo-weight-strong) var(--flareo-text-xl)/1.25 var(--flareo-font);letter-spacing:-.015em;text-wrap:balance;color:var(--flareo-ink)}
.flareo-greeting__intro{color:var(--flareo-ink-muted);text-wrap:pretty}
.flareo-option{display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:12px;border:var(--flareo-bw) solid var(--flareo-border);border-radius:var(--flareo-radius-inner);background:var(--flareo-surface);color:var(--flareo-ink);cursor:pointer;transition:background-color var(--flareo-fast) var(--flareo-curve),border-color var(--flareo-fast) var(--flareo-curve)}
.flareo-option:hover{background:var(--flareo-surface-hover);border-color:var(--flareo-border-control)}
.flareo-option__icon{flex:none;width:40px;height:40px;display:grid;place-items:center;border-radius:var(--flareo-radius-md);background:var(--flareo-surface-body)}
.flareo-option__icon svg{width:20px;height:20px}
.flareo-option__text{flex:1 1 auto;display:flex;flex-direction:column}
.flareo-option__title{font-size:16px;font-weight:500;line-height:1.35}
.flareo-option__desc{font-size:14px;color:var(--flareo-ink-muted);display:flex;align-items:center;gap:6px}
.flareo-option__desc--clip{display:block;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.flareo-option__text{min-width:0}
.flareo-option{--flareo-row:var(--flareo-surface)}
.flareo-option:hover{--flareo-row:var(--flareo-surface-hover)}
.flareo-option--human{padding-left:16px}
.flareo-team{display:flex;align-items:center;flex:none;padding-left:8px}
.flareo-team__a{position:relative;display:grid;place-items:center;width:28px;height:28px;flex:none;border-radius:50%;object-fit:cover;box-shadow:0 0 0 2px var(--flareo-row);background:var(--flareo-surface-hover);font:600 12px/1 var(--flareo-font);color:var(--flareo-ink)}
.flareo-team__a+.flareo-team__a{margin-left:-8px}
.flareo-team__i{background:color-mix(in srgb,var(--flareo-brand) 22%,var(--flareo-surface))}
.flareo-team__more{z-index:0;font-size:11px;letter-spacing:-.02em;padding-left:8px} /* centre the count in the part not covered by the previous avatar */
.flareo-msg__head{display:flex;align-items:center;gap:8px}
.flareo-bot-av{flex:none}
.flareo-bot{display:grid;place-items:center;border-radius:50%;overflow:hidden;background:var(--flareo-brand);color:var(--flareo-on-brand)}
.flareo-bot svg{display:block;width:62%;height:62%}
.flareo-bot--assistant svg,.flareo-bot--face svg{width:100%;height:100%}
.flareo-bot--face svg{--flareo-face-fill:var(--flareo-brand);color:var(--flareo-on-brand)}
.flareo-bot img{display:block;width:100%;height:100%;object-fit:cover}
.flareo-header__id .flareo-bot-av{margin-right:0}
.flareo-option--bot,.flareo-option--continue{padding-left:16px}
.flareo-option .flareo-bot-av{box-shadow:0 0 0 2px var(--flareo-row)}
.flareo-option>svg:last-child{width:18px;height:18px;color:var(--flareo-ink-muted)}

.flareo-msg{display:flex;flex-direction:column;gap:8px;max-width:100%}
.flareo-msg__body{overflow-wrap:anywhere}
.flareo-msg--visitor{align-self:flex-end;max-width:85%}
.flareo-msg--visitor .flareo-msg__body{padding:8px 12px;border-radius:var(--flareo-radius-bubble);border:var(--flareo-bw) solid var(--flareo-fill-border);background:var(--flareo-brand);color:var(--flareo-on-brand);white-space:pre-wrap}
.flareo-msg--ai{align-self:stretch}
.flareo-msg--agent{align-self:flex-start;max-width:85%}
.flareo-msg--agent .flareo-msg__body{padding:8px 12px;border-radius:12px 12px 12px 4px;background:var(--flareo-surface-hover)}
.md{line-height:var(--flareo-leading)}
.md p,.md ul,.md ol,.md pre{margin:0 0 12px}
.md>:last-child{margin-bottom:0}
.md ul,.md ol{padding-left:1.25em}
.md li+li{margin-top:6px}
.md code{font-family:var(--flareo-font-mono);font-size:13px;padding:1px 5px;border-radius:var(--flareo-radius-sm);background:var(--flareo-surface-hover)}
.md pre{padding:8px 12px;border-radius:var(--flareo-radius-md);background:var(--flareo-surface-hover);overflow-x:auto;white-space:pre}
.md pre code{padding:0;background:none}
.md a,.flareo-privacy a{color:var(--flareo-link);text-decoration:underline;text-decoration-thickness:var(--flareo-link-thickness);text-underline-offset:3px;text-decoration-color:var(--flareo-link-underline,currentColor);text-decoration-skip-ink:var(--flareo-link-skip-ink,auto)}
.md a:hover{text-decoration-color:currentColor}
.flareo-msg__meta{font-size:var(--flareo-text-xs);color:var(--flareo-ink-muted)}
.flareo-msg__meta--error{color:var(--flareo-danger);display:flex;align-items:center;gap:4px;align-self:flex-end}
.flareo-msg__meta--error svg{width:14px;height:14px}
.flareo-link-btn{padding:0;border:0;background:none;color:inherit;font:inherit;text-decoration:underline;text-underline-offset:2px;cursor:pointer;min-height:24px}
.flareo-link-btn[disabled]{opacity:.5;cursor:not-allowed}

.flareo-sources{display:flex;flex-direction:column;gap:8px;margin-top:16px}
.flareo-sources__list{display:flex;flex-wrap:wrap;gap:8px;margin:0;padding:0;list-style:none}
.flareo-chip{position:relative;display:inline-flex;align-items:center;gap:6px;max-width:100%;min-height:36px;padding:0 12px 0 10px;border:var(--flareo-bw) solid var(--flareo-border-control);border-radius:var(--flareo-radius-full);color:var(--flareo-ink);background:var(--flareo-surface);box-shadow:var(--flareo-chip-shadow);text-decoration:none;font-size:var(--flareo-text-sm);line-height:1.2;transition:background-color var(--flareo-fast) var(--flareo-curve),border-color var(--flareo-fast) var(--flareo-curve)}
.flareo-chip::after{content:"";position:absolute;inset:-4px 0}
.flareo-chip:hover{background:var(--flareo-surface-hover);border-color:var(--flareo-ink)}
.flareo-chip svg{width:16px;height:16px;color:var(--flareo-ink-muted)}
.flareo-chip__title{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:240px}
.flareo-cite{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 4px;margin:0 2px;border-radius:5px;vertical-align:1px;background:var(--flareo-surface-hover);color:var(--flareo-ink);border:1px solid var(--flareo-border-control);font:600 11px/1 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;text-decoration:none;white-space:nowrap}
.md a.flareo-cite{color:var(--flareo-ink);text-decoration:none}
a.flareo-cite:hover{border-color:var(--flareo-ink);background:var(--flareo-surface)}
.flareo-sources__cards{display:flex;flex-direction:column;gap:8px;margin:0;padding:0;list-style:none}
.flareo-src{display:flex;align-items:center;gap:10px;min-height:44px;padding:8px 12px;box-sizing:border-box;background:var(--flareo-surface);color:var(--flareo-ink);text-decoration:none;border:var(--flareo-bw) solid var(--flareo-border);border-radius:var(--flareo-radius-md);box-shadow:var(--flareo-chip-shadow);transition:background-color var(--flareo-fast) var(--flareo-curve),border-color var(--flareo-fast) var(--flareo-curve)}
a.flareo-src:hover{background:var(--flareo-surface-hover);border-color:var(--flareo-border-control)}
.flareo-src__n{flex:none;width:20px;height:20px;display:grid;place-items:center;border-radius:5px;background:var(--flareo-surface-hover);font:600 11px/1 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
.flareo-src__tx{flex:1;min-width:0;display:flex;flex-direction:column}
.flareo-src__t{font-size:var(--flareo-text-sm);font-weight:600;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.flareo-src__u{font-size:var(--flareo-text-xs);color:var(--flareo-ink-muted);line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.flareo-src svg{flex:none;width:16px;height:16px;color:var(--flareo-ink-muted)}
.flareo-src--pending{border-style:dashed;box-shadow:none;background:transparent;color:var(--flareo-ink-muted)}
.flareo-src--pending .flareo-src__n{background:transparent;border:1px dashed var(--flareo-border-control);box-sizing:border-box}
.flareo-src--pending .flareo-src__t{font-weight:400}

.flareo-stream{margin-top:8px}
.flareo-stream__text{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.55}
.flareo-msg--partial .flareo-msg__body{color:var(--flareo-ink-muted)}
.flareo-msg--partial .flareo-msg__meta--error{align-self:flex-start}
.flareo-typing-row{display:flex;align-items:center;gap:8px}
.flareo-typing{display:inline-flex;gap:5px;align-items:center;height:21px}
.flareo-typing i{width:6px;height:6px;border-radius:50%;background:var(--flareo-ink-muted);animation:flareo-dot 1.2s infinite ease-in-out}
.flareo-typing i:nth-child(2){animation-delay:.15s}
.flareo-typing i:nth-child(3){animation-delay:.3s}
@keyframes flareo-dot{0%,60%,100%{opacity:.3}30%{opacity:1}}
.flareo-typing__slow{font-size:12px;color:var(--flareo-ink-muted)}
@media (prefers-reduced-motion:reduce){.flareo-typing i{animation:none;opacity:.7}}
.flareo-system{align-self:center;font-size:12px;color:var(--flareo-ink-muted);text-align:center}

.flareo-notice{display:grid;grid-template-columns:20px 1fr;column-gap:12px;row-gap:4px;padding:12px 16px 16px 12px;border-radius:var(--flareo-radius-inner);background:var(--flareo-surface);border:var(--flareo-bw) solid var(--flareo-border)}
.flareo-notice>svg{width:20px;height:20px;margin-top:1px;color:var(--flareo-ink-muted)}
.flareo-notice__title{font-weight:600}
.flareo-notice__text{color:var(--flareo-ink-muted);grid-column:2}
.flareo-notice__actions{grid-column:2;display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
.flareo-notice--warning{background:var(--flareo-warning-bg);border-color:var(--flareo-notice-border)}
.flareo-notice--warning>svg{color:var(--flareo-warning)}
.flareo-notice--danger{background:var(--flareo-danger-bg);border-color:var(--flareo-notice-border)}
.flareo-notice--danger>svg{color:var(--flareo-danger)}
.flareo-notice--warning .flareo-notice__text,.flareo-notice--danger .flareo-notice__text{color:var(--flareo-ink)}
.flareo-msg .flareo-notice{margin-top:16px}

.flareo-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 24px;border:var(--flareo-bw) solid transparent;border-radius:var(--flareo-radius-full);font:500 16px/1 var(--flareo-font);cursor:pointer;text-decoration:none;transition:background-color var(--flareo-fast) var(--flareo-curve),color var(--flareo-fast) var(--flareo-curve),border-color var(--flareo-fast) var(--flareo-curve)}
.flareo-btn svg{width:18px;height:18px}
.flareo-btn--primary{background:var(--flareo-brand);color:var(--flareo-on-brand);border-color:var(--flareo-fill-border);box-shadow:var(--flareo-chip-shadow)}
.flareo-btn--primary:hover{background:var(--flareo-brand-hover)}
.flareo-btn--primary:active{box-shadow:var(--flareo-shadow-press)}
.flareo-btn--secondary{background:transparent;color:var(--flareo-ink);border-color:var(--flareo-ink)}
.flareo-btn--secondary:hover{background:var(--flareo-brand);border-color:var(--flareo-brand);color:var(--flareo-on-brand)}
.flareo-btn--ghost{background:transparent;color:var(--flareo-ink);padding:0 12px}
.flareo-btn--ghost:hover{background:var(--flareo-surface-hover)}
.flareo-btn--sm{min-height:36px;padding:0 16px;font-size:14px}
.flareo-btn--ghost.flareo-btn--sm{padding:0 12px}
.flareo-btn--block{width:100%}
.flareo-btn[disabled],.flareo-btn[aria-disabled=true]{opacity:.45;cursor:not-allowed}

:is(.flareo-btn,.flareo-header__btn,.flareo-option,.flareo-chip,.flareo-cite,.flareo-src,.flareo-link-btn,.md a,.flareo-privacy a,.flareo-composer__send):focus-visible{outline:2px solid var(--flareo-focus);outline-offset:2px}
:focus{outline:none}
[tabindex="-1"]:focus-visible{outline:none}

.flareo-form{display:flex;flex-direction:column;gap:16px}
.flareo-field{display:flex;flex-direction:column;gap:6px}
.flareo-label{font-size:14px;font-weight:500}
.flareo-input{display:block;width:100%;min-height:44px;padding:10px 12px;font:400 16px/1.4 var(--flareo-font);color:var(--flareo-ink);background:var(--flareo-surface-sunken);border:var(--flareo-bw) solid var(--flareo-border-control);border-radius:var(--flareo-radius-md)}
textarea.flareo-input{min-height:112px;resize:vertical;max-height:280px}
.flareo-input::placeholder,.flareo-composer__input::placeholder{color:var(--flareo-ink-muted);opacity:1}
.flareo-input:hover{border-color:var(--flareo-ink-muted)}
.flareo-input:focus-visible{outline:2px solid var(--flareo-focus);outline-offset:1px;border-color:var(--flareo-ink)}
.flareo-input[aria-invalid=true]{border-color:var(--flareo-danger)}
.flareo-input[readonly]{opacity:.7}
.flareo-hint{font-size:12px;color:var(--flareo-ink-muted)}
.flareo-error{font-size:12px;color:var(--flareo-danger);display:flex;align-items:center;gap:4px}
.flareo-error svg{width:14px;height:14px}
.flareo-hp{position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden}
.flareo-challenge{min-height:65px}
.flareo-challenge__box{width:100%}
.flareo-gate{position:absolute;left:16px;right:16px;bottom:96px;z-index:2;display:flex;flex-direction:column;gap:8px;padding:16px;background:var(--flareo-surface);color:var(--flareo-ink);border:var(--flareo-bw) solid var(--flareo-border-control);border-radius:var(--flareo-radius-inner);box-shadow:var(--flareo-shadow)}

.flareo-footer{flex:none;padding:12px 16px;border-top:1px solid var(--flareo-border);background:var(--flareo-surface);display:flex;flex-direction:column;gap:8px}
.flareo-composer{display:flex;align-items:flex-end;gap:8px;padding:4px 4px 4px 12px;border:var(--flareo-bw) solid var(--flareo-border-control);border-radius:22px;background:var(--flareo-surface-sunken);transition:border-color var(--flareo-fast) var(--flareo-curve)}
.flareo-composer:hover{border-color:var(--flareo-ink-muted)}
.flareo-composer:focus-within{outline:2px solid var(--flareo-focus);outline-offset:1px;border-color:var(--flareo-ink)}
.flareo-composer__input{flex:1 1 auto;display:block;min-height:34px;max-height:120px;padding:7px 0;resize:none;border:0;outline:0;background:transparent;font:400 16px/1.3 var(--flareo-font);color:var(--flareo-ink)}
.flareo-composer__send{flex:none;width:36px;height:36px;display:grid;place-items:center;padding:0;border:var(--flareo-bw) solid var(--flareo-fill-border);border-radius:var(--flareo-radius-full);background:var(--flareo-brand);color:var(--flareo-on-brand);cursor:pointer;transition:background-color var(--flareo-fast) var(--flareo-curve)}
.flareo-composer__send:hover{background:var(--flareo-brand-hover)}
.flareo-composer__mic{flex:none;width:36px;height:36px;display:grid;place-items:center;padding:0;border:0;border-radius:var(--flareo-radius-full);background:transparent;color:var(--flareo-ink-muted);cursor:pointer;transition:background-color var(--flareo-fast) var(--flareo-curve),color var(--flareo-fast) var(--flareo-curve)}
.flareo-composer__mic svg{width:20px;height:20px}
.flareo-composer__mic:hover{background:var(--flareo-surface-hover);color:var(--flareo-ink)}
.flareo-composer__mic:focus-visible{outline:2px solid var(--flareo-focus);outline-offset:2px}
.flareo-composer__mic[aria-pressed=true]{background:var(--flareo-brand);color:var(--flareo-on-brand);animation:flareo-mic 1.4s ease-in-out infinite}
.flareo-composer__mic:disabled{color:var(--flareo-ink-muted);cursor:not-allowed;opacity:.6}
@keyframes flareo-mic{0%,100%{box-shadow:0 0 0 0 color-mix(in srgb,var(--flareo-brand) 45%,transparent)}50%{box-shadow:0 0 0 6px color-mix(in srgb,var(--flareo-brand) 0%,transparent)}}
@media (prefers-reduced-motion:reduce){.flareo-composer__mic[aria-pressed=true]{animation:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--flareo-brand) 35%,transparent)}}
.flareo-voice-msg{margin:6px 4px 0;font-size:13px;line-height:1.4;color:var(--flareo-ink-muted)}
.flareo-composer__send svg{width:18px;height:18px}
.flareo-composer__send:disabled{background:var(--flareo-surface-hover);color:var(--flareo-ink-muted);border-color:transparent;cursor:not-allowed}
.flareo-composer--disabled{background:var(--flareo-surface);border-style:dashed}
.flareo-composer--disabled .flareo-composer__input{cursor:not-allowed}
.flareo-privacy{font-size:12px;line-height:1.5;color:var(--flareo-ink-muted);text-wrap:pretty}
.flareo-privacy a{color:inherit;text-underline-offset:2px;text-decoration-color:currentColor}
.flareo-count{text-align:right;font-variant-numeric:tabular-nums}

.flareo-end{margin:auto 0;display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px;padding:24px 16px}
.flareo-end__icon{width:56px;height:56px;display:grid;place-items:center;border-radius:var(--flareo-radius-full);background:var(--flareo-surface);border:var(--flareo-bw) solid var(--flareo-border);color:var(--flareo-success);margin-bottom:8px}
.flareo-end__icon svg{width:26px;height:26px}
.flareo-end__title{font:600 18px/1.4 var(--flareo-font);letter-spacing:-.01em}
.flareo-end__text{color:var(--flareo-ink-muted);max-width:30ch;text-wrap:pretty}
.flareo-end__text strong{color:var(--flareo-ink);font-weight:500;overflow-wrap:anywhere}
.flareo-end .flareo-btn{margin-top:16px}
.flareo-spinner{width:24px;height:24px;border-radius:50%;border:2px solid var(--flareo-border);border-top-color:var(--flareo-ink);animation:flareo-spin .8s linear infinite}
@media (prefers-reduced-motion:reduce){.flareo-spinner{animation-duration:2.4s}}
@media (forced-colors:active){.flareo-panel,.flareo-chip,.flareo-cite,.flareo-src,.flareo-btn,.flareo-composer,.flareo-input,.flareo-option,.flareo-notice{border:1px solid CanvasText}}
`;
