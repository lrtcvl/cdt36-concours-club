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
const R = vm.runInContext(`({ bestCountFor, scoreOf, seriesSpec, seriesCount, usedSeriesLength, fmtNum, fmtDateRange,
  rankConcoursIndividual, buildIndividualGeneral, buildTeamsForConcours, buildTeamGeneral, lastPlayedCount,
  withEpreuve, epreuvesIn, isKnownCategory, allowedCategories, teamGroupsFor, disciplineCount, disciplineRemaining,
  SERIES_RULES, TEAM_RULES })`, ctx);
const setCtx = code => vm.runInContext(code, ctx);
const same = (a, b) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b));

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('  ok -', name); }
const sh = (ln, fn, club, cat, score, extra = {}) =>
  ({ lastName: ln, firstName: fn, club, category: cat, epreuve: 'C10', origin: 'present', score, status: 'OK', ...extra });

test('formats : carabine au dixième, pistolet au point', () => {
  assert.strictEqual(R.fmtNum(104.3, true), '104,3');
  assert.strictEqual(R.fmtNum(98, true), '98,0');
  assert.strictEqual(R.fmtNum(98, false), '98');
  assert.ok(R.isKnownCategory('S2') && R.isKnownCategory('d3') && !R.isKnownCategory('S'));
});

test('dates : un jour ou plusieurs jours', () => {
  assert.strictEqual(R.fmtDateRange({ dateStart: '2026-10-12' }), 'le 12/10/2026');
  assert.strictEqual(R.fmtDateRange({ dateStart: '2026-10-12', dateEnd: '2026-10-14' }), 'du 12/10/2026 au 14/10/2026');
  assert.strictEqual(R.fmtDateRange({}), '');
});

test('total = somme des séries (arrondi au dixième)', () => {
  assert.strictEqual(R.scoreOf({ series: [100.1, 99.7, 98.4, 101.2, 97.9, 100.6] }), 597.9);
  assert.strictEqual(R.scoreOf({ series: [90, 91, 92] }), 273);
  assert.strictEqual(R.scoreOf({ score: 80 }), 80);
});

test('séries : seul le nombre configuré de cases est proposé (4 ou 6), les zéros de fin sont ignorés', () => {
  const saved = [...R.SERIES_RULES]; R.SERIES_RULES.length = 0;
  R.SERIES_RULES.push({ epreuves: ['C10'], categories: ['P', 'B', 'M'], nbSeries: 4, shots: 10 });
  assert.strictEqual(R.seriesSpec('C10', 'P').nbSeries, 4);
  assert.strictEqual(R.seriesSpec('C10', 'S1').nbSeries, 6);
  assert.strictEqual(R.seriesSpec('C10', 'S1').maxSeries, 109);   // 10 coups × 10,9
  assert.strictEqual(R.seriesSpec('P10', 'S1').maxSeries, 100);
  assert.strictEqual(R.usedSeriesLength([87.6, 84.3, 67.8, 58.2, 0, 0]), 4);
  assert.strictEqual(R.seriesCount('C10', 'P', [87.6, 84.3, 67.8, 58.2, 0, 0]), 4);   // pas de séries 5 et 6
  assert.strictEqual(R.seriesCount('C10', 'P', []), 4);
  assert.strictEqual(R.seriesCount('C10', 'P', [1, 2, 3, 4, 5, 6]), 6);                // une donnée saisie n'est jamais cachée
  assert.strictEqual(R.seriesCount('C10', 'S2', [90, 91, 0, 0, 0, 0]), 6);
  const g = R.rankConcoursIndividual([sh('A', 'a', 'X', 'P', 0, { series: [80, 80, 80, 80, 0, 0] }), sh('B', 'b', 'X', 'S1', 0, { series: [90, 90, 90, 90, 90, 90] })], 'C10');
  same(g.map(x => [x.cat, x.nbSeries]), [['P', 4], ['S1', 6]]);
  R.SERIES_RULES.length = 0; saved.forEach(r => R.SERIES_RULES.push(r));
});

test('règlement, exemples : 9 épreuves au pistolet 10 m → jeunes 4, adultes 6', () => {
  assert.strictEqual(R.bestCountFor('M', 'P10', 9), 4);
  assert.strictEqual(R.bestCountFor('S1', 'P10', 9), 6);
});
test('règlement, exemples : 6 épreuves à la carabine 50 m → jeunes 3, adultes 4', () => {
  assert.strictEqual(R.bestCountFor('M', 'C50', 6), 3);
  assert.strictEqual(R.bestCountFor('J', 'C50', 6), 4);
});
test('x : 25 m et 50 m = n − 2 pour les adultes, la moitié pour les jeunes ; jamais < 1', () => {
  const b = R.bestCountFor;
  assert.strictEqual(b('C', 'PPC', 6), 3);  assert.strictEqual(b('D1', 'P50', 7), 5);
  assert.strictEqual(b('P', 'C10', 7), 3);  assert.strictEqual(b('S3', 'C10', 7), 4);
  assert.strictEqual(b('S1', 'C10', 2), 1); assert.strictEqual(b('S1', 'P25', 0), 1);
});

