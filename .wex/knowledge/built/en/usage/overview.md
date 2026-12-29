A terminal in a page. `terminal-view` is the screen — [xterm.js](https://xtermjs.org), in the
design system's colours and font —, and `TerminalConnection` what ties it to the shell, held
elsewhere: by a terminal server, which `wex app::terminal/serve` is. PHP has no part in it,
the browser connects by itself.

## Showing one

```twig
{{ vue(render_pass, '@WexampleSymfonyTerminalBundle/components/terminal-view', {
    url: 'ws://127.0.0.1:6545',
    token: token,
    appName: 'my-app',
}) }}
```

It fills the room it is given. `appName` is the app the shell starts in, the server's own
without it.

| | |
|---|---|
| `opened` (id) | the shell is there. The id handed back as `terminal-id`, the same shell is found again after a reload, with what it wrote last |
| `ended` (code) | it is over, or nothing could be opened (`null`): the id is worth nothing any more |

Leaving the page ends nothing: the shell does, with `exit`, or the page, with the `end()` of
the vue (`isOpen()` says whether there is one to end). When nobody answers, the line at the
foot says so and it is tried again until someone does; a server restarted since has lost its
shells, and a new one is opened.

Ctrl+C copies when something is selected and interrupts otherwise; Ctrl+V pastes.

**The token opens the operator's machine.** Hand it only to a page whose readers may have it.

## Installing

`@xterm/xterm` and `@xterm/addon-fit` go in the application's `package.json`;
`bin/console terminal:check-node-install` says whether they are there.

## Where things are

- `assets/js/Class/TerminalConnection.ts` — the connection: what is said, and
  finding a terminal again. Belongs to no framework.
- `assets/js/Helper/TerminalHelper.ts` — the page's colours as xterm takes them,
  and the keys left to the browser.
- `assets/components/terminal-view/terminal-view.vue` — the screen.

What is said on the connection is documented by the server, in `wex-addon-app`
(`usage/terminals`).
