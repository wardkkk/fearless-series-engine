export interface PlayedGame {
  picks: string[]; // picks of BOTH teams in that game
  bans: string[];
}

/**
 * Champions locked for the rest of the series after the given games.
 * Rules: picks lock for both teams; bans never carry over.
 */
export function lockedChampions(games: PlayedGame[]): Set<string> {
  const locked = new Set<string>();
  for (const g of games) for (const c of g.picks) locked.add(c);
  return locked;
}