test('disciplines : concours proposant l\'épreuve (cases cochées ou résultats), pistolet 25 m regroupé', () => {
  const full = [
    { key: 'C1', config: { epreuves: ['C10', 'P10'] }, shooters: [] },
    { key: 'C2', config: { epreuves: ['C10', 'P10', 'C50', 'PPC'] }, shooters: [] },
    { key: 'C3', config: { epreuves: ['PST'] }, shooters: [] },
    { key: 'C4', config: {}, shooters: [sh('A', 'a', 'X', 'S1', 90, { epreuve: 'C50' })] }];   // pas coché mais des résultats
  assert.strictEqual(R.disciplineCount(full, 'C10'), 2);
  assert.strictEqual(R.disciplineCount(full, 'C50'), 2);
  assert.strictEqual(R.disciplineCount(full, 'PPC'), 2);   // PPC + PST = même discipline « pistolet 25 m »
  assert.strictEqual(R.disciplineCount(full, 'P50'), 0);
  assert.strictEqual(R.disciplineRemaining(full, 'C10', 4), 2);   // C1 et C2 proposés mais sans résultat
  assert.strictEqual(R.disciplineRemaining(full, 'C50', 4), 1);   // C2 : pas de résultat ; C4 : joué
  assert.strictEqual(R.disciplineRemaining(full, 'C50', 1), 2);   // vu après C1 : C2 et C4 sont à venir
});

test('général : x meilleurs scores, x = n − 3 pour un adulte (7 concours → 4)', () => {
  const scores = [90, 95, 80, 99, 70, 85, 60];
  const list = scores.map((s, i) => ({ key: 'C' + (i + 1), shooters: [sh('DUPONT', 'Jean', 'A', 'S1', s)] }));
  const row = R.buildIndividualGeneral(list, 'C10', { n: 7, remaining: 0 })[0].rows[0];
  assert.strictEqual(row.total, 99 + 95 + 90 + 85);
  assert.strictEqual(row.required, 4); assert.strictEqual(row.nb, 7);
  same(row.counted, [true, true, false, true, false, true, false]);
});

test('général : un jeune garde la moitié, y compris en 50 m', () => {
  const list = [50, 60, 70, 80, 40, 30].map((s, i) => ({ key: 'C' + (i + 1), shooters: [sh('PETIT', 'Léa', 'A', 'M', s, { epreuve: 'C50' })] }));
  assert.strictEqual(R.buildIndividualGeneral(list, 'C50', { n: 6 })[0].rows[0].total, 80 + 70 + 60);
});

test('général : participations requises → ok / provisoire / NC (non classé)', () => {
  // 7 concours en C10, 5 joués, 2 restants. Adultes : 4 participations requises.
  const mk = (who, n) => Array.from({ length: n }, (_, i) => ({ i, s: sh(who, 'x', 'U', 'S1', 90 - i) }));
  const list = Array.from({ length: 5 }, (_, i) => ({ key: 'C' + (i + 1), shooters: [] }));
  [['QUALIFIE', 4], ['PROVISOIRE', 3], ['NC', 1]].forEach(([who, n]) => mk(who, n).forEach(x => list[x.i].shooters.push(x.s)));
  const rows = R.buildIndividualGeneral(list, 'C10', { n: 7, remaining: 2 })[0].rows;
  const by = who => rows.find(r => r.lastName === who);
  assert.strictEqual(by('QUALIFIE').status, 'ok');
  assert.strictEqual(by('PROVISOIRE').status, 'prov');   // 3 + 2 restants ≥ 4
  assert.strictEqual(by('NC').status, 'nc');             // 1 + 2 < 4
  assert.strictEqual(by('NC').rank, 'NC');
  assert.strictEqual(rows[rows.length - 1].lastName, 'NC');          // NC en bas, sans rang
  assert.ok(typeof by('QUALIFIE').rank === 'number' && typeof by('PROVISOIRE').rank === 'number');
  // fin de saison : plus rien à jouer → le provisoire devient NC
  assert.strictEqual(R.buildIndividualGeneral(list, 'C10', { n: 7, remaining: 0 })[0].rows.find(r => r.lastName === 'PROVISOIRE').status, 'nc');
});

