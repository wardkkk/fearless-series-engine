import './style.css';
import type { Sample } from '@fse/core';
import { loadLocal, loadSample, type Backtest } from './data';
import { buildModel, defaultState, eligibleTeams, type AppState, type Format, type PlanKind } from './model';
import { renderApp, type Meta } from './render';

const root = document.getElementById('app') as HTMLElement;
let sample: Sample = loadSample();
let source: Meta['source'] = 'sample';
let state: AppState = defaultState(sample);
let notice = '';
let backtest: Backtest | null = null;

function paint(): void {
  const teams = eligibleTeams(sample);
  root.innerHTML = renderApp(buildModel(sample, state), state, { source, teams, notice, backtest });
}

function ourChampions(): string[] {
  const m = buildModel(sample, { ...state, mustPick: [], mustSave: [] });
  return m.ourPools.flatMap((p) => p.entries.map((e) => e.championId));
}

root.addEventListener('change', (e) => {
  const el = e.target as HTMLSelectElement;
  const field = el.dataset.field;
  if (!field) return;
  notice = '';
  if (field === 'format') state = { ...state, format: el.value as Format };
  if (field === 'oppTeam') state = { ...state, oppTeam: el.value };
  if (field === 'ourTeam') {
    const other = eligibleTeams(sample).find((t) => t.id !== el.value)?.id ?? el.value;
    state = { ...state, ourTeam: el.value, oppTeam: state.oppTeam === el.value ? other : state.oppTeam, mustPick: [], mustSave: [] };
  }
  paint();
});

root.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
  if (!el) return;
  const action = el.dataset.action;
  if (action === 'kind') {
    state = { ...state, kind: el.dataset.kind as PlanKind };
    notice = '';
  } else if (action === 'remove') {
    const key = el.dataset.list as 'mustPick' | 'mustSave';
    state = { ...state, [key]: state[key].filter((c) => c !== el.dataset.champ) };
  } else if (action === 'add') {
    const key = el.dataset.list as 'mustPick' | 'mustSave';
    const input = document.getElementById(`in-${key}`) as HTMLInputElement | null;
    const typed = (input?.value ?? '').trim().toLowerCase();
    const found = ourChampions().find((c) => c.toLowerCase() === typed);
    if (!found) {
      notice = typed ? `"${input?.value}" is not in your team's pools.` : '';
    } else {
      const other = key === 'mustPick' ? 'mustSave' : 'mustPick';
      state = { ...state, [key]: [...new Set([...state[key], found])], [other]: state[other].filter((c) => c !== found) };
      notice = '';
    }
  }
  paint();
});

paint();

// Optional: ?source=local loads exported GRID artifacts served by the dev server (never part of a build).
if (new URLSearchParams(location.search).get('source') === 'local') {
  void loadLocal().then((res) => {
    if (!res) {
      notice = 'Local data not found. Run research/etl/export.py first. Showing the synthetic sample.';
    } else {
      sample = res.sample;
      backtest = res.backtest;
      source = 'local';
      state = defaultState(sample);
    }
    paint();
  });
}
