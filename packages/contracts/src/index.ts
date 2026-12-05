export type Role = 'TOP' | 'JGL' | 'MID' | 'BOT' | 'SUP';
export type Side = 'blue' | 'red';
export type Tier = 'stage' | 'main' | 'training';

export interface DraftAction {
  seq: number;
  type: 'ban' | 'pick';
  teamId: string;
  championId: string;
}

export interface DraftState {
  seriesId: string;
  game: number;
  side: Side;
  locked: string[]; // champions picked in earlier games (by BOTH teams)
  bans: string[]; // this game's bans only; bans never carry over
  picks: DraftAction[];
  turn: number;
}

export interface SeriesConfig {
  format: 'BO1' | 'BO3' | 'BO5';
  firstSelection: 'side' | 'pickOrder'; // 2026: the team chooses only one of the two
  firstSelectionTeamId: string;
  patch: string;
}

export interface DraftEngine {
  order(cfg: SeriesConfig): { seq: number; type: 'ban' | 'pick'; teamId: string }[];
  legalActions(s: DraftState): string[];
  apply(s: DraftState, a: DraftAction): DraftState;
  isComplete(s: DraftState): boolean;
  nextGame(s: DraftState, winnerTeamId: string, cfg: SeriesConfig): DraftState;
}

export interface PoolEntry {
  championId: string;
  games: number;
  wins: number;
  lastSeen: string;
  tier: Tier;
  score: number;
}

export interface PlayerPool {
  playerId: string;
  name: string;
  teamId: string;
  role: Role;
  entries: PoolEntry[];
}

export interface CliffPoint {
  game: number;
  playerId: string;
  stageReady: number;
  atRisk: boolean;
}

export interface PoolModel {
  poolFor(playerId: string, patch: string): PlayerPool;
  depth(pool: PlayerPool, role: Role): number;
  cliff(pools: PlayerPool[], cfg: SeriesConfig): CliffPoint[];
  override(pool: PlayerPool, championId: string, tier: Tier): PlayerPool;
}

export interface ValueModel {
  lineupValue(lineup: { championId: string; role: Role }[], side: Side): number;
}

export interface Weights {
  worstCase: number;
  earlyGame: number;
  denyOpponent: number;
  poolRisk: number;
}

export interface Reason {
  code: 'lineupValue' | 'ownPoolDelta' | 'oppPoolDelta';
  playerId?: string;
  championId?: string;
  delta: number;
}

export interface GamePlan {
  game: number;
  bans: string[];
  targets: { role: Role; championId: string; altIds: string[] }[];
  saveList: string[];
  value: number;
  worstCase: number;
}

export interface SeriesPlan {
  kind: 'safe' | 'tempo' | 'sacrifice';
  games: GamePlan[];
  seriesValue: number;
  robustness: number;
  reasons: Reason[];
}

export interface OpponentDna {
  firstPickRate: Record<string, number>; // playerId -> rate
  blindRate: Record<string, number>;
  flexRate: number;
  banRotation: string[];
  poolHHI: number;
}

export interface SolveContext {
  ourPools: PlayerPool[];
  oppPools: PlayerPool[];
  cfg: SeriesConfig;
  weights: Weights;
  opponentDNA: OpponentDna;
  constraints: { mustSave?: string[]; mustPick?: string[] };
  lockedAt(game: number): ReadonlySet<string>; // from the real series, not guessed
  value: ValueModel; // champion/role scoring used by the solver
  startGame?: number; // 1-based first game still to be planned (default 1)
}

export interface Solver {
  solve(ctx: SolveContext): SeriesPlan[];
  // burn cost = difference between two full series rollouts with sequential locking
  burnCost(championId: string, spendAtGame: number, ctx: SolveContext): number;
}
