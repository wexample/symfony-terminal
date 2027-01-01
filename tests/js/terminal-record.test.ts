// What is read of what a command wrote, on a fake server and a fake clock.
import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import TerminalRecordReader from '../../assets/js/Class/TerminalRecordReader.ts';

const part = (output: string, offset: number, values: object = {}) => ({
  cols: 120, rows: 40, output: btoa(output), offset, more: false, over: false, ...values,
});

const answers: (object | number | null)[] = [];
const asked: string[] = [];
let told: string[] = [];

const read = () => {
  const reader = new TerminalRecordReader({
    url: '/output',
    onSize: ({ cols, rows }) => told.push(`${cols}x${rows}`),
    onOutput: (output) => told.push(new TextDecoder().decode(output)),
    onOver: () => told.push('over'),
    onMissing: () => told.push('missing'),
  });

  void reader.read();

  return reader;
};

const settle = async (time = 0) => {
  await new Promise((resolve) => setImmediate(resolve));
  mock.timers.tick(time);
  await new Promise((resolve) => setImmediate(resolve));
};

beforeEach(() => {
  answers.length = asked.length = 0;
  told = [];
  mock.timers.enable({ apis: ['setTimeout'] });
  mock.method(globalThis, 'fetch', async (url: string) => {
    asked.push(url);
    const answer = answers.shift() ?? null;

    if (null === answer) {
      throw new Error('Nobody');
    }

    return 'number' === typeof answer
      ? { status: answer, ok: false }
      : { status: 200, ok: true, json: async () => ({ data: answer }) };
  });
});

afterEach(() => {
  mock.timers.reset();
  mock.restoreAll();
});

test('what was written is read, then what comes, until it is over', async () => {
  answers.push(part('one', 3, { more: true }), part('two', 6), part('', 6, { over: true }));
  read();

  await settle();
  await settle();
  await settle(1000);
  await settle(60000);

  assert.deepEqual(asked, ['/output?from=0', '/output?from=3', '/output?from=6']);
  assert.deepEqual(told, ['120x40', 'one', 'two', 'over']);
});

test('a server that does not answer is asked again from where it was', async () => {
  answers.push(part('one', 3), 500, null, part('two', 6, { over: true }));
  read();

  await settle(1000);
  await settle(5000);
  await settle(5000);

  assert.deepEqual(asked.slice(1), ['/output?from=3', '/output?from=3', '/output?from=3']);
  assert.deepEqual(told, ['120x40', 'one', 'two', 'over']);
});

test('nothing kept is said, and not asked again', async () => {
  answers.push(404);
  read();

  await settle(60000);

  assert.deepEqual([asked.length, told], [1, ['missing']]);
});

test('closed, it asks and tells nothing more', async () => {
  answers.push(part('one', 3));
  read().close();

  await settle(60000);

  assert.deepEqual([asked.length, told], [1, []]);
});
