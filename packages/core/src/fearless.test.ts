import { describe, expect, it } from 'vitest';
import { lockedChampions } from './fearless';

describe('lockedChampions', () => {
  it('locks picks of both teams', () => {
    const locked = lockedChampions([{ picks: ['Azir', 'Rumble'], bans: ['Ahri'] }]);
    expect(locked.has('Azir')).toBe(true);
    expect(locked.has('Rumble')).toBe(true);
  });

  it('does not carry bans over', () => {
    const locked = lockedChampions([{ picks: ['Azir'], bans: ['Ahri'] }]);
    expect(locked.has('Ahri')).toBe(false);
  });

  it('accumulates across games', () => {
    const locked = lockedChampions([
      { picks: ['A', 'B'], bans: [] },
      { picks: ['C', 'D'], bans: [] },
    ]);
    expect(locked.size).toBe(4);
  });
});
