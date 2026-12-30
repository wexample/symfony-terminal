<script>
import BarList from '@wexample/symfony-design-system/components/bar-list/bar-list.vue';
import Button from '@wexample/symfony-design-system/components/button/button.vue';
import DsEmpty from '@wexample/symfony-design-system/components/empty/empty.vue';
import Marker from '@wexample/symfony-design-system/components/marker/marker.vue';
import ZoneHeadActions from '@wexample/symfony-design-system/components/zone-head-actions/zone-head-actions.vue';
import WatchersConnection from '../../js/Class/WatchersConnection';
import TerminalView from '../terminal-view/terminal-view.vue';

const DOMAIN = 'WexampleSymfonyTerminalBundle.components.watchers-view.watchers-view::';

const TONES = {
  failed: 'error',
  ready: 'success',
  running: 'running',
  stopped: 'neutral'
};

// What the services of an app leave running while it is worked on — webpack
// building its front —, held by a terminal server (`url`, `token`): where each
// stands, and, of the one selected, what it writes, and what starts or stops it,
// in the zone's head.
//
// `failing` tells how many are in failure, each time it changes, shown or not:
// for whoever says it where it is seen, this one closed.
export default {
  template: '#vue-template-wexample-symfony-terminal-bundle-components-watchers-view-watchers-view',

  components: {
    BarList,
    // Not `button`, `empty` nor `marker`: HTML's and SVG's, or read as such.
    DsButton: Button,
    DsEmpty,
    DsMarker: Marker,
    TerminalView,
    ZoneHeadActions
  },

  emits: ['failing'],

  props: {
    url: {
      type: String,
      required: true
    },
    token: {
      type: String,
      required: true
    },
    // The app whose watchers they are, by its name; the server's own without it.
    appName: {
      type: String,
      default: null
    }
  },

  data() {
    return {
      // Null until the server answers.
      watchers: null,
      isLost: false,
      reason: null,
      selectedId: null,
      // Those asked to start or to stop, until the server says they did.
      pending: []
    };
  },

  computed: {
    // The one picked, or the first there is something to read of.
    selected() {
      const watchers = this.watchers ?? [];

      return watchers.find(({ id }) => id === this.selectedId)
        ?? watchers.find(({ state }) => state === 'failed')
        ?? watchers.find(({ running }) => running)
        ?? watchers[0]
        ?? null;
    },

    items() {
      return (this.watchers ?? []).map((watcher) => ({
        id: watcher.id,
        title: watcher.label,
        tone: TONES[watcher.state],
        stateLabel: this.trans(DOMAIN + watcher.state)
      }));
    },

    // What stands in place of them all.
    message() {
      if (this.isLost) {
        return this.trans(DOMAIN + (this.reason ? 'refused' : 'lost'), { '%url%': this.url, '%reason%': this.reason });
      }

      return this.watchers?.length === 0 ? this.trans(`${DOMAIN}none`) : null;
    },

    neverStartedLabel() {
      return this.trans(`${DOMAIN}never_started`);
    },

    listLabel() {
      return this.trans(`${DOMAIN}label`);
    },

    toggleLabel() {
      return this.trans(DOMAIN + (this.selected.running ? 'stop' : 'start'), { '%name%': this.selected.label });
    },

    isPending() {
      return this.pending.includes(this.selected?.id);
    },

    failing() {
      return (this.watchers ?? []).filter(({ state }) => state === 'failed').length;
    }
  },

  watch: {
    failing(count) {
      this.$emit('failing', count);
    }
  },

  mounted() {
    this.connection = new WatchersConnection({
      url: this.url,
      token: this.token,
      appName: this.appName,
      onWatchers: (watchers) => this.show(watchers),
      onLost: (reason) => {
        this.isLost = true;
        this.reason = reason;
        this.watchers = null;
        this.pending = [];
      }
    });
    this.connection.open();
  },

  beforeUnmount() {
    this.connection.close();
  },

  methods: {
    show(watchers) {
      const running = Object.fromEntries((this.watchers ?? []).map((watcher) => [watcher.id, watcher]));

      // Told again for another reason, one still as it was is still pending.
      this.pending = this.pending.filter((id) => watchers.some(
        (watcher) => watcher.id === id
          && watcher.running === running[id]?.running
          && watcher.terminal === running[id]?.terminal
      ));
      this.isLost = false;
      this.watchers = watchers;
    },

    select({ id }) {
      this.selectedId = id;
    },

    toggle() {
      const { id, running } = this.selected;

      // Kept in view: what is selected by itself changes with their states.
      this.selectedId = id;
      this.pending.push(id);

      if (running) {
        this.connection.stop(id);
      } else {
        this.connection.start(id);
      }
    }
  }
};
</script>
