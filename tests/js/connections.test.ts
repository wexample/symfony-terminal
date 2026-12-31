// What is said to a terminal server and what comes of its answers, on a fake
// socket and a fake clock: a terminal opened, found again or renewed, the
// watchers of an app followed, and a connection lost tried again.
import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register('./hooks.mjs', import.meta.url);

class FakeSocket {
  static OPEN = 1;
  static all: FakeSocket[] = [];
  readyState = 0;
  sent: any[] = [];
  onopen: any = null;
  onmessage: any = null;
  onclose: any = null;
  url: string;

  constructor(url: string) {
    this.url = url;
    FakeSocket.all.push(this);
  }

  accept() {
    this.readyState = FakeSocket.OPEN;
    this.onopen?.();
  }

  say(message: object) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }

  write(text: string) {
    this.onmessage?.({ data: new TextEncoder().encode(text).buffer });
  }

  lose() {
    this.readyState = 3;
    this.onclose?.();
  }

  send(data: string) {
    this.sent.push(JSON.parse(data));
  }

  close() {
    this.readyState = 3;
  }
}

(globalThis as any).window = globalThis;
(globalThis as any).WebSocket = FakeSocket;

const { default: TerminalConnection } = await import('../../assets/js/Class/TerminalConnection.ts');
const { default: WatchersConnection } = await import('../../assets/js/Class/WatchersConnection.ts');

const last = () => FakeSocket.all[FakeSocket.all.length - 1];

function terminal(options: object = {}) {
  const heard: any[] = [];
  const connection = new TerminalConnection({
    url: 'ws://here',
    token: 'the-token',
    appName: 'shop',
    size: () => ({ cols: 80, rows: 24 }),
    onOpened: (id: string, forgotten: any[]) => heard.push(['opened', id, ...forgotten.map((item) => item.id)]),
    onOutput: (output: Uint8Array, replayed: boolean) => heard.push([new TextDecoder().decode(output), replayed]),
    onReplayed: () => heard.push(['replayed']),
    onResized: ({ cols, rows }: { cols: number; rows: number }) => heard.push([cols, rows]),
    onExit: (code: number | null) => heard.push(['exit', code]),
    onLost: () => heard.push(['lost']),
    onRefused: (message: string) => heard.push(['refused', message]),
    ...options,
  });
  connection.open();
  last().accept();

  return { connection, heard };
}

beforeEach(() => {
  FakeSocket.all = [];
  mock.timers.enable({ apis: ['setTimeout'] });
});

afterEach(() => mock.timers.reset());

test('a new terminal is asked for in its app, and found again once lost', () => {
  const { heard } = terminal();
  assert.deepEqual(last().sent, [{ type: 'open', token: 'the-token', cols: 80, rows: 24, app: 'shop' }]);

  last().say({ type: 'opened', id: 'a1' });
  last().write('$ ');
  last().lose();
  mock.timers.tick(1000);
  last().accept();
  assert.equal(FakeSocket.all.length, 2);
  assert.deepEqual(last().sent, [{ type: 'open', token: 'the-token', cols: 80, rows: 24, id: 'a1' }]);

  last().say({ type: 'opened', id: 'a1' });
  last().write('before');
  last().write('after');
  assert.deepEqual(heard, [
    ['opened', 'a1'],
    ['$ ', false],
    ['lost'],
    ['opened', 'a1'],
    ['before', true],
    ['replayed'],
    ['after', false],
  ]);
});

test('what was written before comes at the sizes it was written for, then at the one of the page', () => {
  const { heard } = terminal({ id: 'a1' });
  last().say({ type: 'opened', id: 'a1' });
  last().say({ type: 'resized', cols: 167, rows: 40 });
  last().write('wide');
  last().say({ type: 'resized', cols: 111, rows: 40 });
  last().write('narrow');
  last().say({ type: 'replayed' });
  last().say({ type: 'resized', cols: 80, rows: 24 });
  last().write('after');
  assert.deepEqual(heard, [
    ['opened', 'a1'],
    [167, 40],
    ['wide', true],
    [111, 40],
    ['narrow', true],
    ['replayed'],
    [80, 24],
    ['after', false],
  ]);
});

test('a new terminal comes with those nobody shows, from a server that tells them', () => {
  const { heard } = terminal();
  last().say({ type: 'opened', id: 'a1', forgotten: [{ id: 'b2', running: 'vim', started_at: 1 }] });
  assert.deepEqual(heard, [['opened', 'a1', 'b2']]);
});

test('one that is gone is renewed, unless it is not to be', () => {
  terminal({ id: 'gone' });
  last().say({ type: 'error', message: 'No such terminal' });
  last().accept();
  assert.equal(last().sent[0].app, 'shop');

  const { heard } = terminal({ id: 'gone', renewable: false });
  const count = FakeSocket.all.length;
  last().say({ type: 'error', message: 'No such terminal' });
  mock.timers.tick(20000);
  assert.equal(FakeSocket.all.length, count);
  assert.deepEqual(heard, [['refused', 'No such terminal']]);
});

test('the end of the shell is the end of it', () => {
  const { heard } = terminal();
  last().say({ type: 'exit', code: 3 });
  mock.timers.tick(20000);
  assert.deepEqual(heard, [['exit', 3]]);
  assert.equal(FakeSocket.all.length, 1);
});

test('the watchers are followed, driven, and asked for again when refused', () => {
  const heard: any[] = [];
  const connection = new WatchersConnection({
    url: 'ws://here',
    token: 'the-token',
    appName: 'shop',
    onWatchers: (watchers: any[]) => heard.push(watchers.length),
    onLost: (reason: string | null) => heard.push(reason),
  });
  connection.open();
  last().accept();
  last().say({ type: 'watchers', watchers: [{ id: 'symfony/front' }] });
  connection.start('symfony/front');
  connection.stop('symfony/front');
  assert.deepEqual(last().sent, [
    { type: 'watchers', token: 'the-token', app: 'shop' },
    { type: 'start', watcher: 'symfony/front' },
    { type: 'stop', watcher: 'symfony/front' },
  ]);

  last().lose();
  mock.timers.tick(1000);
  last().accept();
  last().say({ type: 'error', message: 'No such app here' });
  last().lose();
  // Less and less often: a second, then two.
  mock.timers.tick(1999);
  assert.equal(FakeSocket.all.length, 2);
  mock.timers.tick(1);
  assert.equal(FakeSocket.all.length, 3);
  assert.deepEqual(heard, [1, null, 'No such app here']);

  connection.close();
  mock.timers.tick(20000);
  assert.equal(FakeSocket.all.length, 3);
});
