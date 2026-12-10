// Draws the invented demo job: public/demo/demo-job.pdf (2 pages) and public/demo/demo-job.json.
// Everything here is made up. Box positions in the JSON come from the same numbers
// used to draw the door tags, so the boxes always sit on the tags.
//
// Usage: node scripts/make-demo-pdf.mjs
import { writeFileSync, mkdirSync } from 'node:fs';

const W = 1224; // 17 x 11 inch sheet, in PDF points
const H = 792;

// ---------- tiny PDF writer (Helvetica, lines, rectangles, text) ----------
function esc(s) {
  return s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}
class Page {
  constructor() {
    this.ops = [];
  }
  // All inputs use a TOP-LEFT origin, like PyMuPDF and the result file.
  rect(x, y, w, h, width = 1, fill = null) {
    if (fill) this.ops.push(`${fill} rg ${x} ${H - y - h} ${w} ${h} re f 0 g`);
    this.ops.push(`${width} w ${x} ${H - y - h} ${w} ${h} re S`);
  }
  line(x1, y1, x2, y2, width = 1) {
    this.ops.push(`${width} w ${x1} ${H - y1} m ${x2} ${H - y2} l S`);
  }
  text(x, y, s, size = 10, bold = false) {
    // y is the text baseline, measured from the top.
    this.ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${x} ${H - y} Td (${esc(s)}) Tj ET`);
  }
}
function buildPdf(pages) {
  const objs = [];
  const add = (s) => {
    objs.push(s);
    return objs.length;
  };
  const catalog = add('');
  const pagesObj = add('');
  const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const kids = [];
  for (const p of pages) {
    const stream = p.ops.join('\n');
    const content = add(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`);
    kids.push(
      add(
        `<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${content} 0 R >>`,
      ),
    );
  }
  objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`;
  objs[pagesObj - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  let out = '%PDF-1.4\n';
  const offsets = [];
  objs.forEach((o, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) out += `${String(off).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

// Helvetica Bold is about 0.6 em wide for these tags. The tag box is drawn around the text,
// and that drawn box is what the result file points at.
function doorTag(page, cx, cy, tag) {
  const size = 9;
  const w = tag.length * size * 0.62 + 8;
  const h = size + 6;
  const x = cx - w / 2;
  const y = cy - h / 2;
  page.rect(x, y, w, h, 0.8);
  page.text(x + 4, y + h - 4, tag, size, true);
  return [round(x), round(y), round(x + w), round(y + h)];
}
const round = (n) => Math.round(n * 10) / 10;

function titleBlock(page, sheet, title) {
  page.rect(20, 20, W - 40, H - 40, 2);
  page.rect(W - 260, H - 120, 240, 100, 1.5);
  page.text(W - 250, H - 96, 'DEMO TOWER', 16, true);
  page.text(W - 250, H - 78, 'Invented sample job for training', 8);
  page.text(W - 250, H - 58, title, 10);
  page.text(W - 250, H - 32, `SHEET ${sheet}`, 14, true);
  page.text(40, H - 32, 'SAMPLE ONLY. NOT A REAL PROJECT.', 9);
}

// ---------- page 1: floor plan ----------
const plan = new Page();
titleBlock(plan, 'A-201', 'Level 2 floor plan');
plan.text(40, 60, 'LEVEL 2 FLOOR PLAN', 16, true);
// Corridor
plan.rect(80, 340, 860, 90, 2);
plan.text(460, 390, 'CORRIDOR 200', 10);
// Rooms above and below the corridor
const roomsTop = [
  ['STAIR 1', 80, 120, 160],
  ['SUITE 201', 240, 120, 220],
  ['SUITE 202', 460, 120, 220],
  ['ELEC 203', 680, 120, 110],
  ['GARBAGE 204', 790, 120, 150],
];
for (const [name, x, y, w] of roomsTop) {
  plan.rect(x, y, w, 220, 2);
  plan.text(x + 12, y + 30, name, 10, true);
}
const roomsBottom = [
  ['AMENITY 205', 80, 430, 300],
  ['WASHROOM 206', 380, 430, 140],
  ['SUITE 207', 520, 430, 240],
  ['STAIR 2', 760, 430, 180],
];
for (const [name, x, y, w] of roomsBottom) {
  plan.rect(x, y, w, 200, 2);
  plan.text(x + 12, y + 190, name, 10, true);
}
// Doors: a gap line in the wall and a tag next to it.
const planTags = {};
const planDoors = [
  ['D200A', 160, 340],
  ['D201', 330, 340],
  ['D202', 560, 340],
  ['D203', 735, 340],
  ['D204', 860, 340],
  ['D205', 230, 430],
  ['D206', 450, 430],
  ['D207', 640, 430],
  ['D208', 850, 430],
];
for (const [tag, x, wallY] of planDoors) {
  plan.line(x - 18, wallY, x + 18, wallY, 4);
  const above = wallY === 340;
  planTags[tag] = doorTag(plan, x + 38, wallY + (above ? -16 : 16), tag);
}
// An extra tag in the amenity room that has no schedule row (used by a flag).
planTags.D209 = doorTag(plan, 300, 560, 'D209');
plan.line(80, 520, 116, 520, 4);
// Legend
plan.text(980, 140, 'LEGEND', 10, true);
plan.rect(980, 150, 40, 15, 0.8);
plan.text(1028, 162, 'Door tag', 9);

// ---------- page 2: door schedule ----------
const sched = new Page();
titleBlock(sched, 'A-601', 'Door schedule');
sched.text(40, 60, 'DOOR SCHEDULE', 16, true);
const cols = [
  ['DOOR', 80],
  ['ROOM', 160],
  ['SIZE', 300],
  ['TYPE', 420],
  ['FRAME', 500],
  ['RATING', 590],
  ['HW SET', 680],
  ['REMARKS', 760],
];
const top = 90;
const rowH = 26;
sched.rect(70, top, 900, rowH, 1.2, '0.9 0.9 0.9');
for (const [label, x] of cols) sched.text(x, top + 18, label, 9, true);
const rows = [
  ['D200A', 'STAIR 1', "3'-0\" x 7'-0\"", 'HM', 'PSF', '90 MIN', 'HW-1', ''],
  ['D201', 'SUITE 201', "3'-0\" x 7'-0\"", 'WD', 'PSF', '20 MIN', 'HW-2', ''],
  ['D202', 'SUITE 202', "3'-0\" x 7'-0\"", 'WD', 'PSF', '20 MIN', 'HW-2', ''],
  ['D203', 'ELEC 203', "3'-0\" x 7'-0\"", 'HM', 'PSF', '', 'HW-3', 'RATING TBC'],
  ['D204', 'GARBAGE 204', "3'-6\" x 7'-0\"", 'HM', 'PSF', '45 MIN', 'HW-3', ''],
  ['D205', 'AMENITY 205', "6'-0\" x 7'-0\"", 'AL/GL', 'BY STOREFRONT', '', 'HW-4', 'SEE SPEC'],
  ['D206', 'WASHROOM 206', "3'-0\" x 7'-0\"", 'WD', 'PSF', '', 'HW-5', ''],
  ['D207', 'SUITE 207', "3'-0\" x 7'-0\"", 'WD', 'PSF', '20 MIN', 'HW-2', ''],
  ['D208', 'STAIR 2', "3'-0\" x 7'-0\"", 'HM', 'PSF', '90 MIN', 'HW-1', ''],
];
const schedTags = {};
rows.forEach((r, i) => {
  const y = top + rowH * (i + 1);
  sched.rect(70, y, 900, rowH, 0.6);
  r.forEach((v, c) => {
    if (c === 0) return;
    if (v) sched.text(cols[c][1], y + 17, v, 9);
  });
  // The door number cell is drawn as a tag so the box lands on it.
  schedTags[r[0]] = doorTag(sched, cols[0][1] + 22, y + rowH / 2, r[0]);
});
sched.text(80, top + rowH * (rows.length + 1) + 30, 'HARDWARE SETS', 12, true);
const hw = [
  'HW-1  Stair: 3 hinges, panic device, closer, sweep',
  'HW-2  Suite: 3 hinges, entry lockset, closer, viewer',
  'HW-3  Service: 3 hinges, storeroom lockset, closer',
  'HW-4  Amenity pair: by storefront supplier',
  'HW-5  Washroom: 3 hinges, privacy set, closer',
];
hw.forEach((t, i) => sched.text(80, top + rowH * (rows.length + 1) + 52 + i * 16, t, 9));

mkdirSync('public/demo', { recursive: true });
writeFileSync('public/demo/demo-job.pdf', buildPdf([plan, sched]));

// ---------- the result file ----------
const DOC = 'demo-drawings';
const p1 = (tag, label = `door tag ${tag}`) => ({ document_id: DOC, page: 1, sheet_number: 'A-201', bbox: planTags[tag], label });
const p2 = (tag) => ({ document_id: DOC, page: 2, sheet_number: 'A-601', bbox: schedTags[tag], label: `A-601 row ${tag}` });

const flags = [
  {
    id: 'F001', number: 1, scope: 'common_frames_doors', category: 'missing_info', severity: 'high', status: 'open',
    title: 'Door tag D209 on plan has no schedule row',
    detail: 'Door tag D209 (Amenity 205) is on plan A-201 but not in the door schedule on A-601. Not counted. Possible add of 1 opening.',
    suggested_rfi: 'Please issue schedule data for door D209 (size, material, rating and hardware).',
    openings: ['D209'], locations: [p1('D209')], source_agent: 'demo-frames-doors',
  },
  {
    id: 'F002', number: 2, scope: 'common_frames_doors', category: 'missing_info', severity: 'medium', status: 'open',
    title: 'Fire rating blank for D203',
    detail: 'Electrical room door D203 has no rating in the schedule. Remarks say rating to be confirmed. Carried as 45 min for now.',
    suggested_rfi: 'Please confirm the fire rating for door D203 (Elec 203).',
    openings: ['D203'], locations: [p2('D203'), p1('D203')], source_agent: 'demo-frames-doors',
  },
  {
    id: 'F003', number: 3, scope: 'common_hardware', category: 'scope_question', severity: 'high', status: 'open',
    title: 'Amenity pair D205 hardware by storefront supplier?',
    detail: 'Schedule says frame by storefront and HW-4 by storefront supplier. Not carried. Confirm who supplies the hardware.',
    suggested_rfi: 'Please confirm that hardware for D205 is supplied by the storefront trade.',
    openings: ['D205'], locations: [p1('D205'), p2('D205')], source_agent: 'demo-hardware',
  },
  {
    id: 'F004', number: 4, scope: 'suite_entry_hardware', category: 'code_requirement', severity: 'medium', status: 'open',
    title: 'Viewers needed on suite entry doors',
    detail: 'Suite entry doors D201, D202 and D207 need a door viewer. HW-2 lists one viewer each. Carried.',
    suggested_rfi: 'Please confirm one viewer per suite entry door.',
    openings: ['D201', 'D202', 'D207'], locations: [p1('D201'), p1('D202'), p1('D207')], source_agent: 'demo-hardware',
  },
  {
    id: 'F005', number: 5, scope: 'common_hardware', category: 'assumption', severity: 'low', status: 'resolved',
    title: 'Closer finish assumed to match lever finish',
    detail: 'No finish given for closers. Assumed the same finish as the levers.',
    openings: ['D200A', 'D208'], locations: [p2('D200A'), p2('D208')], source_agent: 'demo-hardware',
  },
  {
    id: 'F006', number: 6, scope: 'common_frames_doors', category: 'discrepancy', severity: 'high', status: 'open',
    title: 'Garbage room door size differs between plan and schedule',
    detail: 'Plan A-201 shows D204 as a 3\'-0" door. The schedule on A-601 says 3\'-6". Carried the schedule size.',
    suggested_rfi: 'Please confirm the size of door D204 (Garbage 204). Plan and schedule disagree.',
    openings: ['D204'], locations: [p1('D204'), p2('D204')], source_agent: 'demo-frames-doors',
  },
  {
    id: 'F007', number: 7, scope: 'common_hardware', category: 'duplicate_risk', severity: 'low', status: 'answered_by_pm',
    title: 'Washroom privacy set might be counted twice',
    detail: 'HW-5 lists a privacy set and the room spec lists an indicator bolt. Counted the privacy set only.',
    openings: ['D206'], locations: [p2('D206'), p1('D206')], pm_answer: 'Privacy set only. Indicator bolt not needed.', source_agent: 'demo-hardware',
  },
  {
    id: 'F008', number: 8, scope: 'common_frames_doors', category: 'revision', severity: 'medium', status: 'rfi_sent',
    title: 'Stair door D200A rating changed by a sample revision',
    detail: 'A sample revision note raises D200A from 60 to 90 minutes. Carried 90 minutes.',
    suggested_rfi: 'Please confirm the stair door D200A rating is 90 minutes.',
    openings: ['D200A'], locations: [p1('D200A'), p2('D200A')], source_agent: 'demo-frames-doors',
  },
  {
    id: 'F009', number: 9, scope: 'suite_bath', category: 'missing_info', severity: 'medium', status: 'open',
    title: 'Bath accessory list not in this drawing set',
    detail: 'No suite bath accessory schedule was found in the demo drawings. Nothing carried. This flag has no position on the drawing.',
    suggested_rfi: 'Please send the suite bath accessory schedule.',
    locations: [{ document_id: DOC, page: 1, sheet_number: 'A-201', label: 'whole sheet' }], source_agent: 'demo-bath',
  },
];

const line = (id, scope, category, item, quantity, unit, status, openings, srcTag, extra = {}) => ({
  id, scope, agent: 'demo', category, item, quantity, unit, status, openings,
  source: srcTag ? { document_id: DOC, page: 2, sheet_number: 'A-601', bbox: schedTags[srcTag], label: `A-601 row ${srcTag}` } : { document_id: DOC, page: 2, sheet_number: 'A-601' },
  ...extra,
});

const takeoff_lines = [
  line('L001', 'common_frames_doors', 'frame', 'Pressed steel frame, single, 90 min', 2, 'ea', 'carried', ['D200A', 'D208'], 'D200A', { size: "3'-0\" x 7'-0\"", rating: '90 min', flag_ids: ['F008'] }),
  line('L002', 'common_frames_doors', 'frame', 'Pressed steel frame, single', 2, 'ea', 'carried', ['D203', 'D204'], 'D203', { size: "3'-0\" x 7'-0\"", rating: '45 min', flag_ids: ['F002', 'F006'] }),
  line('L003', 'common_frames_doors', 'door', 'Hollow metal door, 45 min', 2, 'ea', 'carried', ['D203', 'D204'], 'D204', { size: "3'-0\" x 7'-0\"", rating: '45 min', flag_ids: ['F006'] }),
  line('L004', 'common_frames_doors', 'frame', 'Storefront frame, pair', 1, 'ea', 'by_others', ['D205'], 'D205', { size: "6'-0\" x 7'-0\"", flag_ids: ['F003'] }),
  line('L005', 'common_frames_doors', 'door', 'Door for D209, details unknown', 1, 'ea', 'scope_tbc', ['D209'], null, { flag_ids: ['F001'] }),
  line('L006', 'common_hardware', 'hinge', 'Butt hinge 4-1/2 x 4-1/2', 9, 'ea', 'carried', ['D200A', 'D203', 'D204'], 'D203'),
  line('L007', 'common_hardware', 'closer', 'Surface closer, heavy duty', 4, 'ea', 'carried', ['D200A', 'D203', 'D204', 'D208'], 'D204', { flag_ids: ['F005'] }),
  line('L008', 'common_hardware', 'lockset', 'Storeroom lockset', 2, 'ea', 'carried', ['D203', 'D204'], 'D203'),
  line('L009', 'common_hardware', 'accessory', 'Amenity pair hardware set HW-4', 1, 'set', 'by_others', ['D205'], 'D205', { flag_ids: ['F003'] }),
  line('L010', 'common_hardware', 'lockset', 'Privacy set', 1, 'ea', 'carried', ['D206'], 'D206', { flag_ids: ['F007'] }),
  line('L011', 'common_hardware', 'sweep', 'Door sweep', 2, 'lf', 'scope_tbc', ['D200A', 'D208'], 'D208'),
  line('L012', 'suite_entry_hardware', 'lockset', 'Suite entry lockset', 3, 'ea', 'carried', ['D201', 'D202', 'D207'], 'D201'),
  line('L013', 'suite_entry_hardware', 'accessory', 'Door viewer', 3, 'ea', 'carried', ['D201', 'D202', 'D207'], 'D202', { flag_ids: ['F004'] }),
  line('L014', 'suite_entry_hardware', 'hinge', 'Butt hinge 4-1/2 x 4-1/2', 3, 'pr', 'carried', ['D201', 'D202', 'D207'], 'D207'),
  line('L015', 'suite_entry_hardware', 'accessory', 'Entry door kick plate', 3, 'ea', 'scope_tbc', ['D201', 'D202', 'D207'], 'D201'),
  line('L016', 'suite_entry_hardware', 'accessory', 'Suite entry door numbers', 3, 'ea', 'by_others', ['D201', 'D202', 'D207'], 'D202'),
];

const result = {
  schema_version: '0.1',
  job: { id: 'demo-tower', name: 'Demo Tower', client: 'Sample Builders (invented)', drawing_set: { name: 'Demo set', issue_date: '2024-01-15' } },
  run: {
    id: 'demo-run-1',
    started_at: '2024-02-01T09:00:00-08:00',
    finished_at: '2024-02-01T09:40:00-08:00',
    kit_version: 'demo-kit',
    model: 'demo-model',
    scopes: ['common_frames_doors', 'common_hardware', 'suite_entry_hardware', 'suite_bath'],
  },
  documents: [{ id: DOC, file: 'demo-job.pdf', title: 'Demo Tower drawings', page_count: 2, issue: 'Demo set', issue_date: '2024-01-15' }],
  sheets: [
    { document_id: DOC, page: 1, sheet_number: 'A-201', title: 'Level 2 floor plan', level: 'L2', discipline: 'architectural', page_width: W, page_height: H },
    { document_id: DOC, page: 2, sheet_number: 'A-601', title: 'Door schedule', discipline: 'architectural', page_width: W, page_height: H },
  ],
  takeoff_lines,
  flags,
  scores: [
    { scope: 'common_frames_doors', basis: 'items', match_pct: 85.0, flagged: 3, missed: 1, answer_key: 'Invented answer key for the demo' },
    { scope: 'common_hardware', basis: 'quantity', match_pct: 72.5, flagged: 2, missed: 2, answer_key: 'Invented answer key for the demo' },
  ],
};
writeFileSync('public/demo/demo-job.json', JSON.stringify(result, null, 2) + '\n');
console.log('Wrote public/demo/demo-job.pdf and public/demo/demo-job.json');
