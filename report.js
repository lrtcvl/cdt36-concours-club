/* ======================================================================
   REPORT.JS — Construit les « documents » (classements) à partir des
   résultats, les affiche en HTML et les exporte en PDF.
   Un document = { title, subtitle, legend:[…], fileName, sections:[…] }
   Une section = { epreuve, epreuveLabel, part, title, columns:[{label, align, w}], rows:[[cell…]], note }
   Une cellule = texte, ou { t:texte, s:'dim'|'counted'|'total'|'rank' }.
   Le MÊME document sert à l'écran et au PDF : ce que l'on voit est ce
   que l'on envoie.
   Dépend de : config.js, ranking.js (+ jsPDF / autoTable pour le PDF).
   ====================================================================== */

const PART_INDIV = 'Classement individuel';
const PART_TEAM = 'Classement par équipes de clubs';

function concoursLabel(c) { return (c.config && c.config.name) || c.key; }

function concoursLegend(concoursList) {
  return concoursList.map(c => {
    const cfg = c.config || {};
    const bits = [fmtDateRange(cfg), cfg.location, cfg.club ? `(${cfg.club})` : ''].filter(Boolean);
    return `${c.key} : ${bits.length ? bits.join(' - ') : concoursLabel(c)}`;
  });
}

function teamMembersText(members, fmt) {
  return members.map(m => `${m.name} (${fmt(m.score)})`).join('\n');
}

function bestWord(x) { return x === 1 ? '1 meilleur score' : `${x} meilleurs scores`; }

const RANK_COL = { label: 'Rang', align: 'center', w: 12 };

// ─── Document « classement général » ─────────────────────────────────────
// fullList : tous les concours de la saison ; upto : nombre de concours pris en compte (colonnes).
// Pour chaque épreuve : n = nombre de concours de la DISCIPLINE dans la saison (Coupe incluse) ;
// les x meilleurs scores sont retenus et x participations sont requises (voir config.js).
function buildGeneralDoc(seasonLabel, fullList, upto) {
  const nSeason = fullList.length;
  const count = upto == null ? nSeason : upto;
  const list = fullList.slice(0, count);
  const n = list.length;
  const last = n ? list[n - 1].key : '';
  const heads = list.map(c => ({ label: c.key, align: 'right', w: 12 }));
  const sections = [];

  epreuvesIn(list, true).forEach(ep => {
    const eList = withEpreuve(list, ep);
    const fmt = fmtFor(ep), el = epreuveLabel(ep);
    const nDisc = disciplineCount(fullList, ep);
    const ind = buildIndividualGeneral(eList, ep, { n: nDisc, remaining: disciplineRemaining(fullList, ep, count) });
    const hasNc = ind.some(c => c.rows.some(r => r.status === 'nc'));

    ind.forEach(c => {
      const isHD = c.cat === '__HD';
      sections.push({
        epreuve: ep, epreuveLabel: el, part: PART_INDIV,
        title: isHD ? c.label : `${c.label} - total des ${bestWord(c.bestCount)}`,
        columns: [RANK_COL, { label: 'Nom Prénom' }, { label: 'Club' }, ...heads,
          { label: 'Part.', align: 'center', w: 13 }, { label: isHD ? 'Total' : `Total (${c.bestCount})`, align: 'right', w: 22 }],
        rows: c.rows.map(r => [
          { t: r.rank, s: 'rank' }, displayName(r) + (isHD ? ` (${r.category})` : ''), r.club,
          ...r.scores.map((v, i) => v === null ? { t: '-', s: 'dim' } : { t: fmt(v), s: r.counted[i] ? 'counted' : 'dim' }),
          { t: `${r.nb}/${r.required}`, s: r.status === 'ok' ? '' : 'dim' },
          { t: fmt(r.total), s: r.status === 'nc' ? 'dim' : 'total' }
        ]),
        note: (isHD
          ? 'Tireurs hors département : classés à part, selon le nombre de concours requis pour leur catégorie. '
          : `${nDisc} concours de la discipline dans la saison (Coupe de l'Indre incluse) : ${c.bestCount} participation${c.bestCount > 1 ? 's' : ''} requise${c.bestCount > 1 ? 's' : ''} pour être classé ; ` +
            `${c.bestCount === 1 ? 'le meilleur score est retenu' : 'les ' + c.bestCount + ' meilleurs scores sont retenus'} (en gras), les autres sont grisés. `) +
          'Part. = participations / requises' + (hasNc ? ' ; NC = non classé (nombre de concours requis plus atteignable).' : '. Classement provisoire tant que le nombre requis n\'est pas atteint.')
      });
    });

    buildTeamGeneral(eList, ind, ep).forEach(t => {
      if (!t.rows.length) return;
      const size = TEAM_RULES.size;
      const incompleteNote = TEAM_RULES.requireComplete
        ? ` Une équipe doit compter au moins ${size} tireurs ; une équipe incomplète n'est pas classée.` : '';
      if (t.mode === 'cumul') {
        sections.push({
          epreuve: ep, epreuveLabel: el, part: PART_TEAM, title: t.group.label,
          columns: [RANK_COL, { label: 'Club' }, ...heads, { label: 'Total', align: 'right', w: 22 }],
          rows: t.rows.map(r => [
            { t: r.rank, s: 'rank' }, r.club,
            ...r.cells.map(c => !c ? { t: '-', s: 'dim' }
              : (c.counts ? { t: fmt(c.total), s: 'counted' } : { t: fmt(c.total) + '*', s: 'dim' })),
            { t: r.counts ? fmt(r.total) : '-', s: 'total' }
          ]),
          note: `Par concours : total des ${size} meilleurs scores du club dans ce groupe ; le général est la somme de ces totaux.` +
            (TEAM_RULES.requireComplete ? ` * = équipe incomplète (moins de ${size} tireurs), non comptabilisée.` : '')
        });
      } else {
        sections.push({
          epreuve: ep, epreuveLabel: el, part: PART_TEAM, title: t.group.label,
          columns: [RANK_COL, { label: 'Club' }, { label: 'Tireurs retenus' }, { label: 'Total', align: 'right', w: 22 }],
          rows: t.rows.map(r => [{ t: r.rank, s: 'rank' }, r.club, teamMembersText(r.members, fmt),
            { t: r.counts ? fmt(r.total) : '-', s: 'total' }]),
          note: `Total des ${size} meilleurs tireurs du club d'après le classement général individuel.` + incompleteNote
        });
      }
    });
  });

  return {
    title: n ? `Classement général après le concours ${last.replace(/^C/, 'n°')}` : 'Classement général',
    subtitle: seasonLabel,
    legend: concoursLegend(list),
    fileName: `${CONFIG.shortName}_Classement_general_apres_${last || 'C0'}_${seasonLabel}`,
    sections
  };
}

