/**
 * What Esc does to the flag panel, the same on every page: the flag is no longer selected,
 * so its panel does not reappear on the next page. On the Review page it also leaves to the overview.
 */
export function closeFlagPanel(selectFlag: (id: string | null) => void, leave?: () => void): void {
  selectFlag(null);
  leave?.();
}
