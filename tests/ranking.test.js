// Lancer avec :  node tests/ranking.test.js
// Charge config.js + ranking.js dans un contexte isolé (pas de Firebase ni de DOM).
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const same = (a, b) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b));

const root = path.join(__dirname, '..');
const ctx = vm.createContext({ console });
vm.runInContext(fs.readFileSync(path.join(root, 'config.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'ranking.js'), 'utf8'), ctx);
// Exposer les constantes `const` du script dans un objet utilisable ici.
const R = vm.runInContext(`({ mergedCategoryCode, rankConcoursIndividual, buildIndividualGeneral,
  buildTeamsForConcours, buildTeamGeneral, lastPlayedCount, TEAM_RULES, shooterKey })`, ctx);

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('  ok -', name); }
const sh = (ln, fn, club, cat, score, extra = {}) =>
  ({ lastName: ln, firstName: fn, club, category: cat, score, status: 'OK', ...extra });

test('regroupement des catégories ISISWEB', () => {
  const m = R.mergedCategoryCode;
  assert.strictEqual(m('PF'), 'P'); assert.strictEqual(m('PG'), 'P');
  assert.strictEqual(m('BG'), 'B'); assert.strictEqual(m('MF'), 'M');
  assert.strictEqual(m('CG'), 'C'); assert.strictEqual(m('JF'), 'J');
  assert.strictEqual(m('S1'), 'S'); assert.strictEqual(m('D2'), 'D');
  assert.strictEqual(m('Dame 1'), 'D'); assert.strictEqual(m('Sénior 2'), 'S');
  assert.strictEqual(m('V2'), 'S'); // alias vétérans
  assert.strictEqual(m('Cadette'), 'C');
});

test('un tireur adulte : 4 meilleurs scores sur 6', () => {
  const scores = [90, 95, 80, 99, 70, 85];
  const list = scores.map((s, i) => ({ key: 'C' + (i + 1), shooters: [sh('DUPONT', 'Jean', 'A', 'S1', s)] }));
  const g = R.buildIndividualGeneral(list);
  assert.strictEqual(g.length, 1);
  const row = g[0].rows[0];
  assert.strictEqual(row.total, 99 + 95 + 90 + 85);
  same(row.counted, [true, true, false, true, false, true]);
  assert.strictEqual(row.nb, 6);
});

test('un jeune : 3 meilleurs scores', () => {
  const scores = [50, 60, 70, 80, 40, 30];
  const list = scores.map((s, i) => ({ key: 'C' + (i + 1), shooters: [sh('PETIT', 'Léa', 'A', 'PF', s)] }));
  const row = R.buildIndividualGeneral(list)[0].rows[0];
  assert.strictEqual(row.total, 80 + 70 + 60);
});

test('moins de scores que le maximum : on additionne ce qui existe', () => {
  const list = [{ key: 'C1', shooters: [sh('X', 'Y', 'A', 'JF', 88)] }, { key: 'C2', shooters: [] }];
  assert.strictEqual(R.buildIndividualGeneral(list)[0].rows[0].total, 88);
});

test('même tireur : licence absente / casse / accents différents = une seule personne', () => {
  const list = [
    { key: 'C1', shooters: [sh('Léger', 'Élodie', 'A', 'D1', 90, { licence: '123' })] },
    { key: 'C2', shooters: [sh('LEGER', 'elodie', 'A', 'D1', 95)] }
  ];
  const g = R.buildIndividualGeneral(list);
  assert.strictEqual(g[0].rows.length, 1);
  assert.strictEqual(g[0].rows[0].total, 185);
  assert.strictEqual(g[0].rows[0].licence, '123');
});

test('catégories séparées et ordonnées', () => {
  const list = [{ key: 'C1', shooters: [
    sh('A', 'a', 'X', 'D1', 90), sh('B', 'b', 'X', 'PG', 50), sh('C', 'c', 'X', 'S1', 95), sh('D', 'd', 'X', 'CG', 60)] }];
  same(R.buildIndividualGeneral(list).map(c => c.cat), ['P', 'C', 'S', 'D']);
});

test('statuts : DSQ/DNS/HM exclus du général, score 0 ignoré', () => {
  const list = [{ key: 'C1', shooters: [
    sh('A', 'a', 'X', 'S1', 90, { status: 'DSQ' }), sh('B', 'b', 'X', 'S1', 80, { status: 'HM' }),
    sh('C', 'c', 'X', 'S1', 0), sh('D', 'd', 'X', 'S1', 70)] }];
  const rows = R.buildIndividualGeneral(list)[0].rows;
  assert.strictEqual(rows.length, 1); assert.strictEqual(rows[0].lastName, 'D');
});

test('égalité : mêmes totaux départagés par le meilleur score, ex æquo sinon', () => {
  const list = [
    { key: 'C1', shooters: [sh('A', 'a', 'X', 'S1', 100), sh('B', 'b', 'X', 'S1', 90), sh('E', 'e', 'X', 'S1', 95)] },
    { key: 'C2', shooters: [sh('A', 'a', 'X', 'S1', 80), sh('B', 'b', 'X', 'S1', 90), sh('E', 'e', 'X', 'S1', 85)] }];
  const rows = R.buildIndividualGeneral(list)[0].rows; // A=180 (100,80) B=180 (90,90) E=180 (95,85)
  same(rows.map(r => r.lastName), ['A', 'E', 'B']);
  same(rows.map(r => r.rank), [1, 2, 3]);
  const tie = [{ key: 'C1', shooters: [sh('A', 'a', 'X', 'S1', 90), sh('B', 'b', 'X', 'S1', 90)] }];
  same(R.buildIndividualGeneral(tie)[0].rows.map(r => r.rank), [1, 1]);
});

test('classement d\'un concours : tri, statuts, en attente', () => {
  const res = R.rankConcoursIndividual([
    sh('A', 'a', 'X', 'S1', 90), sh('B', 'b', 'X', 'S1', 95), sh('C', 'c', 'X', 'S1', 0),
    sh('D', 'd', 'X', 'S1', 99, { status: 'DSQ' }), sh('E', 'e', 'X', 'S1', 80, { status: 'HM' })]);
  same(res[0].rows.map(r => r.lastName), ['B', 'A', 'E', 'C', 'D']);
  same(res[0].rows.map(r => r.rank), [1, 2, 'HM', '-', 'DSQ']);
});

test('équipe du concours : 3 meilleurs du club, catégories regroupées', () => {
  const shooters = [
    sh('A', 'a', 'Club Un', 'S1', 90), sh('B', 'b', 'Club Un', 'D1', 85), sh('C', 'c', 'Club Un', 'JG', 80),
    sh('D', 'd', 'Club Un', 'S1', 70), // 4e : non compté
    sh('E', 'e', 'Club Deux', 'S1', 99), sh('F', 'f', 'Club Deux', 'S1', 98), // incomplet
    sh('G', 'g', 'Club Un', 'MG', 50), sh('H', 'h', 'Club Un', 'CG', 60), sh('I', 'i', 'Club Un', 'MF', 40),
    sh('J', 'j', 'Club Un', 'BF', 55), sh('K', 'k', 'Club Un', 'PG', 45)];
  const t = R.buildTeamsForConcours(shooters);
  const get = k => t.find(x => x.group.key === k).rows;
  const adultes = get('ADULTES');
  assert.strictEqual(adultes[0].club, 'Club Un'); assert.strictEqual(adultes[0].total, 255);
  assert.strictEqual(adultes[0].rank, 1);
  assert.strictEqual(adultes[1].club, 'Club Deux'); assert.strictEqual(adultes[1].complete, false);
  assert.strictEqual(adultes[1].rank, '-'); // incomplète → non classée
  assert.strictEqual(get('JEUNES')[0].total, 150);
  assert.strictEqual(get('BENJAMINS')[0].complete, false); // un seul benjamin
  assert.strictEqual(get('POUSSINS')[0].count, 1);
});

test('club : casse et ponctuation ignorées', () => {
  const shooters = [sh('A', 'a', 'A.S. Tir Châteauroux', 'S1', 90), sh('B', 'b', 'AS TIR CHATEAUROUX', 'S1', 80),
    sh('C', 'c', 'as tir chateauroux', 'S1', 70)];
  const rows = R.buildTeamsForConcours(shooters)[0].rows;
  assert.strictEqual(rows.length, 1); assert.strictEqual(rows[0].total, 240); assert.ok(rows[0].complete);
});

test('équipes général (cumul) : somme des totaux d\'équipe par concours', () => {
  const mk = (a, b, c, club) => [sh('A' + club, 'x', club, 'S1', a), sh('B' + club, 'x', club, 'S1', b), sh('C' + club, 'x', club, 'S1', c)];
  const list = [
    { key: 'C1', shooters: [...mk(90, 80, 70, 'U'), ...mk(95, 85, 75, 'V')] },
    { key: 'C2', shooters: [...mk(100, 90, 80, 'U'), sh('Z', 'z', 'V', 'S1', 99)] }]; // V incomplet à C2
  const ind = R.buildIndividualGeneral(list);
  const adultes = R.buildTeamGeneral(list, ind).find(x => x.group.key === 'ADULTES').rows;
  assert.strictEqual(adultes[0].club, 'U'); assert.strictEqual(adultes[0].total, 240 + 270);
  assert.strictEqual(adultes[1].club, 'V'); assert.strictEqual(adultes[1].total, 255); // C2 non compté
  assert.strictEqual(adultes[1].cells[1].complete, false);
});

test('équipes général (individuels) : 3 meilleurs totaux individuels du club', () => {
  vm.runInContext(`TEAM_RULES.generalMode = 'individuels'`, ctx);
  const list = [{ key: 'C1', shooters: [sh('A', 'a', 'U', 'S1', 90), sh('B', 'b', 'U', 'S1', 80), sh('C', 'c', 'U', 'D1', 70), sh('D', 'd', 'U', 'S1', 60)] },
    { key: 'C2', shooters: [sh('A', 'a', 'U', 'S1', 100)] }];
  const ind = R.buildIndividualGeneral(list);
  const rows = R.buildTeamGeneral(list, ind).find(x => x.group.key === 'ADULTES').rows;
  assert.strictEqual(rows[0].total, 190 + 80 + 70);
  vm.runInContext(`TEAM_RULES.generalMode = 'cumul'`, ctx);
});

test('lastPlayedCount', () => {
  const l = [{ shooters: [sh('A', 'a', 'X', 'S1', 90)] }, { shooters: [] }, { shooters: [sh('A', 'a', 'X', 'S1', 90)] }, { shooters: [] }];
  assert.strictEqual(R.lastPlayedCount(l), 3);
});

console.log(`\n${passed} tests OK`);
