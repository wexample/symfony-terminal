<script>
import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';
import { AssetsServiceEvents } from '@wexample/symfony-loader/js/Services/AssetsService';
import TerminalRecordReader from '../../js/Class/TerminalRecordReader';
import { terminalFontReady, terminalKeepsKey, terminalOptions, terminalTheme } from '../../js/Helper/TerminalHelper';

const DOMAIN = 'WexampleSymfonyTerminalBundle.components.terminal-record.terminal-record::';

// What a command wrote on a terminal, as `terminal-view` would have shown it,
// read from where it is kept (`url`) — while it runs, and after. Nothing is
// typed here: there is nobody to read it. As wide as it was drawn for, and
// scrolled where the room is narrower: folded, what a program draws breaks.
export default {
  template: '#vue-template-wexample-symfony-terminal-bundle-components-terminal-record-terminal-record',

  props: {
    // Answers `{ cols, rows, output, offset, more, over }`, asked with `from`
    // (TerminalRecordReader). Read once: another one is another vue, by its key.
    url: {
      type: String,
      required: true
    }
  },

  data() {
    return {
      missing: false,
      // Over, and nothing was written.
      empty: false
    };
  },

  computed: {
    notice() {
      return this.missing || this.empty ? this.trans(`${DOMAIN}${this.missing ? 'missing' : 'empty'}`) : '';
    }
  },

  async mounted() {
    await terminalFontReady(this.$refs.screen);

    if (!this.$refs.screen) {
      return;
    }

    // Measured on the page: it waits to be shown, and follows the room it has.
    this.observer = new ResizeObserver(() => {
      cancelAnimationFrame(this.frame);
      this.frame = requestAnimationFrame(() => this.onScreenSize());
    });
    this.observer.observe(this.$refs.screen);
    this.app.services.events.listen(AssetsServiceEvents.USAGE_CHANGE, this.onUsageChange);
  },

  beforeUnmount() {
    this.reader?.close();
    this.observer?.disconnect();
    cancelAnimationFrame(this.frame);
    this.app.services.events.forget(AssetsServiceEvents.USAGE_CHANGE, this.onUsageChange);
    this.terminal?.dispose();
  },

  methods: {
    onScreenSize() {
      if (!this.$refs.screen?.offsetHeight) {
        return;
      }

      if (!this.terminal) {
        this.start();
      }

      this.fitRows();
    },

    start() {
      this.terminal = new Terminal({
        ...terminalOptions(this.$refs.screen),
        disableStdin: true,
        cursorInactiveStyle: 'none'
      });
      this.fit = new FitAddon();
      this.terminal.loadAddon(this.fit);
      this.terminal.attachCustomKeyEventHandler((event) => terminalKeepsKey(this.terminal, event));
      this.terminal.open(this.$refs.screen);

      let written = false;

      this.reader = new TerminalRecordReader({
        url: this.url,
        onSize: ({ cols }) => {
          this.cols = cols;
          this.fitRows();
        },
        onOutput: (output) => {
          written = true;
          this.terminal.write(output);
        },
        onOver: () => {
          this.empty = !written;
        },
        onMissing: () => {
          this.missing = true;
        }
      });
      this.reader.read();
    },

    // As high as the room, as wide as it was drawn for.
    fitRows() {
      const rows = this.fit.proposeDimensions()?.rows;

      if (this.cols && rows) {
        this.terminal.resize(this.cols, rows);
      }
    },

    onUsageChange() {
      if (this.terminal) {
        this.terminal.options.theme = terminalTheme(this.$refs.screen);
      }
    }
  }
};
</script>
