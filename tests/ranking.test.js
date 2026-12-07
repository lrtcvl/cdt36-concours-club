// Lancer avec :  node tests/ranking.test.js
// Charge config.js + ranking.js dans un contexte isolé (pas de Firebase ni de DOM).
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.join(__dirname, '..');
const ctx = vm.createContext({ console });
vm.runInContext(fs.readFileSync(path.join(root, 'config.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'ranking.js'), 'utf8'), ctx);
const R = vm.runInContext(`({ bestCountFor, scoreOf, seriesSpec, fmtNum, fmtDateRange, rankConcoursIndividual,
  buildIndividualGeneral, buildTeamsForConcours, buildTeamGeneral, lastPlayedCount, withEpreuve, epreuvesIn,
  isKnownCategory, SERIES_RULES, TEAM_RULES })`, ctx);
const setCtx = code => vm.runInContext(code, ctx);
const same = (a, b) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b));

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('  ok -', name); }
// tireur : score donné directement (ou séries via extra.series)
const sh = (ln, fn, club, cat, score, extra = {}) =>
  ({ lastName: ln, firstName: fn, club, category: cat, epreuve: 'C10', origin: 'present', score, status: 'OK', ...extra });

test('épreuves, catégories : carabine au dixième, pistolet au point', () => {
  assert.strictEqual(R.fmtNum(104.3, true), '104,3');
  assert.strictEqual(R.fmtNum(98, true), '98,0');
  assert.strictEqual(R.fmtNum(98, false), '98');
  assert.ok(R.isKnownCategory('S2') && R.isKnownCategory('d3') && !R.isKnownCategory('S'));
});

test('dates : un jour ou plusieurs jours', () => {
  assert.strictEqual(R.fmtDateRange({ dateStart: '2026-10-12' }), 'le 12/10/2026');
  assert.strictEqual(R.fmtDateRange({ dateStart: '2026-10-12', dateEnd: '2026-10-14' }), 'du 12/10/2026 au 14/10/2026');
  assert.strictEqual(R.fmtDateRange({ dateStart: '2026-10-12', dateEnd: '2026-10-12' }), 'le 12/10/2026');
  assert.strictEqual(R.fmtDateRange({}), '');
});

test('total = somme des séries (arrondi au dixième)', () => {
  assert.strictEqual(R.scoreOf({ series: [100.1, 99.7, 98.4, 101.2, 97.9, 100.6] }), 597.9);
  assert.strictEqual(R.scoreOf({ series: [90, 91, 92] }), 273);
  assert.strictEqual(R.scoreOf({ score: 80 }), 80);
});

test('nombre de séries : défaut puis règles configurées', () => {
  assert.strictEqual(R.seriesSpec('C10', 'S1').nbSeries, 6);
  assert.strictEqual(R.seriesSpec('C10', 'S1').maxSeries, 109);   // 10 coups × 10,9
  assert.strictEqual(R.seriesSpec('P10', 'S1').maxSeries, 100);
  R.SERIES_RULES.push({ epreuves: ['C10'], categories: ['P'], nbSeries: 3, shots: 10 });
  assert.strictEqual(R.seriesSpec('C10', 'P').nbSeries, 3);
  assert.strictEqual(R.seriesSpec('C10', 'B').nbSeries, 6);
  assert.strictEqual(R.seriesSpec('P10', 'P').nbSeries, 6);
  R.SERIES_RULES.length = 0;
});

test('scores retenus au général : jeunes n/2, adultes n-3, 25/50 m n-2', () => {
  const b = R.bestCountFor;
  assert.strictEqual(b('M', 'C10', 6), 3);  assert.strictEqual(b('P', 'P10', 7), 3);
  assert.strictEqual(b('S1', 'C10', 6), 3); assert.strictEqual(b('D2', 'P10', 7), 4);
  assert.strictEqual(b('S1', 'P50', 6), 4); assert.strictEqual(b('J', 'PST', 7), 5);
  assert.strictEqual(b('C', 'PPC', 6), 4);  // 25/50 m prioritaire sur la catégorie
  assert.strictEqual(b('S1', 'C10', 1), 1); assert.strictEqual(b('S1', 'C10', 2), 1); // jamais < 1
});

test('général : un adulte en 10 m garde 3 scores sur 6 concours', () => {
  const scores = [90, 95, 80, 99, 70, 85];
  const list = scores.map((s, i) => ({ key: 'C' + (i + 1), shooters: [sh('DUPONT', 'Jean', 'A', 'S1', s)] }));
  const row = R.buildIndividualGeneral(list, 'C10', 6)[0].rows[0];
  assert.strictEqual(row.total, 99 + 95 + 90);
  same(row.counted, [true, true, false, true, false, false]);
});

