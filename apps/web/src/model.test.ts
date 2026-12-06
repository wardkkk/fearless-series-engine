import { describe, expect, it } from 'vitest';
import { loadSample } from './data';
import { buildModel, defaultState, eligibleTeams } from './model';
import { esc, renderApp, renderCliffTable } from './render';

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
