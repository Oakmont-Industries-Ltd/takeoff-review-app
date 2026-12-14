import { startTransition } from 'react';

/**
 * What Esc does to the flag panel, the same on every page: the flag is no longer selected,
 * so its panel does not reappear on the next page. On the Review page it also leaves to the overview.
 * Both updates go in one transition, so the Review page never renders a frame with no flag
 * ("You have been through every flag") before it navigates away.
 */
export function closeFlagPanel(selectFlag: (id: string | null) => void, leave?: () => void): void {
  startTransition(() => {
    selectFlag(null);
    leave?.();
  });
}