test('général : 25/50 m garde 4 scores sur 6, y compris les jeunes', () => {
  const scores = [50, 60, 70, 80, 40, 30];
  const list = scores.map((s, i) => ({ key: 'C' + (i + 1), shooters: [sh('PETIT', 'Léa', 'A', 'M', s, { epreuve: 'P50' })] }));
  assert.strictEqual(R.buildIndividualGeneral(list, 'P50', 6)[0].rows[0].total, 80 + 70 + 60 + 50);
});

test('général : x dépend du nombre de concours de la saison, pas de ceux déjà joués', () => {
  const list = [{ key: 'C1', shooters: [sh('A', 'a', 'X', 'S1', 90)] }, { key: 'C2', shooters: [sh('A', 'a', 'X', 'S1', 80)] }];
  const g = R.buildIndividualGeneral(list, 'C10', 7);   // adulte, 7 concours → 4 retenus
  assert.strictEqual(g[0].bestCount, 4); assert.strictEqual(g[0].rows[0].total, 170);
});

test('catégories non mixtes adultes : S1, S2, Dames 1… classées séparément ; épreuves séparées', () => {
  const list = [{ key: 'C1', shooters: [
    sh('A', 'a', 'X', 'D1', 90), sh('B', 'b', 'X', 'S2', 50), sh('C', 'c', 'X', 'S1', 95), sh('D', 'd', 'X', 'M', 60),
    sh('E', 'e', 'X', 'S1', 99, { epreuve: 'P10' })] }];
  same(R.buildIndividualGeneral(R.withEpreuve(list, 'C10'), 'C10', 6).map(c => c.cat), ['M', 'S1', 'S2', 'D1']);
  same(R.buildIndividualGeneral(R.withEpreuve(list, 'P10'), 'P10', 6).map(c => c.cat), ['S1']);
  same(R.epreuvesIn(list, true), ['C10', 'P10']);
});

test('même tireur : casse / accents différents = une seule personne', () => {
  const list = [{ key: 'C1', shooters: [sh('Léger', 'Élodie', 'A', 'D1', 90)] }, { key: 'C2', shooters: [sh('LEGER', 'elodie', 'A', 'D1', 95)] }];
  const g = R.buildIndividualGeneral(list, 'C10', 6);
  assert.strictEqual(g[0].rows.length, 1); assert.strictEqual(g[0].rows[0].total, 185);
});

test('concours : départage par la dernière série, puis on remonte', () => {
  const res = R.rankConcoursIndividual([
    sh('A', 'a', 'X', 'S1', 0, { series: [99, 98, 97] }),   // 294, dernière 97
    sh('B', 'b', 'X', 'S1', 0, { series: [98, 97, 99] }),   // 294, dernière 99 → devant
    sh('C', 'c', 'X', 'S1', 0, { series: [97, 98, 99] }),   // 294, dernière 99, avant-dernière 98 → devant B
    sh('D', 'd', 'X', 'S1', 0, { series: [97, 98, 99] })    // identique à C → même position
  ], 'C10')[0].rows;
  same(res.map(r => r.lastName), ['C', 'D', 'B', 'A']);
  same(res.map(r => r.rank), [1, 1, 3, 4]);
});

test('concours : statuts, score en attente, Hors Dépt.', () => {
  const res = R.rankConcoursIndividual([
    sh('A', 'a', 'X', 'S1', 90), sh('B', 'b', 'X', 'S1', 95), sh('C', 'c', 'X', 'S1', 0),
    sh('D', 'd', 'X', 'S1', 99, { status: 'DSQ' }), sh('E', 'e', 'X', 'S1', 80, { status: 'HM' }),
    sh('H', 'h', 'Z', 'S1', 97, { origin: 'hors' })], 'C10')[0].rows;
  same(res.map(r => r.lastName), ['H', 'B', 'A', 'E', 'C', 'D']);
  same(res.map(r => r.rank), ['HD', 1, 2, 'HM', '-', 'DSQ']);   // le hors dépt. ne prend pas de rang
});

