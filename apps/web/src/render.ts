import type { CliffPoint, PlayerPool, SeriesPlan } from '@fse/contracts';
import { NO_PICK } from '@fse/core';
import type { Backtest, Rate } from './data';
import type { AppState, LedgerRow, Model, PlanKind } from './model';

export function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Score points: 1 pt = 0.01 of summed, shrunk win-rate edge. Not a win probability. */
const pts = (x: number): string => (x >= 0 ? '+' : '') + (x * 100).toFixed(1);

export interface Meta {
  source: 'sample' | 'local';
  teams: { id: string; name: string }[];
  notice?: string;
  backtest?: Backtest | null;
  champions?: string[];
}

const KIND_INFO: Record<PlanKind, { label: string; blurb: string }> = {
  safe: { label: 'Safe', blurb: 'Protects your weakest game. Best when you cannot afford a collapse late in the series.' },
  tempo: { label: 'Tempo', blurb: 'Pushes value into the early games to take a lead and force the opponent to react.' },
  sacrifice: { label: 'Sacrifice', blurb: 'Spends champions the opponent depends on, even at a cost to your own pool.' },
};

function select(field: string, value: string, options: { id: string; name: string }[]): string {
  const opts = options
    .map((o) => `<option value="${esc(o.id)}"${o.id === value ? ' selected' : ''}>${esc(o.name)}</option>`)
    .join('');
  return `<select data-field="${field}">${opts}</select>`;
}

function renderHeader(state: AppState, meta: Meta): string {
  const opp = meta.teams.filter((t) => t.id !== state.ourTeam);
  const badge =
    meta.source === 'local'
      ? '<span class="badge local">Local GRID data</span>'
      : '<span class="badge">Synthetic sample</span>';
  return `
  <header class="top">
    <div>
      <h1>Fearless Series Engine</h1>
      <p class="sub">Plan the whole series, not just the next draft.</p>
    </div>
    ${badge}
  </header>
  ${meta.notice ? `<p class="notice">${esc(meta.notice)}</p>` : ''}
  <section class="controls">
    <label>Your team ${select('ourTeam', state.ourTeam, meta.teams)}</label>
    <label>Opponent ${select('oppTeam', state.oppTeam, opp)}</label>
    <label>Format ${select('format', state.format, [
      { id: 'BO3', name: 'Best of 3' },
      { id: 'BO5', name: 'Best of 5' },
    ])}</label>
    <label>Games already played ${select('played', String(state.played), Array.from({ length: (state.format === 'BO3' ? 3 : 5) }, (_, k) => ({ id: String(k), name: k === 0 ? '0 (series not started)' : String(k) })))}</label>
  </section>`;
}

function cliffClass(n: number): string {
  return n <= 0 ? 'dry' : n === 1 ? 'risk' : n === 2 ? 'warn' : 'ok';
}

