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
shells, and a new one is opened — unless `renewable` is false: for a terminal someone else
starts.

A page that did not keep an id — closed too soon, its saving refused — has not lost the
shell: the next terminal opened in the same app says at its foot that others still run which
no page shows, and takes one back in its own place. The line goes once something is run in
the new one.

Ctrl+C copies when something is selected and interrupts otherwise; Ctrl+V pastes.

**The token opens the operator's machine.** Hand it only to a page whose readers may have it.

## Showing what a command wrote

`terminal-record` shows what was written on a terminal, from where it is kept, while the command
runs and after: read only, with no terminal server.

```twig
{{ vue(render_pass, '@WexampleSymfonyTerminalBundle/components/terminal-record', {
    url: path('my_command_output', { id: id }),
}) }}
```

The application answers it, `from` (bytes) being asked with it: `{ cols, rows, output, offset,
more, over }` as the `data` of an api response — the size it was drawn for, what was written from
there on (base64), where to go on from, whether some is there already, and whether that was all.
404 where nothing is kept. It is drawn at that size, and scrolled sideways where the room is
narrower.

## Watchers

`watchers-view` is what the services of an app leave running while it is worked on — webpack,
for a symfony app — on the same server: where each stands, what the one selected writes, and
what starts or stops it, which goes to the head of the zone holding it (`zone-head-actions`).

```twig
{{ vue(render_pass, '@WexampleSymfonyTerminalBundle/components/watchers-view', {
    url: 'ws://127.0.0.1:6545',
    token: token,
    appName: 'my-app',
}) }}
```

`failing` (count) tells how many are in failure, each time it changes, the view shown or
not: what a count on a tool's icon is made of (`toolDockCountApply`). Which there are is the
app's services' to declare; leaving the page stops none.

## Installing

`@xterm/xterm` and `@xterm/addon-fit` go in the application's `package.json`;
`bin/console terminal:check-node-install` says whether they are there.

## Where things are

- `assets/js/Class/TerminalConnection.ts` — the connection: what is said, and
  finding a terminal again. `assets/js/Class/WatchersConnection.ts` is the
  watchers', `assets/js/Class/AbstractTerminalServerConnection.ts` what they
  share: trying again until someone answers. They belong to no framework.
- `assets/js/Helper/TerminalHelper.ts` — the page's colours as xterm takes them,
  and the keys left to the browser.
- `assets/components/terminal-view/terminal-view.vue` — the screen,
  `assets/components/watchers-view/watchers-view.vue` the watchers.
- `assets/components/terminal-record/terminal-record.vue` — what a command wrote,
  `assets/js/Class/TerminalRecordReader.ts` what reads it.

The connections and the reader are tested on node alone, 22.18 and up: `node --test 'tests/js/*.test.ts'`.

What is said on the connection is documented by the server, in `wex-addon-app`
(`usage/terminals`).
