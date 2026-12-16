// The "Hide markups" switch on the drawing view. It hides the marks already saved in a PDF (an
// estimator's highlights, comments, clouds). The flag boxes always show. Off unless turned on, and
// remembered in this browser.
export const HIDE_MARKUPS_KEY = 'oakmont-hide-markups';

type KV = Pick<Storage, 'getItem' | 'setItem'>;

function store(): KV | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readHideMarkups(s: KV | null = store()): boolean {
  try {
    return s?.getItem(HIDE_MARKUPS_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeHideMarkups(hide: boolean, s: KV | null = store()): void {
  try {
    s?.setItem(HIDE_MARKUPS_KEY, hide ? '1' : '0');
  } catch {
    // Storage blocked: the switch still works until the page is closed.
  }
}