test('catégories adultes non mixtes classées séparément ; épreuves séparées', () => {
  const list = [{ key: 'C1', shooters: [
    sh('A', 'a', 'X', 'D1', 90), sh('B', 'b', 'X', 'S2', 50), sh('C', 'c', 'X', 'S1', 95), sh('D', 'd', 'X', 'M', 60),
    sh('E', 'e', 'X', 'S1', 99, { epreuve: 'P10' })] }];
  same(R.buildIndividualGeneral(R.withEpreuve(list, 'C10'), 'C10', 6).map(c => c.cat), ['M', 'S1', 'S2', 'D1']);
  same(R.epreuvesIn(list, true), ['C10', 'P10']);
});

test('même tireur : casse / accents différents = une seule personne ; mutation : nouveau club', () => {
  const list = [{ key: 'C1', shooters: [sh('Léger', 'Élodie', 'A', 'D1', 90)] }, { key: 'C2', shooters: [sh('LEGER', 'elodie', 'B', 'D1', 95)] }];
  const g = R.buildIndividualGeneral(list, 'C10', 6);
  assert.strictEqual(g[0].rows.length, 1); assert.strictEqual(g[0].rows[0].total, 185); assert.strictEqual(g[0].rows[0].club, 'B');
});

test('concours : départage par la dernière série, puis on remonte ; égalité complète = même position', () => {
  const res = R.rankConcoursIndividual([
    sh('A', 'a', 'X', 'S1', 0, { series: [99, 98, 97] }), sh('B', 'b', 'X', 'S1', 0, { series: [98, 97, 99] }),
    sh('C', 'c', 'X', 'S1', 0, { series: [97, 98, 99] }), sh('D', 'd', 'X', 'S1', 0, { series: [97, 98, 99] })], 'C10')[0].rows;
  same(res.map(r => r.lastName), ['C', 'D', 'B', 'A']);
  same(res.map(r => r.rank), [1, 1, 3, 4]);
});

test('concours : statuts et score en attente', () => {
  const res = R.rankConcoursIndividual([
    sh('A', 'a', 'X', 'S1', 90), sh('B', 'b', 'X', 'S1', 95), sh('C', 'c', 'X', 'S1', 0),
    sh('D', 'd', 'X', 'S1', 99, { status: 'DSQ' }), sh('E', 'e', 'X', 'S1', 80, { status: 'HM' })], 'C10')[0].rows;
  same(res.map(r => r.lastName), ['B', 'A', 'E', 'C', 'D']);
  same(res.map(r => r.rank), [1, 2, 'HM', '-', 'DSQ']);
});

test('hors département : classement à part (toutes catégories), hors équipes, requis selon la vraie catégorie', () => {
  const sc = [sh('A', 'a', 'U', 'S1', 90), sh('B', 'b', 'U', 'S1', 80), sh('C', 'c', 'U', 'S1', 70),
    sh('H1', 'h', 'Z', 'S1', 99, { origin: 'hors' }), sh('H2', 'h', 'Z', 'M', 97, { origin: 'hors' })];
  const conc = R.rankConcoursIndividual(sc, 'C10');
  same(conc.map(g => g.cat), ['S1', '__HD']);                                      // HD en dernier
  same(conc[0].rows.map(r => r.lastName), ['A', 'B', 'C']);                         // pas dans la catégorie normale
  same(conc[1].rows.map(r => [r.lastName, r.rank]), [['H1', 1], ['H2', 2]]);
  assert.strictEqual(R.buildTeamsForConcours(sc, 'C10')[0].rows[0].total, 240);     // exclus des équipes
  const gen = R.buildIndividualGeneral([{ key: 'C1', shooters: sc }], 'C10', { n: 7, remaining: 6 });
  assert.strictEqual(gen[gen.length - 1].cat, '__HD');
  const hd = gen[gen.length - 1].rows;
  assert.strictEqual(hd.find(r => r.lastName === 'H1').required, 4);                // senior : 7 − 3
  assert.strictEqual(hd.find(r => r.lastName === 'H2').required, 3);                // minime : moitié de 7
  assert.ok(!gen.slice(0, -1).some(g => g.rows.some(r => r.lastName.startsWith('H'))));
});