// ─── Document « résultats d'un concours » (détail des séries) ────────────
function buildConcoursDoc(seasonLabel, c) {
  const shooters = c.shooters || [];
  const sections = [];

  epreuvesIn([c], false).forEach(ep => {
    const eShooters = filterEpreuve(shooters, ep);
    const fmt = fmtFor(ep), el = epreuveLabel(ep);

    rankConcoursIndividual(eShooters, ep).forEach(g => {
      const isHD = g.cat === '__HD';
      const serCols = Array.from({ length: g.nbSeries }, (_, i) => ({ label: 'S' + (i + 1), align: 'right', w: 14 }));
      sections.push({
        epreuve: ep, epreuveLabel: el, part: PART_INDIV, title: g.label,
        columns: [RANK_COL, { label: 'Nom Prénom' }, { label: 'Club' }, ...serCols,
          { label: 'Total', align: 'right', w: 20 }],
        rows: g.rows.map(r => {
          const show = resultClass(r) <= 1;   // OK ou HM/DNF : on affiche les séries
          return [
            { t: r.rank, s: 'rank' }, displayName(r) + (isHD ? ` (${r.category})` : ''), r.club || '-',
            ...serCols.map((_, i) => ({ t: show && r.seriesList[i] > 0 ? fmt(r.seriesList[i]) : '-', s: show && r.seriesList[i] > 0 ? '' : 'dim' })),
            { t: show && r.total > 0 ? fmt(r.total) : '-', s: 'total' }
          ];
        }),
        note: (isHD ? 'Tireurs hors département : classés à part, toutes catégories confondues. ' : '') +
          'Départage : dernière série, puis séries précédentes ; à égalité complète, même position.'
      });
    });

    buildTeamsForConcours(eShooters, ep).forEach(t => {
      if (!t.rows.length) return;
      sections.push({
        epreuve: ep, epreuveLabel: el, part: PART_TEAM, title: t.group.label,
        columns: [RANK_COL, { label: 'Club' }, { label: 'Tireurs retenus' }, { label: 'Total', align: 'right', w: 22 }],
        rows: t.rows.map(r => [{ t: r.rank, s: 'rank' },
          r.club + (r.counts ? '' : ' (incomplète)'), teamMembersText(r.members, fmt),
          { t: r.counts ? fmt(r.total) : fmt(r.total) + '*', s: r.counts ? 'total' : 'dim' }]),
        note: `Équipe = les ${TEAM_RULES.size} meilleurs scores du club dans ce groupe.` +
          (TEAM_RULES.requireComplete ? ` * = équipe incomplète (moins de ${TEAM_RULES.size} tireurs), non classée.` : '')
      });
    });
  });

  const cfg = c.config || {};
  return {
    title: `${concoursLabel(c)} - Résultats`,
    subtitle: [seasonLabel, fmtDateRange(cfg), cfg.location, cfg.club ? `Club : ${cfg.club}` : ''].filter(Boolean).join(' - '),
    legend: [],
    fileName: `${CONFIG.shortName}_Resultats_${c.key}_${seasonLabel}`,
    sections
  };
}

