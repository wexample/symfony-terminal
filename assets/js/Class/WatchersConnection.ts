import AbstractTerminalServerConnection, { type TerminalServerConnectionOptions } from './AbstractTerminalServerConnection';

export type WatcherState = 'failed' | 'ready' | 'running' | 'stopped';

export type Watcher = {
  id: string;
  label: string;
  // What its last build says of itself, in words.
  message: string | null;
  running: boolean;
  service: string;
  state: WatcherState;
  // The terminal it runs on, or ran on last: null when never started.
  terminal: string | null;
};

export type WatchersConnectionOptions = TerminalServerConnectionOptions & {
  // The app whose watchers they are, by its name; the server's own without it.
  appName?: string | null;
  // They are there, at first and at each change.
  onWatchers: (watchers: Watcher[]) => void;
  // Nobody answers, for now, or only to refuse, saying why.
  onLost: (reason: string | null) => void;
};

/**
 * What the services of an app leave running while it is worked on, followed and
 * driven over one WebSocket. What one of them writes is a terminal's
 * (TerminalConnection, by its `terminal`).
 */
export default class WatchersConnection extends AbstractTerminalServerConnection<WatchersConnectionOptions> {
  private reason: string | null = null;

  protected getOpening(): Record<string, unknown> {
    this.reason = null;

    return { type: 'watchers', app: this.options.appName ?? undefined };
  }

  protected onMessage(message: Record<string, any>): void {
    if (message.type === 'watchers') {
      this.answered();
      this.options.onWatchers(message.watchers);
    } else if (message.type === 'error') {
      // The server hangs up behind it.
      this.reason = message.message;
    }
  }

  protected onLost(): void {
    this.options.onLost(this.reason);
  }

  start(id: string): void {
    this.send({ type: 'start', watcher: id });
  }

  stop(id: string): void {
    this.send({ type: 'stop', watcher: id });
  }
}
