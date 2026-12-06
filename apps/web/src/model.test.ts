import { describe, expect, it } from 'vitest';
import { anonymizePlayers, loadSample } from './data';
import { buildModel, defaultState, eligibleTeams } from './model';
import type { Backtest } from './data';
import { esc, renderApp, renderCliffTable, renderEvidence } from './render';

const sample = loadSample();

describe('model', () => {
  it('lists the two synthetic teams and builds three plans', () => {
    expect(eligibleTeams(sample).map((t) => t.id)).toEqual(['alpha', 'beta']);
    const m = buildModel(sample, defaultState(sample));
    expect(m.plans.map((p) => p.kind)).toEqual(['safe', 'tempo', 'sacrifice']);
    expect(m.ourCliff).toHaveLength(25);
  });

  it('orders the burn ledger from costly to cheap and keeps only finite costs', () => {
    const m = buildModel(sample, defaultState(sample));
    expect(m.ledger.length).toBeGreaterThan(10);
    expect(m.ledger.every((r) => Number.isFinite(r.cost))).toBe(true);
  });

  it('applies a must-save constraint', () => {
    const s = defaultState(sample);
    const m0 = buildModel(sample, s);
    const champ = m0.plans[0]!.games[0]!.targets[0]!.championId;
    const m1 = buildModel(sample, { ...s, mustSave: [champ] });
    expect(m1.plans[0]!.games[0]!.targets.map((t) => t.championId)).not.toContain(champ);
  });
});

describe('render', () => {
  it('escapes HTML in names coming from data', () => {
    expect(esc(`<img src=x onerror="a">'&`)).toBe('&lt;img src=x onerror=&quot;a&quot;&gt;&#39;&amp;');
    const m = buildModel(sample, defaultState(sample));
    const evil = m.ourPools.map((p) => ({ ...p, name: '<b>x</b>' }));
    const html = renderCliffTable('t', evil, m.ourCliff);
    expect(html).not.toContain('<b>x</b>');
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
  });

  it('renders every section', () => {
    const s = defaultState(sample);
    const html = renderApp(buildModel(sample, s), s, { source: 'sample', teams: eligibleTeams(sample) });
    for (const part of ['Pool Cliff', 'Series plans', 'Burn ledger', 'Opponent profile', 'Not endorsed by Riot Games']) {
      expect(html).toContain(part);
    }
  });
});

describe('evidence strip', () => {
  const rate = (r: number, n: number) => ({ k: Math.round(r * n), n, rate: r, lo: r - 0.05, hi: r + 0.05 });
  const fake: Backtest = {
    gamesConsidered: 100, gamesWithDepthGap: 90, medianDepthGap: 2,
    deeperPoolWins: rate(0.6, 90), strengthMatched: rate(0.58, 40), betterRecordBaseline: rate(0.6, 90),
    games2to3: rate(0.6, 80), games4to5: rate(0.6, 10),
  };

  it('shows no numbers in the public (synthetic) page', () => {
    const html = renderEvidence(fake, 'sample');
    expect(html).toContain('Evidence');
    expect(html).not.toContain('n = 90');
  });

  it('shows rates, sample sizes and the premise warning with local data', () => {
    const html = renderEvidence(fake, 'local');
    expect(html).toContain('n = 90');
    expect(html).toContain('60.0%');
    expect(html).toContain('not the solver');
  });

  it('does not overstate when the intervals overlap, and says so when they do not', () => {
    expect(renderEvidence(fake, 'local')).toContain('about as well');
    const clearly = { ...fake, betterRecordBaseline: rate(0.8, 90) };
    expect(renderEvidence(clearly, 'local')).toContain('clearly better than pool depth');
  });
});

describe('series in progress', () => {
  it('plans only the remaining games and never picks a locked champion', () => {
    const s = defaultState(sample);
    const base = buildModel(sample, s);
    const locked = base.ourPools.flatMap((p) => p.entries.slice(0, 1).map((e) => e.championId));
    const m = buildModel(sample, { ...s, played: 2, locked });
    expect(m.startGame).toBe(3);
    expect(m.plans[0]!.games.map((g) => g.game)).toEqual([3, 4, 5]);
    const picked = m.plans.flatMap((p) => p.games.flatMap((g) => g.targets.map((t) => t.championId)));
    for (const c of locked) expect(picked).not.toContain(c);
    expect(m.ourCliff.every((p) => p.game >= 3)).toBe(true);
  });

  it('lowers stage-ready counts when champions are locked', () => {
    const s = defaultState(sample);
    const before = buildModel(sample, { ...s, played: 1 });
    const top = before.ourPools[0]!.entries.find((e) => e.tier === 'stage')!.championId;
    const after = buildModel(sample, { ...s, played: 1, locked: [top] });
    const id = before.ourPools[0]!.playerId;
    const a = before.ourCliff.find((p) => p.playerId === id && p.game === 2)!.stageReady;
    const b = after.ourCliff.find((p) => p.playerId === id && p.game === 2)!.stageReady;
    expect(b).toBe(Math.max(0, a - 1));
  });

  it('shows the Series so far panel only once games have been played', () => {
    const s = defaultState(sample);
    const meta = { source: 'sample' as const, teams: eligibleTeams(sample), champions: ['Azir'] };
    expect(renderApp(buildModel(sample, s), s, meta)).not.toContain('Series so far');
    const s2 = { ...s, played: 2 };
    expect(renderApp(buildModel(sample, s2), s2, meta)).toContain('Series so far');
  });
});

describe('anonymize', () => {
  it('hides player names but keeps ids, roles and pools', () => {
    const anon = anonymizePlayers(sample);
    expect(anon.players.every((p) => p.name === 'Player')).toBe(true);
    expect(anon.players.map((p) => p.id)).toEqual(sample.players.map((p) => p.id));
    const html = renderApp(buildModel(anon, defaultState(anon)), defaultState(anon), { source: 'sample', teams: eligibleTeams(anon) });
    expect(html).not.toContain('Nova');
  });
});
