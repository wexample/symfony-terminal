import type { ITerminalOptions, ITheme, Terminal } from '@xterm/xterm';

// Lines kept above the screen, to scroll back to: some forty screens, enough to
// find what was just done, few enough to reach their top.
const SCROLLBACK_LINES = 2000;

const ANSI_NAMES = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'] as const;

/**
 * The page's colours as xterm takes them. It draws from colours it computes
 * itself and reads no css variable, so each one is resolved where the terminal
 * stands: in its scheme, its skin, its palette. To be read again when one of
 * them changes.
 */
export function terminalTheme(element: HTMLElement): ITheme {
  const probe = element.appendChild(document.createElement('span'));
  const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;

  // Through a pixel, whatever the notation — `oklch()`, `color-mix()` —: xterm
  // knows few of them.
  const read = (value: string): string => {
    probe.style.color = value;
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = getComputedStyle(probe).color;
    context.fillRect(0, 0, 1, 1);

    return `#${[...context.getImageData(0, 0, 1, 1).data]
      .map((channel) => channel.toString(16).padStart(2, '0'))
      .join('')}`;
  };

  const theme: Record<string, string> = {
    background: read(getComputedStyle(element).backgroundColor),
    foreground: read('var(--text-color-default)'),
    cursor: read('var(--text-color-default)'),
    cursorAccent: read(getComputedStyle(element).backgroundColor),
    selectionBackground: read('var(--code-selection)'),
  };

  // The palette has one legible step of each colour: the bright ones are the same.
  ANSI_NAMES.forEach((name) => {
    const color = read(`var(--ansi-${name})`);

    theme[name] = color;
    theme[`bright${name[0].toUpperCase()}${name.slice(1)}`] = color;
  });

  probe.remove();

  return theme as ITheme;
}

/**
 * What every terminal of a page is drawn with, read where it stands: its font —
 * to be there already, or every column is off —, its colours, and how far it is
 * scrolled back.
 */
export function terminalOptions(element: HTMLElement): ITerminalOptions {
  const style = getComputedStyle(element);

  return {
    fontFamily: style.fontFamily,
    fontSize: parseFloat(style.fontSize),
    // A program choosing its own colours chose them for a dark ground.
    minimumContrastRatio: 4.5,
    scrollback: SCROLLBACK_LINES,
    theme: terminalTheme(element),
  };
}

/** Measured on its font, a terminal waits for it. */
export async function terminalFontReady(element: HTMLElement): Promise<void> {
  const style = getComputedStyle(element);

  await document.fonts.load(`${style.fontSize} ${style.fontFamily}`);
}

/**
 * Whether a key is the terminal's, or left to the browser: Ctrl+C copies when
 * something is selected and interrupts otherwise, Ctrl+V pastes, as every
 * other terminal of a page has it.
 */
export function terminalKeepsKey(terminal: Terminal, event: KeyboardEvent): boolean {
  if (event.type !== 'keydown' || !event.ctrlKey || event.altKey || event.metaKey) {
    return true;
  }

  const key = event.key.toLowerCase();

  return !(key === 'v' || (key === 'c' && terminal.hasSelection()));
}