test('Hors Dépt. exclu du général et des équipes (sauf si HORS_DEPT.compte)', () => {
  const shooters = [sh('A', 'a', 'U', 'S1', 90), sh('B', 'b', 'U', 'S1', 80), sh('C', 'c', 'U', 'S1', 70),
    sh('H', 'h', 'U', 'S1', 99, { origin: 'hors' })];
  const adultes = () => R.buildTeamsForConcours(shooters)[0].rows[0];
  assert.strictEqual(adultes().total, 240);
  assert.strictEqual(R.buildIndividualGeneral([{ key: 'C1', shooters }], 'C10', 6)[0].rows.length, 3);
  setCtx('HORS_DEPT.compte = true');
  assert.strictEqual(adultes().total, 269);
  setCtx('HORS_DEPT.compte = false');
});

test('équipe : 3 meilleurs du club, catégories regroupées, incomplète non classée', () => {
  const shooters = [
    sh('A', 'a', 'Club Un', 'S1', 90), sh('B', 'b', 'Club Un', 'D1', 85), sh('C', 'c', 'Club Un', 'J', 80),
    sh('D', 'd', 'Club Un', 'S3', 70),
    sh('E', 'e', 'Club Deux', 'S1', 99), sh('F', 'f', 'Club Deux', 'D2', 98),
    sh('G', 'g', 'Club Un', 'M', 50), sh('H', 'h', 'Club Un', 'C', 60), sh('I', 'i', 'Club Un', 'M', 40),
    sh('J', 'j', 'Club Un', 'B', 55), sh('K', 'k', 'Club Un', 'P', 45)];
  const get = k => R.buildTeamsForConcours(shooters).find(x => x.group.key === k).rows;
  assert.strictEqual(get('ADULTES')[0].total, 255); assert.strictEqual(get('ADULTES')[0].rank, 1);
  assert.strictEqual(get('ADULTES')[1].complete, false); assert.strictEqual(get('ADULTES')[1].rank, '-');
  assert.strictEqual(get('JEUNES')[0].total, 150);
  assert.strictEqual(get('BENJAMINS')[0].complete, false);
});

test('équipes séparées par épreuve', () => {
  const sc = [sh('A', 'a', 'U', 'S1', 90), sh('B', 'b', 'U', 'S1', 80), sh('C', 'c', 'U', 'S1', 70, { epreuve: 'P10' })];
  const list = [{ key: 'C1', shooters: sc }];
  assert.strictEqual(R.buildTeamsForConcours(R.withEpreuve(list, 'C10')[0].shooters)[0].rows[0].complete, false);
});

test('équipes général (cumul) : somme des totaux d\'équipe de chaque concours', () => {
  const mk = (a, b, c, club) => [sh('A' + club, 'x', club, 'S1', a), sh('B' + club, 'x', club, 'S1', b), sh('C' + club, 'x', club, 'S1', c)];
  const list = [
    { key: 'C1', shooters: [...mk(90, 80, 70, 'U'), ...mk(95, 85, 75, 'V')] },
    { key: 'C2', shooters: [...mk(100, 90, 80, 'U'), sh('Z', 'z', 'V', 'S1', 99)] }];
  const rows = R.buildTeamGeneral(list, R.buildIndividualGeneral(list, 'C10', 6)).find(x => x.group.key === 'ADULTES').rows;
  assert.strictEqual(rows[0].club, 'U'); assert.strictEqual(rows[0].total, 240 + 270);
  assert.strictEqual(rows[1].total, 255); assert.strictEqual(rows[1].cells[1].complete, false);
});

test('équipes général (individuels) : 3 meilleurs totaux individuels du club', () => {
  setCtx(`TEAM_RULES.generalMode = 'individuels'`);
  const list = [{ key: 'C1', shooters: [sh('A', 'a', 'U', 'S1', 90), sh('B', 'b', 'U', 'S1', 80), sh('C', 'c', 'U', 'D1', 70), sh('D', 'd', 'U', 'S1', 60)] },
    { key: 'C2', shooters: [sh('A', 'a', 'U', 'S1', 100)] }];
  const rows = R.buildTeamGeneral(list, R.buildIndividualGeneral(list, 'C10', 6)).find(x => x.group.key === 'ADULTES').rows;
  assert.strictEqual(rows[0].total, 190 + 80 + 70);
  setCtx(`TEAM_RULES.generalMode = 'cumul'`);
});

test('lastPlayedCount', () => {
  const l = [{ shooters: [sh('A', 'a', 'X', 'S1', 90)] }, { shooters: [] }, { shooters: [sh('A', 'a', 'X', 'S1', 90)] }, { shooters: [] }];
  assert.strictEqual(R.lastPlayedCount(l), 3);
});

console.log(`\n${passed} tests OK`);