// Garde les sections d'une épreuve (et/ou d'une partie). La copie renvoyée garde le nom de fichier adapté.
function filterDoc(doc, opts) {
  opts = opts || {};
  const sections = doc.sections.filter(s =>
    (opts.epreuve === undefined || opts.epreuve === null || opts.epreuve === '__all' || s.epreuve === opts.epreuve) &&
    (!opts.part || s.part === opts.part));
  const suffix = (opts.epreuve && opts.epreuve !== '__all') ? '_' + opts.epreuve : '';
  return { ...doc, sections, fileName: doc.fileName + suffix };
}
function epreuvesOfDoc(doc) {
  const seen = new Map();
  doc.sections.forEach(s => { if (!seen.has(s.epreuve)) seen.set(s.epreuve, s.epreuveLabel); });
  return [...seen].map(([code, label]) => ({ code, label }));
}

// ─── Rendu HTML ──────────────────────────────────────────────────────────
function cellParts(c) {
  if (c !== null && typeof c === 'object') return { t: c.t == null ? '' : String(c.t), s: c.s || '' };
  return { t: c == null ? '' : String(c), s: '' };
}

function docToHtml(doc) {
  let html = '';
  if (doc.legend && doc.legend.length) {
    html += `<div class="card legend no-print-break"><b>Concours :</b> ${doc.legend.map(esc).join(' &nbsp;·&nbsp; ')}</div>`;
  }
  if (!doc.sections.length) return html + '<div class="no-data">Aucun résultat pour le moment.</div>';
  let lastEp = null, lastPart = null;
  doc.sections.forEach(s => {
    if (s.epreuve !== lastEp) { html += `<h2 class="ep-title">${esc(s.epreuveLabel)}</h2>`; lastEp = s.epreuve; lastPart = null; }
    if (s.part !== lastPart) { html += `<h3 class="part-title">${esc(s.part)}</h3>`; lastPart = s.part; }
    html += `<div class="card section"><h4>${esc(s.title)}</h4><div class="table-scroll"><table class="rtable"><thead><tr>` +
      s.columns.map(c => `<th class="a-${c.align || 'left'}">${esc(c.label)}</th>`).join('') + '</tr></thead><tbody>' +
      s.rows.map(r => '<tr>' + r.map((cell, i) => {
        const { t, s: st } = cellParts(cell);
        return `<td class="a-${s.columns[i].align || 'left'} ${st ? 'c-' + st : ''}">${esc(t).replace(/\n/g, '<br>')}</td>`;
      }).join('') + '</tr>').join('') +
      '</tbody></table></div>' +
      (s.note ? `<p class="note">${esc(s.note)}</p>` : '') + '</div>';
  });
  return html;
}

// ─── Export PDF (jsPDF + jspdf-autotable) ────────────────────────────────
// jsPDF utilise les polices standard (Latin-1) : on remplace les caractères hors Latin-1.
function pdfText(s) {
  return String(s == null ? '' : s)
    .replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-').replace(/\u2026/g, '...')
    .replace(/[\u00A0\u202F\u2009]/g, ' ');
}

function loadImageDataUrl(src) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      try {
        const cv = document.createElement('canvas');
        const max = 300, k = Math.min(1, max / Math.max(img.width, img.height));
        cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        resolve({ data: cv.toDataURL('image/png'), w: cv.width, h: cv.height });
      } catch (e) { resolve(null); }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function hexToRgb(hex, fallback) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  return m ? [0, 2, 4].map(i => parseInt(m[1].substr(i, 2), 16)) : fallback;
}
function pdfColors() {
  const t = CONFIG.theme || {};
  return { blue: hexToRgb(t.primary, [66, 131, 211]), dark: hexToRgb(t.dark, [4, 34, 71]) };
}

function cellToPdf(cell, align) {
  const { t, s } = cellParts(cell);
  const styles = { halign: align || 'left' };
  if (s === 'counted') styles.fontStyle = 'bold';
  if (s === 'dim') styles.textColor = [150, 150, 150];
  if (s === 'total') { styles.fontStyle = 'bold'; styles.fillColor = [238, 242, 255]; }
  if (s === 'rank') { styles.fontStyle = 'bold'; styles.halign = 'center'; }
  return { content: pdfText(t), styles };
}

