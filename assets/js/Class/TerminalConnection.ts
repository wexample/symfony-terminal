import AbstractTerminalServerConnection, { type TerminalServerConnectionOptions } from './AbstractTerminalServerConnection';

export type TerminalSize = {
  cols: number;
  rows: number;
};

// A terminal still running that no page shows.
export type ForgottenTerminal = {
  id: string;
  // The command in front there, the shell itself when nothing is.
  running: string | null;
  // A timestamp, in seconds.
  started_at: number;
};

export type TerminalConnectionOptions = TerminalServerConnectionOptions & {
  // The app to start the shell in, by its name; the server's own without it.
  appName?: string | null;
  // A terminal opened before, to come back to.
  id?: string | null;
  // Whether a new shell takes the place of the one asked for when it is gone;
  // it does unless said.
  renewable?: boolean;
  // The screen's size, asked every time a terminal is opened.
  size: () => TerminalSize;
  // The shell is there, new or found again. What it wrote is told again from
  // the start: the screen has to be cleared. With a new one come those of the
  // same app nobody shows any more.
  onOpened: (id: string, forgotten: ForgottenTerminal[]) => void;
  // What the shell writes, raw: a character may be cut between two calls.
  // `replayed` is what it wrote before this connection.
  onOutput: (output: Uint8Array, replayed: boolean) => void;
  // All of what it wrote before was told.
  onReplayed: () => void;
  // The size of the window, told between two outputs wherever it changes: the
  // screen takes it there, what follows being drawn for it. Never told by an
  // older server, whose screen takes the room it has.
  onResized: (size: TerminalSize) => void;
  // The shell is over, on that code.
  onExit: (code: number | null) => void;
  // Nobody answers, for now: it is tried again until someone does.
  onLost: () => void;
  // The server opens nothing, and says why.
  onRefused: (message: string) => void;
};

/**
 * One terminal of a terminal server, over a WebSocket of its own.
 *
 * The shell belongs to the server: a connection lost — the network, a page
 * reloaded — leaves it running, and it is found again by its id. One the
 * server no longer has, restarted since, is replaced by a new one.
 */
export default class TerminalConnection extends AbstractTerminalServerConnection<TerminalConnectionOptions> {
  private id: string | null;
  // Whether what is told was written before.
  private replaying: boolean = false;
  // Whether the server tells the sizes, and so the end of what was before.
  private tellsSizes: boolean = false;

  constructor(options: TerminalConnectionOptions) {
    super(options);
    this.id = options.id ?? null;
  }

  protected getOpening(): Record<string, unknown> {
    this.replaying = this.id !== null;
    this.tellsSizes = false;

    return {
      type: 'open',
      ...this.options.size(),
      ...(this.id !== null ? { id: this.id } : { app: this.options.appName ?? undefined }),
    };
  }

  protected onOutput(output: Uint8Array): void {
    this.options.onOutput(output, this.replaying);

    // An older server tells what was written before at once, and says no end.
    if (!this.tellsSizes) {
      this.replayed();
    }
  }

  private replayed(): void {
    if (this.replaying) {
      this.replaying = false;
      this.options.onReplayed();
    }
  }

  protected onMessage(message: Record<string, any>): void {
    switch (message.type) {
      case 'opened':
        this.id = message.id;
        this.answered();
        this.options.onOpened(message.id, message.forgotten ?? []);
        break;

      case 'resized':
        this.tellsSizes = true;
        this.options.onResized({ cols: message.cols, rows: message.rows });
        break;

      case 'replayed':
        this.replayed();
        break;

      case 'exit':
        this.close();
        this.options.onExit(message.code ?? null);
        break;

      case 'error':
        this.close();

        // The one asked for is gone: a new one takes its place, and only
        // what refuses that one is worth telling.
        if (this.id !== null && this.options.renewable !== false) {
          this.id = null;
          this.open();
        } else {
          this.options.onRefused(message.message);
        }
        break;
    }
  }

  protected onLost(): void {
    this.options.onLost();
  }

  input(data: string): void {
    this.send({ type: 'input', data });
  }

  resize(size: TerminalSize): void {
    this.send({ type: 'resize', ...size });
  }

  /** Ends the shell, and whatever runs in it. */
  end(): void {
    this.send({ type: 'close' });
    this.close();
  }
}
