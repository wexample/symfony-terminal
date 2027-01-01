import type { TerminalSize } from './TerminalConnection';

export type TerminalRecordReaderOptions = {
  // Where what was written is read, `from` being asked with it.
  url: string;
  // The size it was drawn for, told before any of it.
  onSize: (size: TerminalSize) => void;
  // What was written since, raw: a character may be cut between two calls.
  onOutput: (output: Uint8Array) => void;
  // All of it was read, and nothing more will come.
  onOver: () => void;
  // Nothing is kept there, or not any more.
  onMissing: () => void;
};

// What it answers: `offset` is where to go on from, `more` whether some is there
// already.
type TerminalRecordPart = TerminalSize & {
  output: string;
  offset: number;
  more: boolean;
  over: boolean;
};

const READ_DELAY = 1000;
const RETRY_DELAY = 5000;

/**
 * What a command wrote on a terminal, read from where it is kept: all of it,
 * then what comes, until it is over. Reading it does nothing to the command.
 */
export default class TerminalRecordReader {
  private readonly options: TerminalRecordReaderOptions;
  private offset: number = 0;
  private sized: boolean = false;
  private closed: boolean = false;
  private timer?: ReturnType<typeof setTimeout>;

  constructor(options: TerminalRecordReaderOptions) {
    this.options = options;
  }

  async read(): Promise<void> {
    const url = `${this.options.url}${this.options.url.includes('?') ? '&' : '?'}from=${this.offset}`;
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      credentials: 'same-origin',
    }).catch(() => null);

    if (this.closed) {
      return;
    }

    if (404 === response?.status) {
      this.options.onMissing();

      return;
    }

    const part: TerminalRecordPart | null = response?.ok ? (await response.json()).data : null;

    if (this.closed) {
      return;
    }

    if (part) {
      this.take(part);
    }

    if (!part?.over) {
      this.timer = setTimeout(() => void this.read(), part ? (part.more ? 0 : READ_DELAY) : RETRY_DELAY);
    }
  }

  close(): void {
    this.closed = true;
    clearTimeout(this.timer);
  }

  private take({ cols, rows, output, offset, over }: TerminalRecordPart): void {
    if (!this.sized) {
      this.sized = true;
      this.options.onSize({ cols, rows });
    }

    if (output) {
      this.options.onOutput(Uint8Array.from(atob(output), (character) => character.charCodeAt(0)));
    }

    this.offset = offset;

    if (over) {
      this.options.onOver();
    }
  }
}
