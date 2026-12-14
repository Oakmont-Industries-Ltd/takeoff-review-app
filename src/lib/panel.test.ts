import { describe, expect, it, vi } from 'vitest';
import { closeFlagPanel } from './panel';

describe('Esc on the flag panel', () => {
  it('clears the selection on the Review page too, then leaves', () => {
    // Before the fix, Esc on Review only navigated away and kept the flag selected,
    // so a stale flag panel opened on the Takeoff page.
    const calls: string[] = [];
    const selectFlag = vi.fn((id: string | null) => calls.push(`select ${id}`));
    const leave = vi.fn(() => calls.push('leave'));
    closeFlagPanel(selectFlag, leave);
    expect(selectFlag).toHaveBeenCalledWith(null);
    expect(calls).toEqual(['select null', 'leave']);
  });

  it('clears the selection on other pages', () => {
    const selectFlag = vi.fn();
    closeFlagPanel(selectFlag);
    expect(selectFlag).toHaveBeenCalledWith(null);
  });
});
