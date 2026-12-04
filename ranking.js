/* ======================================================================
   RANKING.JS — Logique de classement (aucune dépendance à Firebase ni
   au DOM : testable avec Node, voir tests/ranking.test.js).

   Données d'entrée : une liste de concours
     [{ key:"C1", name, order, config:{…}, shooters:[ {lastName, firstName,
        licence, club, category, status, score, series, mouches}, … ] }, …]
   triée par ordre croissant.
   ====================================================================== */

// ─── Utilitaires ─────────────────────────────────────────────────────────
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function stripAccents(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
function normStr(s) { return stripAccents(s).replace(/\s+/g, ' ').trim().toUpperCase(); }
function round1(n) { return Math.round(n * 10) / 10; }
function sum(arr) { return arr.reduce((a, b) => a + b, 0); }
function fmtScore(n) {
  if (n === null || n === undefined || isNaN(n)) return '-';
  return round1(n).toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 1, useGrouping: false });
}
function fmtDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso || '');
}
function displayName(s) { return `${s.lastName || ''} ${s.firstName || ''}`.trim(); }

// Identité d'un tireur d'un concours à l'autre : NOM + Prénom (sans accents,
// sans casse). Le numéro de licence n'est pas utilisé comme clé car les tireurs
// peuvent être ajoutés à la main, sans licence, d'un concours à l'autre.
function shooterKey(s) { return normStr(s.lastName) + '|' + normStr(s.firstName); }
function clubKey(club) {
  const k = normStr(club).replace(/[^A-Z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
  return (k === '' ) ? '' : k;
}

// ─── Catégories ──────────────────────────────────────────────────────────
function categoryInfo(code) { return CATEGORIES.find(c => c.code === code) || null; }

// Convertit un code brut (PG, BF, S1, D2, "Cadet"…) en code de classement
// (P, B, M, C, J, S, D). Si le code n'est pas reconnu, il est renvoyé tel quel.
function mergedCategoryCode(raw) {
  const c = normStr(raw);
  if (!c) return '';
  if (categoryInfo(c)) return c;
  const words = [['POUSSIN', 'P'], ['BENJAMIN', 'B'], ['MINIME', 'M'], ['CADET', 'C'],
                 ['JUNIOR', 'J'], ['SENIOR', 'S'], ['DAME', 'D'], ['VETERAN', 'V']];
  for (const [w, code] of words) {
    if (c.startsWith(w)) return CATEGORY_ALIASES[code] || code;
  }
  const first = c[0];
  if (CATEGORY_ALIASES[first]) return CATEGORY_ALIASES[first];
  if (categoryInfo(first)) return first;
  return c;
}
function isKnownCategory(code) { return !!categoryInfo(mergedCategoryCode(code)); }
function categoryLabel(code) {
  const m = mergedCategoryCode(code);
  const c = categoryInfo(m);
  return c ? c.label : (m ? `Autre (${m})` : 'Sans catégorie');
}
function categoryOrder(code) {
  const i = CATEGORIES.findIndex(c => c.code === mergedCategoryCode(code));
  return i < 0 ? 999 : i;
}
// Nombre de meilleurs scores retenus au classement individuel général.
function bestCountFor(code) {
  const c = categoryInfo(mergedCategoryCode(code));
  return INDIVIDUAL_RULES[c ? c.group : 'adulte'];
}

// ─── Statuts et tri d'un concours ────────────────────────────────────────
// Classe 0 : résultat valide (OK et score > 0) → classé
//        1 : HM / DNF (affiché mais non classé)
//        2 : OK sans score encore saisi (en attente)
//        3 : DNS / DSQ
function resultClass(s) {
  const st = s.status || 'OK';
  const score = Number(s.score) || 0;
  if (st === 'OK') return score > 0 ? 0 : 2;
  if (st === 'HM' || st === 'DNF') return 1;
  return 3;
}
function isValidResult(s) { return resultClass(s) === 0; }

// Tri d'un concours (une catégorie) : score, puis mouches, puis dernières séries.
function compareShooters(a, b) {
  const ca = resultClass(a), cb = resultClass(b);
  if (ca !== cb) return ca - cb;
  const sa = Number(a.score) || 0, sb = Number(b.score) || 0;
  if (sb !== sa) return sb - sa;
  const ma = Number(a.mouches) || 0, mb = Number(b.mouches) || 0;
  if (mb !== ma) return mb - ma;
  const serA = a.series || [], serB = b.series || [];
  for (let k = Math.max(serA.length, serB.length) - 1; k >= 0; k--) {
    const va = serA[k] || 0, vb = serB[k] || 0;
    if (vb !== va) return vb - va;
  }
  return 0;
}

// Attribue les rangs (ex æquo = même rang) à une liste, selon un comparateur
// « de fond » (cmpCore). isRanked(r) = false → rang '-'.
function rankWithTies(sortedRows, isRanked, cmpCore) {
  let pos = 0, prev = null, prevRank = 0;
  return sortedRows.map(r => {
    if (!isRanked(r)) return { ...r, rank: '-' };
    pos++;
    const rank = (prev && cmpCore(prev, r) === 0) ? prevRank : pos;
    prev = r; prevRank = rank;
    return { ...r, rank };
  });
}

// Classement individuel d'UN concours : [{ cat, label, rows:[{…shooter, rank}] }]
// Rang = nombre, ou le statut (HM, DNF, DSQ, DNS), ou '-' si score pas encore saisi.
function rankConcoursIndividual(shooters) {
  const byCat = {};
  (shooters || []).forEach(s => {
    const cat = mergedCategoryCode(s.category);
    (byCat[cat] = byCat[cat] || []).push(s);
  });
  return Object.keys(byCat)
    .sort((a, b) => categoryOrder(a) - categoryOrder(b) || a.localeCompare(b))
    .map(cat => {
      const sorted = [...byCat[cat]].sort((a, b) =>
        compareShooters(a, b) || displayName(a).localeCompare(displayName(b), 'fr'));
      const rows = rankWithTies(sorted, s => resultClass(s) === 0, compareShooters)
        .map(r => ({ ...r, rank: r.rank === '-' ? (r.status && r.status !== 'OK' ? r.status : '-') : r.rank }));
      return { cat, label: categoryLabel(cat), rows };
    });
}

// ─── Classement individuel GÉNÉRAL (4 meilleurs adultes / 3 meilleurs jeunes) ─
// Retourne [{ cat, label, bestCount, rows:[{ key, lastName, firstName, club,
//   licence, category, scores:[n|null…], counted:[bool…], nb, total, rank }] }]
function buildIndividualGeneral(concoursList) {
  const n = concoursList.length;
  const people = new Map();
  concoursList.forEach((c, i) => {
    (c.shooters || []).forEach(s => {
      if (!isValidResult(s)) return;
      const k = shooterKey(s);
      if (k === '|') return;
      let p = people.get(k);
      if (!p) { p = { key: k, scores: Array(n).fill(null) }; people.set(k, p); }
      const sc = Number(s.score);
      if (p.scores[i] === null || sc > p.scores[i]) p.scores[i] = sc;
      // Les infos les plus récentes l'emportent (club, catégorie, licence).
      p.lastName = s.lastName; p.firstName = s.firstName;
      if (s.club && s.club !== '-') p.club = s.club;
      if (s.licence) p.licence = s.licence;
      p.category = mergedCategoryCode(s.category);
    });
  });

  const byCat = {};
  people.forEach(p => {
    const bc = bestCountFor(p.category);
    const ranked = p.scores.map((v, i) => ({ v, i })).filter(x => x.v !== null)
      .sort((a, b) => b.v - a.v || a.i - b.i);
    const counted = Array(n).fill(false);
    ranked.slice(0, bc).forEach(x => { counted[x.i] = true; });
    const row = {
      key: p.key, lastName: p.lastName, firstName: p.firstName, club: p.club || '-',
      licence: p.licence || '', category: p.category,
      scores: p.scores, counted, nb: ranked.length,
      total: round1(sum(ranked.slice(0, bc).map(x => x.v))),
      sortedDesc: ranked.map(x => x.v)
    };
    (byCat[p.category] = byCat[p.category] || []).push(row);
  });

  const cmpCore = (a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    const m = Math.max(a.sortedDesc.length, b.sortedDesc.length);
    for (let k = 0; k < m; k++) {
      const va = a.sortedDesc[k] || 0, vb = b.sortedDesc[k] || 0;
      if (vb !== va) return vb - va;
    }
    return 0;
  };
  return Object.keys(byCat)
    .sort((a, b) => categoryOrder(a) - categoryOrder(b) || a.localeCompare(b))
    .map(cat => {
      const sorted = byCat[cat].sort((a, b) => cmpCore(a, b) ||
        displayName(a).localeCompare(displayName(b), 'fr'));
      return { cat, label: categoryLabel(cat), bestCount: bestCountFor(cat),
               rows: rankWithTies(sorted, () => true, cmpCore) };
    });
}

// ─── Équipes de clubs ────────────────────────────────────────────────────
// byClub : Map clubKey → { club, members:[{ name, score }] }
function makeTeamRows(byClub) {
  const size = TEAM_RULES.size;
  const rows = [...byClub.values()].map(e => {
    const members = [...e.members].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, 'fr'));
    const kept = members.slice(0, size);
    const complete = kept.length >= size;
    return {
      club: e.club, clubKey: e.clubKey, members: kept, count: members.length,
      complete, counts: complete || !TEAM_RULES.requireComplete,
      total: round1(sum(kept.map(m => m.score)))
    };
  });
  return sortTeamRows(rows);
}
function teamCore(a, b) {
  if (a.counts !== b.counts) return a.counts ? -1 : 1;
  if (b.total !== a.total) return b.total - a.total;
  const ba = a.members && a.members[0] ? a.members[0].score : 0;
  const bb = b.members && b.members[0] ? b.members[0].score : 0;
  return bb - ba;
}
function sortTeamRows(rows) {
  const sorted = [...rows].sort((a, b) => teamCore(a, b) || a.club.localeCompare(b.club, 'fr'));
  return rankWithTies(sorted, r => r.counts, teamCore);
}
function addToClub(map, club, member) {
  const ck = clubKey(club);
  if (!ck) return;
  let e = map.get(ck);
  if (!e) { e = { clubKey: ck, club, members: [] }; map.set(ck, e); }
  e.members.push(member);
}

