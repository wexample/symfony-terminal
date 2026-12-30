export type TerminalServerConnectionOptions = {
  // Where the terminals are served: `ws://127.0.0.1:6545`.
  url: string;
  token: string;
};

const RETRY_DELAY_MIN = 1000;
const RETRY_DELAY_MAX = 10000;

/**
 * A connection to a terminal server: a WebSocket opening with what it is there
 * for, and opened again when it is lost, until someone answers.
 */
export default abstract class AbstractTerminalServerConnection<
  Options extends TerminalServerConnectionOptions,
> {
  protected readonly options: Options;
  private socket?: WebSocket;
  private retryDelay: number = RETRY_DELAY_MIN;
  private retryTimer?: number;

  constructor(options: Options) {
    this.options = options;
  }

  /** What is said first, the token left out: asked each time it is opened. */
  protected abstract getOpening(): Record<string, unknown>;

  protected abstract onMessage(message: Record<string, any>): void;

  /** Nobody answers, for now: it is about to be tried again. */
  protected abstract onLost(): void;

  protected onOutput(_output: Uint8Array): void {}

  open(): void {
    const socket = new WebSocket(this.options.url);
    const opening = this.getOpening();

    socket.binaryType = 'arraybuffer';
    this.socket = socket;

    socket.onopen = () => this.send({ ...opening, token: this.options.token });

    socket.onmessage = ({ data }) => {
      if (data instanceof ArrayBuffer) {
        this.onOutput(new Uint8Array(data));
      } else {
        this.onMessage(JSON.parse(data));
      }
    };

    socket.onclose = () => {
      this.onLost();
      this.retryTimer = window.setTimeout(() => this.open(), this.retryDelay);
      this.retryDelay = Math.min(this.retryDelay * 2, RETRY_DELAY_MAX);
    };
  }

  /** Leaves the server, which goes on without this page. */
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

  /** It answered as asked: the next loss is a new one. */
  protected answered(): void {
    this.retryDelay = RETRY_DELAY_MIN;
  }

  // Said to nobody while there is nobody: what is typed then is lost, as the
  // screen shows by not writing it.
  protected send(message: Record<string, unknown>): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message));
    }
  }
}
