// Deterministic SYNTHETIC data: no GRID data is used. Run: node fixtures/generate.mjs
// Same shape as the local export (research/etl/export.py), so the app treats both the same.
import { writeFileSync } from 'node:fs';

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(20261206);
const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = int(0, i); [b[i], b[j]] = [b[j], b[i]]; } return b; };

const CHAMPS = {
  TOP: ['Aatrox', 'Ornn', 'Gnar', 'Jax', "K'Sante", 'Renekton', 'Sion', 'Gwen', 'Camille'],
  JGL: ['Lee Sin', 'Vi', 'Sejuani', 'Xin Zhao', 'Viego', 'Nidalee', 'Elise', "Rek'Sai"],
  MID: ['Azir', 'Ahri', 'Viktor', 'Orianna', 'Syndra', 'Taliyah', 'Corki', 'Anivia', 'Ryze'],
  BOT: ['Jinx', "Kai'Sa", 'Varus', 'Ashe', 'Ezreal', 'Aphelios', 'Zeri', 'Caitlyn', 'Jhin'],
  SUP: ['Rell', 'Rakan', 'Alistar', 'Nautilus', 'Leona', 'Braum', 'Thresh', 'Lulu', 'Milio'],
};
const ROLES = Object.keys(CHAMPS);

const champions = [];
for (const role of ROLES) {
  for (const name of CHAMPS[role]) {
    const games = int(30, 200);
    const wr = Math.round((0.5 + (rnd() * 0.1 - 0.04)) * 10000) / 10000;
    champions.push({ id: name, name, roles: [role], score: { [role]: { games, wr } } });
  }
}

const TEAMS = [
  { id: 'alpha', name: 'Team Alpha', players: ['Nova', 'Rift', 'Vesper', 'Quill', 'Sol'], sizes: { TOP: 7, JGL: 6, MID: 8, BOT: 6, SUP: 4 } },
  { id: 'beta', name: 'Team Beta', players: ['Ember', 'Tide', 'Gale', 'Flint', 'Moss'], sizes: { TOP: 6, JGL: 6, MID: 7, BOT: 6, SUP: 5 } },
];

function entry(c, role) {
  const games = rnd() < 0.15 ? int(1, 2) : int(3, 45);
  const wins = Math.min(games, Math.round(games * (0.42 + rnd() * 0.24)));
  const recent = rnd() < 0.85;
  const tier = games < 3 ? 'training' : recent ? 'stage' : 'main';
  const lastSeen = recent ? `2026-${String(int(8, 10)).padStart(2, '0')}-${String(int(1, 28)).padStart(2, '0')}` : '2025-04-12';
  return { c, role, tier, games, wins, lastSeen };
}

const alphaPool = {};
const players = [];
for (const team of TEAMS) {
  ROLES.forEach((role, i) => {
    let names;
    if (team.id === 'alpha') {
      names = shuffle(CHAMPS[role]).slice(0, team.sizes[role]);
      alphaPool[role] = names;
    } else {
      // Beta deliberately contests Alpha's two most-played champions in every role.
      const shared = alphaPool[role].slice(0, 2);
      const others = shuffle(CHAMPS[role].filter((c) => !shared.includes(c)));
      names = [...shared, ...others].slice(0, team.sizes[role]);
    }
    players.push({
      id: `${team.id}-${role.toLowerCase()}`,
      name: team.players[i],
      team: team.id,
      role,
      pool: names.map((c) => entry(c, role)),
    });
  });
}

const sample = {
  meta: { provenance: 'synthetic', builtAt: '2026-12-06T00:00:00', patches: ['synthetic'], nGames: 0, nSeries: 0 },
  champions,
  players,
  teams: TEAMS.map((t) => ({
    id: t.id,
    name: t.name,
    games: 30,
    dna: {
      banRotation: shuffle(champions.map((c) => c.id)).slice(0, 6).map((c) => ({ c, rate: Math.round((0.15 + rnd() * 0.35) * 1000) / 1000 })).sort((a, b) => b.rate - a.rate),
      poolHHI: Math.round((0.12 + rnd() * 0.1) * 10000) / 10000,
    },
  })),
};
writeFileSync(new URL('./sample.json', import.meta.url), JSON.stringify(sample, null, 1) + '\n');
console.log('wrote fixtures/sample.json:', champions.length, 'champions,', players.length, 'players');