test('équipes : 3 meilleurs du club, catégories regroupées, incomplète non classée', () => {
  const shooters = [
    sh('A', 'a', 'Club Un', 'S1', 90), sh('B', 'b', 'Club Un', 'D1', 85), sh('C', 'c', 'Club Un', 'J', 80), sh('D', 'd', 'Club Un', 'S3', 70),
    sh('E', 'e', 'Club Deux', 'S1', 99), sh('F', 'f', 'Club Deux', 'D2', 98),
    sh('G', 'g', 'Club Un', 'M', 50), sh('H', 'h', 'Club Un', 'C', 60), sh('I', 'i', 'Club Un', 'M', 40),
    sh('J', 'j', 'Club Un', 'B', 55), sh('K', 'k', 'Club Un', 'P', 45)];
  const get = k => R.buildTeamsForConcours(shooters, 'C10').find(x => x.group.key === k).rows;
  assert.strictEqual(get('ADULTES')[0].total, 255); assert.strictEqual(get('ADULTES')[0].rank, 1);
  assert.strictEqual(get('ADULTES')[1].complete, false); assert.strictEqual(get('ADULTES')[1].rank, '-');
  assert.strictEqual(get('JEUNES')[0].total, 150);
  assert.strictEqual(get('BENJAMINS')[0].complete, false);
});

test('équipes selon l\'épreuve (règlement) : 50 m sans poussins/benjamins, pistolet 25 m « adultes + cadets », pistolet 50 m aucune', () => {
  same(R.teamGroupsFor('C10').map(g => g.key), ['ADULTES', 'JEUNES', 'BENJAMINS', 'POUSSINS']);
  same(R.teamGroupsFor('C50').map(g => g.key), ['ADULTES', 'JEUNES']);
  same(R.teamGroupsFor('PPC').map(g => g.key), ['ADULTES_CADETS']);
  same(R.teamGroupsFor('P50').map(g => g.key), []);
  const sc = ['C', 'S1', 'D2'].map((c, i) => sh('N' + i, 'x', 'U', c, 80 + i, { epreuve: 'PPC' }));
  const t = R.buildTeamsForConcours(sc, 'PPC');
  assert.strictEqual(t.length, 1); assert.strictEqual(t[0].rows[0].total, 80 + 81 + 82); assert.ok(t[0].rows[0].complete);
});

test('catégories autorisées par épreuve (règlement)', () => {
  const a = R.allowedCategories;
  assert.ok(a('C10').includes('P') && a('P10').includes('B'));
  assert.ok(!a('C50').includes('P') && !a('C50').includes('B') && a('C50').includes('M'));
  assert.ok(!a('PST').includes('D3') && !a('PST').includes('M') && a('PST').includes('C'));
  same([...a('P50')].sort(), ['D1', 'J', 'S1', 'S2', 'S3']);
});

test('équipes général (cumul) : somme des totaux d\'équipe de chaque concours', () => {
  const mk = (a, b, c, club) => [sh('A' + club, 'x', club, 'S1', a), sh('B' + club, 'x', club, 'S1', b), sh('C' + club, 'x', club, 'S1', c)];
  const list = [
    { key: 'C1', shooters: [...mk(90, 80, 70, 'U'), ...mk(95, 85, 75, 'V')] },
    { key: 'C2', shooters: [...mk(100, 90, 80, 'U'), sh('Z', 'z', 'V', 'S1', 99)] }];
  const rows = R.buildTeamGeneral(list, R.buildIndividualGeneral(list, 'C10', { n: 6 }), 'C10').find(x => x.group.key === 'ADULTES').rows;
  assert.strictEqual(rows[0].club, 'U'); assert.strictEqual(rows[0].total, 240 + 270);
  assert.strictEqual(rows[1].total, 255); assert.strictEqual(rows[1].cells[1].complete, false);
});

test('équipes général (individuels) : 3 meilleurs totaux individuels du club', () => {
  setCtx(`TEAM_RULES.generalMode = 'individuels'`);
  const list = [{ key: 'C1', shooters: [sh('A', 'a', 'U', 'S1', 90), sh('B', 'b', 'U', 'S1', 80), sh('C', 'c', 'U', 'D1', 70), sh('D', 'd', 'U', 'S1', 60)] },
    { key: 'C2', shooters: [sh('A', 'a', 'U', 'S1', 100)] }];
  const rows = R.buildTeamGeneral(list, R.buildIndividualGeneral(list, 'C10', { n: 7 }), 'C10').find(x => x.group.key === 'ADULTES').rows;
  assert.strictEqual(rows[0].total, 190 + 80 + 70);
  setCtx(`TEAM_RULES.generalMode = 'cumul'`);
});

test('lastPlayedCount', () => {
  const l = [{ shooters: [sh('A', 'a', 'X', 'S1', 90)] }, { shooters: [] }, { shooters: [sh('A', 'a', 'X', 'S1', 90)] }, { shooters: [] }];
  assert.strictEqual(R.lastPlayedCount(l), 3);
});

console.log(`\n${passed} tests OK`);