async function exportDocPdf(doc, logoSrc) {
  if (!window.jspdf) { alert("La bibliothèque PDF n'a pas pu être chargée (connexion ?)."); return; }
  const { blue, dark } = pdfColors();
  const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const W = pdf.internal.pageSize.getWidth(), H = pdf.internal.pageSize.getHeight(), M = 12;
  const logo = await loadImageDataUrl(logoSrc || CONFIG.logo);

  // En-tête
  pdf.setFillColor(...blue); pdf.rect(0, 0, W, 28, 'F');
  let tx = M;
  if (logo) { const h = 22, w = h * logo.w / logo.h; pdf.addImage(logo.data, 'PNG', M, 3, w, h); tx = M + w + 5; }
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.text(pdfText(CONFIG.orgName), tx, 9);
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(15); pdf.text(pdfText(CONFIG.challengeName), tx, 17);
  pdf.setFontSize(10); pdf.text(pdfText(doc.title), tx, 23.5);

  let y = 35;
  pdf.setTextColor(60, 60, 60); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10);
  pdf.text(pdfText(doc.subtitle || ''), M, y, { maxWidth: W - 2 * M - 30 });
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(7.5); pdf.setTextColor(120, 120, 120);
  pdf.text('Edité le ' + new Date().toLocaleDateString('fr-FR'), W - M, y, { align: 'right' });
  y += 5;
  (doc.legend || []).forEach(l => { pdf.text(pdfText(l), M, y); y += 3.8; });
  y += 3;

  let lastEp = null, lastPart = null;
  doc.sections.forEach(s => {
    if (s.epreuve !== lastEp) {
      if (lastEp !== null || y > H - 50) { pdf.addPage(); y = 16; }
      pdf.setFillColor(...dark); pdf.rect(M, y - 5, W - 2 * M, 8, 'F');
      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(12); pdf.setTextColor(255, 255, 255);
      pdf.text(pdfText(s.epreuveLabel.toUpperCase()), M + 3, y + 0.8); y += 9;
      lastEp = s.epreuve; lastPart = null;
    }
    if (s.part !== lastPart) {
      if (y > H - 50) { pdf.addPage(); y = 16; }
      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10.5); pdf.setTextColor(...dark);
      pdf.text(pdfText(s.part.toUpperCase()), M, y); y += 5;
      lastPart = s.part;
    } else if (y > H - 45) { pdf.addPage(); y = 16; }

    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10); pdf.setTextColor(...blue);
    pdf.text(pdfText(s.title), M, y); y += 2;

    const columnStyles = {};
    s.columns.forEach((c, i) => { if (c.w) columnStyles[i] = { cellWidth: c.w }; });
    pdf.autoTable({
      startY: y, margin: { left: M, right: M, top: 16, bottom: 14 }, theme: 'grid',
      head: [s.columns.map(c => ({ content: pdfText(c.label), styles: { halign: c.align || 'left' } }))],
      body: s.rows.map(r => r.map((cell, i) => cellToPdf(cell, s.columns[i].align))),
      styles: { fontSize: 8, cellPadding: 1.4, lineColor: [210, 218, 228], lineWidth: 0.1, textColor: [20, 30, 50] },
      headStyles: { fillColor: blue, textColor: 255, fontSize: 7.5 },
      alternateRowStyles: { fillColor: [248, 250, 253] },
      columnStyles
    });
    y = pdf.lastAutoTable.finalY + 2;
    if (s.note) {
      pdf.setFont('helvetica', 'italic'); pdf.setFontSize(7); pdf.setTextColor(120, 120, 120);
      const lines = pdf.splitTextToSize(pdfText(s.note), W - 2 * M);
      pdf.text(lines, M, y + 2.5); y += 2.5 + lines.length * 3;
    }
    y += 6;
  });

  const pages = pdf.internal.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    pdf.setPage(i);
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(7.5); pdf.setTextColor(140, 140, 140);
    pdf.text(pdfText(`${CONFIG.orgName} - ${doc.title}`), M, H - 6);
    pdf.text(`Page ${i} / ${pages}`, W - M, H - 6, { align: 'right' });
  }
  pdf.save(pdfText(doc.fileName).replace(/[^A-Za-z0-9._-]+/g, '_') + '.pdf');
}

if (typeof module !== 'undefined') {
  module.exports = { buildGeneralDoc, buildConcoursDoc, filterDoc, epreuvesOfDoc, docToHtml, exportDocPdf, pdfText };
}