// Équipes d'UN concours : [{ group, rows:[{ club, members, count, complete, counts, total, rank }] }]
function buildTeamsForConcours(shooters) {
  return TEAM_GROUPS.map(g => {
    const byClub = new Map();
    (shooters || []).forEach(s => {
      if (!isValidResult(s)) return;
      if (!g.categories.includes(mergedCategoryCode(s.category))) return;
      addToClub(byClub, s.club, { name: displayName(s), score: Number(s.score) });
    });
    return { group: g, rows: makeTeamRows(byClub) };
  });
}

// Équipes, classement GÉNÉRAL. Deux modes (TEAM_RULES.generalMode) :
//  "cumul"       → { group, mode, rows:[{ club, cells:[{total,complete,counts,count}|null…], total, counts, rank }] }
//  "individuels" → { group, mode, rows:[{ club, members:[{name,score}], total, … }] }
function buildTeamGeneral(concoursList, indGeneral) {
  const n = concoursList.length;
  if (TEAM_RULES.generalMode === 'individuels') {
    return TEAM_GROUPS.map(g => {
      const byClub = new Map();
      (indGeneral || []).filter(c => g.categories.includes(c.cat)).forEach(c =>
        c.rows.forEach(r => addToClub(byClub, r.club, { name: displayName(r), score: r.total })));
      return { group: g, mode: 'individuels', rows: makeTeamRows(byClub) };
    });
  }
  const perConcours = concoursList.map(c => buildTeamsForConcours(c.shooters));
  return TEAM_GROUPS.map((g, gi) => {
    const clubs = new Map();
    perConcours.forEach((res, i) => {
      res[gi].rows.forEach(r => {
        let e = clubs.get(r.clubKey);
        if (!e) { e = { club: r.club, clubKey: r.clubKey, cells: Array(n).fill(null) }; clubs.set(r.clubKey, e); }
        e.club = r.club;
        e.cells[i] = { total: r.total, complete: r.complete, counts: r.counts, count: r.count };
      });
    });
    const rows = [...clubs.values()].map(e => {
      const kept = e.cells.filter(c => c && c.counts);
      return { ...e, nbCounted: kept.length, total: round1(sum(kept.map(c => c.total))), counts: kept.length > 0 };
    });
    return { group: g, mode: 'cumul', rows: sortTeamRows(rows) };
  });
}

// Nombre de concours « disputés » = rang du dernier concours ayant au moins un résultat valide.
function lastPlayedCount(concoursList) {
  let last = 0;
  concoursList.forEach((c, i) => { if ((c.shooters || []).some(isValidResult)) last = i + 1; });
  return last;
}

if (typeof module !== 'undefined') {
  module.exports = { esc, normStr, round1, fmtScore, fmtDate, displayName, shooterKey, clubKey,
    mergedCategoryCode, isKnownCategory, categoryLabel, categoryOrder, bestCountFor, resultClass,
    isValidResult, compareShooters, rankConcoursIndividual, buildIndividualGeneral,
    buildTeamsForConcours, buildTeamGeneral, lastPlayedCount };
}
