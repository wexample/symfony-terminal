export type TerminalSize = {
  cols: number;
  rows: number;
};

export type TerminalConnectionOptions = {
  // Where the terminals are served: `ws://127.0.0.1:6545`.
  url: string;
  token: string;
  // The app to start the shell in, by its name; the server's own without it.
  appName?: string | null;
  // A terminal opened before, to come back to.
  id?: string | null;
  // The screen's size, asked every time a terminal is opened.
  size: () => TerminalSize;
  // The shell is there, new or found again. What it wrote is told again from
  // the start: the screen has to be cleared.
  onOpened: (id: string) => void;
  // What the shell writes, raw: a character may be cut between two calls.
  // `replayed` is what it wrote before this connection.
  onOutput: (output: Uint8Array, replayed: boolean) => void;
  // The shell is over, on that code.
  onExit: (code: number | null) => void;
  // Nobody answers, for now: it is tried again until someone does.
  onLost: () => void;
  // The server opens nothing, and says why.
  onRefused: (message: string) => void;
};

const RETRY_DELAY_MIN = 1000;
const RETRY_DELAY_MAX = 10000;

/**
 * One terminal of a terminal server, over a WebSocket of its own.
 *
 * The shell belongs to the server: a connection lost — the network, a page
 * reloaded — leaves it running, and it is found again by its id. One the
 * server no longer has, restarted since, is replaced by a new one.
 */
export default class TerminalConnection {
  private id: string | null;
  private socket?: WebSocket;
  private retryDelay: number = RETRY_DELAY_MIN;
  private retryTimer?: number;

  constructor(private readonly options: TerminalConnectionOptions) {
    this.id = options.id ?? null;
  }

  open(): void {
    const socket = new WebSocket(this.options.url);
    const asked = this.id;
    // The first output of a terminal found again is what it wrote before.
    let replaying = asked !== null;

    socket.binaryType = 'arraybuffer';
    this.socket = socket;

    socket.onopen = () => {
      this.send({
        type: 'open',
        token: this.options.token,
        ...this.options.size(),
        ...(asked !== null ? { id: asked } : { app: this.options.appName ?? undefined }),
      });
    };

    socket.onmessage = ({ data }) => {
      if (data instanceof ArrayBuffer) {
        this.options.onOutput(new Uint8Array(data), replaying);
        replaying = false;

        return;
      }

      const message = JSON.parse(data);

      switch (message.type) {
        case 'opened':
          this.id = message.id;
          this.retryDelay = RETRY_DELAY_MIN;
          this.options.onOpened(message.id);
          break;

        case 'exit':
          this.close();
          this.options.onExit(message.code ?? null);
          break;

        case 'error':
          this.close();

          // The one asked for is gone: a new one takes its place, and only
          // what refuses that one is worth telling.
          if (asked !== null) {
            this.id = null;
            this.open();
          } else {
            this.options.onRefused(message.message);
          }
          break;
      }
    };

    socket.onclose = () => {
      this.options.onLost();
      this.retryTimer = window.setTimeout(() => this.open(), this.retryDelay);
      this.retryDelay = Math.min(this.retryDelay * 2, RETRY_DELAY_MAX);
    };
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

  /** Leaves the terminal, which goes on without this page. */
  close(): void {
    window.clearTimeout(this.retryTimer);

    if (this.socket) {
      this.socket.onopen = null;
      this.socket.onmessage = null;
      this.socket.onclose = null;
      this.socket.close();
      this.socket = undefined;
    }
  }

  // Said to nobody while there is nobody: what is typed then is lost, as the
  // screen shows by not writing it.
  private send(message: Record<string, unknown>): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message));
    }
  }
}
