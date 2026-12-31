<script>
import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';
import Button from '@wexample/symfony-design-system/components/button/button.vue';
import ButtonMenu from '@wexample/symfony-design-system/components/button-menu/button-menu.vue';
import { AssetsServiceEvents } from '@wexample/symfony-loader/js/Services/AssetsService';
import TerminalConnection from '../../js/Class/TerminalConnection';
import { terminalKeepsKey, terminalTheme } from '../../js/Helper/TerminalHelper';

// What is drawn at once of what was written before: between two of those, the
// page goes on. No smaller: the browser spaces them by a second in a window
// that is not in front.
const REPLAY_CHUNK_BYTES = 1048576;

// Lines kept above the screen, to scroll back to: some forty screens, enough to
// find what was just done, few enough to reach their top.
const SCROLLBACK_LINES = 2000;

const DOMAIN = 'WexampleSymfonyTerminalBundle.components.terminal-view.terminal-view::';

// A terminal: a shell held by a terminal server (`url`, `token`), its screen
// here, filling the room it is given. `opened` tells its id: handed back as
// `terminal-id`, the same shell is found again after a reload, with what it
// wrote last. `ended` tells it is over, and there is no id to keep any more.
//
// A new shell opened while others of the same app run that no page shows — their
// ids lost with a page that did not keep them —, they may be taken back in its
// place, until something is run in it.
//
// Leaving the page, or this vue going, ends nothing: the shell does, `exit`, or
// whoever shows it, `end()`.
//
// The screen is xterm's, kept off the reactive state: vue watching it would
// watch every character of it.
//
// Its size is asked for, and taken only when the server tells it, among the
// output: what a program draws holds for the size it knew, and drawn at another
// one, breaks into rows it does not count — each copy it means to replace then
// stays on screen.
//
// Hidden — its zone being arranged, say — it is neither started nor drawn on:
// xterm measures its letters on the page, and finding them of no width, measures
// again at every one it draws, for seconds. What comes meanwhile is held.
export default {
  template: '#vue-template-wexample-symfony-terminal-bundle-components-terminal-view-terminal-view',

  components: {
    ButtonMenu,
    // Not `button`, which is an HTML element.
    DsButton: Button
  },

  emits: ['opened', 'ended'],

  props: {
    url: {
      type: String,
      required: true
    },
    token: {
      type: String,
      required: true
    },
    // The app the shell starts in, by its name; the server's own without it.
    appName: {
      type: String,
      default: null
    },
    // A terminal opened before. Read once, when this one is drawn.
    terminalId: {
      type: String,
      default: null
    },
    // Whether a new shell may take the place of this one, gone or over: not
    // for what someone else starts, and says the end of — a watcher.
    renewable: {
      type: Boolean,
      default: true
    }
  },

  data() {
    return {
      // connecting · open · lost: nobody answers, tried again · ended: the
      // shell is over · refused: nothing was opened, `reason` saying why.
      state: 'connecting',
      reason: '',
      // Those that may be taken back in place of this one.
      forgotten: []
    };
  },

  computed: {
    // Connecting takes no time worth a line that comes and goes.
    isTelling() {
      return this.state === 'lost' || this.state === 'refused' || (this.state === 'ended' && this.renewable);
    },

    isOver() {
      return this.state === 'ended' || this.state === 'refused';
    },

    stateLabel() {
      return !this.isTelling ? '' : this.trans(DOMAIN + this.state, { '%url%': this.url, '%reason%': this.reason });
    },

    forgottenLabel() {
      return this.trans(`${DOMAIN}forgotten`, { '%count%': this.forgotten.length });
    },

    forgottenItems() {
      const dates = this.app.getServiceOrFail('date');

      return this.forgotten.map(({ id, running, started_at: startedAt }) => ({
        value: id,
        icon: 'ph:bold/terminal-window',
        label: [running, dates.format(new Date(startedAt * 1000))].filter(Boolean).join(' · ')
      }));
    },

    takeBackLabel() {
      return this.trans(`${DOMAIN}take_back`);
    },

    restartLabel() {
      return this.trans(`${DOMAIN}restart`);
    }
  },

  created() {
    // What is to be done on the screen once it shows, in order.
    this.held = [];
    // The last size asked for, and whether the server tells the ones it takes.
    this.asked = null;
    this.tellsSizes = false;
  },

  async mounted() {
    const style = getComputedStyle(this.$refs.screen);

    // Measured on its font: drawn before it is there, every column is off.
    await document.fonts.load(`${style.fontSize} ${style.fontFamily}`);

    if (!this.$refs.screen) {
      return;
    }

    // On the next frame: sized in the observer's own callback, the screen
    // changes what is being observed, which the browser reports as an error.
    this.observer = new ResizeObserver(() => {
      cancelAnimationFrame(this.frame);
      this.frame = requestAnimationFrame(() => this.onScreenSize());
    });
    this.observer.observe(this.$refs.screen);
    this.app.services.events.listen(AssetsServiceEvents.USAGE_CHANGE, this.onUsageChange);
  },

  beforeUnmount() {
    this.connection?.close();
    this.observer?.disconnect();
    cancelAnimationFrame(this.frame);
    this.app.services.events.forget(AssetsServiceEvents.USAGE_CHANGE, this.onUsageChange);
    this.terminal?.dispose();
  },

  methods: {
    start() {
      const style = getComputedStyle(this.$refs.screen);

      this.terminal = new Terminal({
        cursorBlink: true,
        fontFamily: style.fontFamily,
        fontSize: parseFloat(style.fontSize),
        // A program choosing its own colours chose them for a dark ground.
        minimumContrastRatio: 4.5,
        scrollback: SCROLLBACK_LINES,
        theme: terminalTheme(this.$refs.screen)
      });
      this.fit = new FitAddon();
      this.terminal.loadAddon(this.fit);
      this.terminal.attachCustomKeyEventHandler((event) => terminalKeepsKey(this.terminal, event));
      this.terminal.onData((data) => this.onInput(data));
      this.terminal.open(this.$refs.screen);
      // Shown elsewhere too, it has the size of whoever asked last: the one
      // used is the one that asks.
      this.terminal.textarea?.addEventListener('focus', () => this.askSize(true));
      this.fit.fit();

      this.connect(this.terminalId);
    },

    // Its first size is what starts it: it had none while hidden.
    onScreenSize() {
      if (!this.isShown()) {
        return;
      }

      if (this.terminal) {
        this.askSize();
      } else {
        this.start();
      }

      const held = this.held;
      this.held = [];
      held.forEach((draw) => draw());
    },

    isShown() {
      return this.$refs.screen?.offsetHeight > 0;
    },

    // The size of the room it has, none while it is hidden.
    roomSize() {
      const { cols, rows } = this.fit.proposeDimensions() ?? this.terminal;

      return { cols, rows };
    },

    // `again`: whatever was asked before, someone else having asked since.
    askSize(again = false) {
      if (!this.isShown()) {
        return;
      }

      const size = this.roomSize();
      const taken = again ? this.terminal : this.asked;

      if (taken?.cols === size.cols && taken?.rows === size.rows) {
        return;
      }

      this.asked = size;

      // An older server tells none: it is taken at once.
      if (!this.tellsSizes) {
        this.terminal.resize(size.cols, size.rows);
      }

      this.connection?.resize(size);
    },

    // Behind what is held already, the screen showing again or not.
    whenShown(draw) {
      if (this.held.length || !this.isShown()) {
        this.held.push(draw);
      } else {
        draw();
      }
    },

    connect(id = null) {
      this.state = 'connecting';
      this.forgotten = [];
      this.connection = new TerminalConnection({
        url: this.url,
        token: this.token,
        appName: this.appName,
        id,
        renewable: this.renewable,
        size: () => {
          this.asked = this.roomSize();

          return this.asked;
        },
        onOpened: (openedId, forgotten) => {
          this.state = 'open';
          this.forgotten = forgotten;
          this.tellsSizes = false;
          this.whenShown(() => this.terminal.reset());
          this.$emit('opened', openedId);
        },
        onOutput: (output, replayed) => this.whenShown(() => this.write(output, replayed)),
        onReplayed: () =>
          this.whenShown(() =>
            this.terminal.write('', () => {
              this.replaying = false;
            })
          ),
        // Behind what is being drawn: drawn meanwhile, it would break.
        onResized: ({ cols, rows }) => {
          this.tellsSizes = true;
          this.whenShown(() => this.terminal.write('', () => this.terminal.resize(cols, rows)));
        },
        onExit: (code) => {
          this.state = 'ended';
          this.$emit('ended', code);
        },
        onLost: () => {
          this.state = 'lost';
        },
        onRefused: (message) => {
          this.state = 'refused';
          this.reason = message;
          this.$emit('ended', null);
        }
      });
      this.connection.open();
    },

    // What was written before may hold questions to the terminal — where the
    // cursor is, what it can do — answered back then: answered again, the
    // answers would be typed in the shell.
    //
    // Until all of it is drawn, which takes a while — `onReplayed` —: what the
    // shell writes meanwhile waits behind it.
    write(output, replayed) {
      if (!replayed) {
        this.terminal.write(output);

        return;
      }

      this.replaying = true;

      for (let start = 0; start < output.length; start += REPLAY_CHUNK_BYTES) {
        this.terminal.write(output.subarray(start, start + REPLAY_CHUNK_BYTES));
      }
    },

    onInput(data) {
      if (this.replaying) {
        return;
      }

      // Something is run here: this one is not to be given up any more.
      if (data.includes('\r')) {
        this.forgotten = [];
      }

      this.connection.input(data);
    },

    // The one just opened has nothing in it: it goes.
    takeBack({ value }) {
      this.connection.end();
      this.connect(value);
      this.terminal.focus();
    },

    onUsageChange() {
      if (this.terminal) {
        this.terminal.options.theme = terminalTheme(this.$refs.screen);
      }
    },

    // Whether a shell is there, for whoever would end it.
    isOpen() {
      return this.state === 'open';
    },

    end() {
      this.connection?.end();
    },

    restart() {
      this.connect();
      this.terminal.focus();
    }
  }
};
</script>