export function renderCliffTable(title: string, pools: PlayerPool[], points: CliffPoint[]): string {
  const games = [...new Set(points.map((p) => p.game))].sort((a, b) => a - b);
  const head = games.map((g) => `<th>G${g}</th>`).join('');
  const rows = pools
    .map((p) => {
      const cells = games
        .map((g) => {
          const pt = points.find((x) => x.playerId === p.playerId && x.game === g);
          const n = pt ? pt.stageReady : 0;
          return `<td class="cell ${cliffClass(n)}">${n}</td>`;
        })
        .join('');
      return `<tr><th scope="row"><span class="role">${esc(p.role)}</span> ${esc(p.name)}</th>${cells}</tr>`;
    })
    .join('');
  return `<div><h3>${esc(title)}</h3><table class="cliff"><thead><tr><th></th>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

function renderCliff(m: Model): string {
  return `
  <section class="card">
    <h2>Pool Cliff</h2>
    <p class="hint">Stage-ready champions each player still has at the start of every game, if they only play from their own pool. Opponent picks lock champions too, so the real number is lower. The solver accounts for that.</p>
    <div class="two">
      ${renderCliffTable('Your team', m.ourPools, m.ourCliff)}
      ${renderCliffTable('Opponent', m.oppPools, m.oppCliff)}
    </div>
  </section>`;
}

function chip(c: string, extra = ''): string {
  return c === NO_PICK
    ? '<span class="chip empty">pool empty</span>'
    : `<span class="chip"${extra}>${esc(c)}</span>`;
}

function renderGameTable(plan: SeriesPlan, pools: PlayerPool[]): string {
  const head = plan.games.map((g) => `<th>Game ${g.game}</th>`).join('');
  const rows = pools
    .map((p, i) => {
      const cells = plan.games
        .map((g) => {
          const t = g.targets[i];
          if (!t) return '<td></td>';
          const alt = t.altIds.length ? ` title="Alternatives: ${esc(t.altIds.join(', '))}"` : '';
          return `<td>${chip(t.championId, alt)}</td>`;
        })
        .join('');
      return `<tr><th scope="row"><span class="role">${esc(p.role)}</span> ${esc(p.name)}</th>${cells}</tr>`;
    })
    .join('');
  const edge = plan.games
    .map((g) => `<td class="edge ${g.value >= 0 ? 'pos' : 'neg'}">${pts(g.value)}</td>`)
    .join('');
  const hold = plan.games
    .map((g) => `<td>${g.saveList.length ? g.saveList.map((c) => chip(c)).join(' ') : '<span class="muted">-</span>'}</td>`)
    .join('');
  return `<div class="scroll"><table class="plan"><thead><tr><th></th>${head}</tr></thead><tbody>${rows}
    <tr class="sep"><th scope="row">Edge (pts)</th>${edge}</tr>
    <tr><th scope="row">Hold for later</th>${hold}</tr></tbody></table></div>`;
}

function renderConstraints(state: AppState, pools: PlayerPool[], start: number): string {
  const names = [...new Set(pools.flatMap((p) => p.entries.map((e) => e.championId)))].sort();
  const options = names.map((n) => `<option value="${esc(n)}"></option>`).join('');
  const list = (key: 'mustPick' | 'mustSave', label: string): string => {
    const chips = state[key]
      .map((c) => `<span class="chip tag">${esc(c)} <button data-action="remove" data-list="${key}" data-champ="${esc(c)}" aria-label="Remove ${esc(c)}">×</button></span>`)
      .join(' ');
    return `<div class="cons"><label>${label}</label>
      <div class="row"><input id="in-${key}" list="champs" placeholder="Champion" autocomplete="off" />
      <button data-action="add" data-list="${key}">Add</button></div><div class="chips">${chips}</div></div>`;
  };
  return `<div class="constraints"><datalist id="champs">${options}</datalist>
    ${list('mustPick', `Must pick in game ${start}`)}${list('mustSave', `Save (do not pick in game ${start})`)}</div>`;
}

function renderPlans(m: Model, state: AppState): string {
  const plan = m.plans.find((p) => p.kind === state.kind) ?? m.plans[0];
  const nameOf = new Map(m.ourPools.map((p) => [p.playerId, p.name]));
  const tabs = (['safe', 'tempo', 'sacrifice'] as PlanKind[])
    .map((k) => `<button class="tab${k === state.kind ? ' on' : ''}" data-action="kind" data-kind="${k}">${KIND_INFO[k].label}</button>`)
    .join('');
  if (!plan) return `<section class="card"><h2>Series plans</h2><p class="hint">No feasible plan for this setup.</p></section>`;
  const reasons = plan.reasons.length
    ? plan.reasons
        .map((r) => `<li><b>${esc(r.championId ?? '')}</b> for ${esc(nameOf.get(r.playerId ?? '') ?? '')}: ${pts(r.delta)} pts over the next-best option</li>`)
        .join('')
    : '<li class="muted">No close alternatives to compare.</li>';
  return `
  <section class="card">
    <h2>Series plans</h2>
    <div class="tabs">${tabs}</div>
    <p class="hint">${KIND_INFO[plan.kind].blurb}</p>
    <div class="stats">
      <div><span class="k">Total edge</span><span class="v">${pts(plan.seriesValue)} pts</span></div>
      <div><span class="k">Weakest game</span><span class="v">${pts(plan.robustness)} pts</span></div>
    </div>
    ${renderGameTable(plan, m.ourPools)}
    <h3>Why these picks</h3>
    <ul class="reasons">${reasons}</ul>
    <p class="hint small">Points add up each player's shrunk win-rate edge, and every empty pool slot counts as -20. Large totals mostly show who runs out of champions first. Use them to compare plans, not as a win probability. Bans and pick order are not modeled yet.</p>
    <h3>Constraints</h3>
    ${renderConstraints(state, m.ourPools, m.startGame)}
  </section>`;
}

function ledgerList(title: string, hint: string, rows: LedgerRow[]): string {
  const items = rows
    .map((r) => `<li><span class="chip">${esc(r.championId)}</span> <span class="muted">${esc(r.role)} ${esc(r.playerName)}</span><span class="cost ${r.cost >= 0 ? 'pos' : 'neg'}">${pts(r.cost)}</span></li>`)
    .join('');
  return `<div><h3>${title}</h3><p class="hint small">${hint}</p><ul class="ledger">${items}</ul></div>`;
}

function renderLedger(ledger: LedgerRow[], start: number): string {
  const sorted = [...ledger].sort((a, b) => a.cost - b.cost);
  const hold = sorted.slice(0, 5);
  const burn = sorted.filter((r) => r.cost > 0).slice(-5).reverse();
  return `
  <section class="card">
    <h2>Burn ledger</h2>
    <p class="hint">What spending a champion in game ${start} does to the rest of the series, compared with holding it back that game.</p>
    <div class="two">
      ${ledgerList('Costly to spend now', `Playing these in game ${start} hurts the rest of the series`, hold)}
      ${ledgerList('Fine to spend now', `Spending in game ${start} helps or is free`, burn)}
    </div>
  </section>`;
}


const pct = (x: number, d = 1): string => (x * 100).toFixed(d);
const AXIS_MIN = 0.4;
const AXIS_SPAN = 0.4;
const at = (v: number): number => Math.max(0, Math.min(100, ((v - AXIS_MIN) / AXIS_SPAN) * 100));

function rateRow(label: string, r: Rate | null): string {
  if (!r) return '';
  return `<div class="erow"><div class="elabel">${esc(label)}</div>
    <div class="ci"><div class="track"><span class="mid"></span><span class="range" style="left:${at(r.lo).toFixed(1)}%;width:${(at(r.hi) - at(r.lo)).toFixed(1)}%"></span><span class="dot" style="left:${at(r.rate).toFixed(1)}%"></span></div></div>
    <div class="enum"><b>${pct(r.rate)}%</b> <span class="muted">(${pct(r.lo, 0)}-${pct(r.hi, 0)}%), n = ${r.n}</span></div></div>`;
}

export function renderEvidence(bt: Backtest | null | undefined, source: Meta['source']): string {
  if (source !== 'local' || !bt || !bt.deeperPoolWins) {
    return `<section class="card"><h2>Evidence</h2>
      <p class="hint">Does pool depth matter in later games of a series? <code>research/etl/backtest.py</code> tests this on real series using only earlier data. Its numbers come from licensed data, so they are computed locally and shown in the demo video, not in this public page.</p></section>`;
  }
  const d = bt.deeperPoolWins;
  const base = bt.betterRecordBaseline;
  const m = bt.strengthMatched;
  const notes: string[] = [];
  if (m) {
    notes.push(
      m.lo > 0.5
        ? 'The edge holds between teams of similar strength (interval above 50%).'
        : 'Between teams of similar strength the edge is not clearly above chance.',
    );
  }
  if (base) {
    const overlap = base.lo <= d.hi && d.lo <= base.hi;
    notes.push(
      overlap
        ? "A team's past record alone predicts about as well as pool depth (the intervals overlap)."
        : base.rate > d.rate
          ? "A team's past record alone predicts clearly better than pool depth."
          : "Pool depth predicts clearly better than a team's past record alone.",
    );
  }
  if (bt.games4to5) notes.push(`Games 4-5 on their own: ${pct(bt.games4to5.rate)}% (n = ${bt.games4to5.n}), a small sample.`);
  return `<section class="card"><h2>Evidence</h2>
    <p class="hint">Games 2 and later: how often did the team with the deeper pool at its narrowest role win? Pools use only earlier series; picks locked earlier in the same series are removed.</p>
    <div class="erow axisrow"><div></div><div class="axis">${[0.4, 0.5, 0.6, 0.7, 0.8].map((v) => `<span style="left:${at(v)}%">${pct(v, 0)}%</span>`).join('')}</div><div></div></div>
    ${rateRow('Deeper pool wins', d)}${rateRow('Similar-strength teams only', m)}${rateRow('Better record wins (baseline)', base)}
    <ul class="reasons">${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
    <p class="hint small">This checks the premise behind the Pool Cliff, not the solver's plans. It shows association, not cause, and several slices were examined without correction.</p></section>`;
}


function renderLocked(m: Model, state: AppState, all: string[]): string {
  if (state.played === 0) return '';
  const options = all.map((n) => `<option value="${esc(n)}"></option>`).join('');
  const chips = state.locked
    .map((c) => `<span class="chip tag">${esc(c)} <button data-action="unlock" data-champ="${esc(c)}" aria-label="Unlock ${esc(c)}">×</button></span>`)
    .join(' ');
  return `<section class="card"><h2>Series so far</h2>
    <p class="hint">${state.played} game${state.played === 1 ? '' : 's'} played. Enter every champion either team has picked so far (separate with commas). They are locked for the rest of the series, and the plans below cover games ${m.startGame} onward.</p>
    <datalist id="champs-all">${options}</datalist>
    <div class="row"><input id="in-locked" list="champs-all" placeholder="e.g. Azir, Jinx, Rell" autocomplete="off" /><button data-action="lock">Lock</button></div>
    <div class="chips">${chips}</div></section>`;
}

function renderOpponent(m: Model): string {
  const narrow = [...m.oppPools]
    .map((p) => ({ p, n: p.entries.filter((e) => e.tier === 'stage').length }))
    .sort((a, b) => a.n - b.n)[0];
  const dna = m.oppTeam?.dna;
  const bans = dna?.banRotation?.length
    ? `<p><b>Most banned:</b> ${dna.banRotation.slice(0, 5).map((b) => `${esc(b.c)} <span class="muted">${Math.round(b.rate * 100)}%</span>`).join(', ')}</p>`
    : '';
  const hhi = typeof dna?.poolHHI === 'number' ? `<p><b>Pool concentration (HHI):</b> ${dna.poolHHI.toFixed(2)} <span class="muted">(higher = more one-trick)</span></p>` : '';
  const weak = narrow
    ? `<p><b>Narrowest pool:</b> ${esc(narrow.p.role)} ${esc(narrow.p.name)} with ${narrow.n} stage-ready champions. This is where a long series hurts them first.</p>`
    : '';
  return `<section class="card"><h2>Opponent profile</h2>${weak}${bans}${hhi}</section>`;
}

export function renderApp(m: Model, state: AppState, meta: Meta): string {
  const foot =
    meta.source === 'local'
      ? 'Built from locally loaded GRID data for demonstration. Not for redistribution.'
      : 'All numbers shown are synthetic.';
  return `${renderHeader(state, meta)}
  <main>${renderLocked(m, state, meta.champions ?? [])}${renderCliff(m)}${renderPlans(m, state)}${renderLedger(m.ledger, m.startGame)}${renderEvidence(meta.backtest, meta.source)}${renderOpponent(m)}</main>
  <footer>${foot} Not endorsed by Riot Games. League of Legends is a trademark of Riot Games, Inc.</footer>`;
}
