import "server-only";
import { all } from "@/lib/db";

export type StudentIdRecord = { registrationId: string; firstName: string; lastName: string; role: string; school: string; photoOptOut: number };
export type StudentIdTemplate = { title: string; subtitle: string; footer: string; logoUrl: string };

export async function listStudentIds(chapter: string): Promise<StudentIdRecord[]> {
  return all<StudentIdRecord>(
    `SELECT r.id AS registrationId, u.first_name AS firstName, u.last_name AS lastName,
            CASE r.role WHEN 'student' THEN 'Student researcher' WHEN 'sra' THEN 'Science Research Advisor' WHEN 'judge' THEN 'Judge' ELSE r.role END AS role,
            CASE WHEN r.role = 'judge' THEN COALESCE(NULLIF(json_extract(r.data, '$.institution'), ''), COALESCE(s.name, 'Independent')) ELSE COALESCE(s.name, 'Independent') END AS school,
            COALESCE(r.photo_release_opt_out, 0) AS photoOptOut
     FROM registrations r JOIN users u ON u.id = r.user_id LEFT JOIN schools s ON s.id = r.school_id
     WHERE r.chapter_slug = ? AND r.role IN ('student', 'sra', 'judge') AND r.status IN ('pending', 'approved')
     UNION ALL
     SELECT 'proctor:' || p.id, u.first_name, u.last_name, 'Proctor', 'NJSRS event team', 0
     FROM proctors p JOIN users u ON u.id = p.user_id WHERE p.chapter_slug = ? AND p.status = 'active'
     UNION ALL
     SELECT 'volunteer:' || v.id, u.first_name, u.last_name, 'Fair-day volunteer', 'NJSRS event team', 0
     FROM fair_day_volunteers v JOIN users u ON u.id = v.user_id WHERE v.chapter_slug = ? AND v.status = 'active'
     ORDER BY lastName COLLATE NOCASE, firstName COLLATE NOCASE`, chapter, chapter, chapter
  );
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character] ?? character));
}

export function renderStudentId(record: StudentIdRecord, template: StudentIdTemplate, number: number): string {
  const colors: Record<string, string> = { "Student researcher": "#008b68", "Science Research Advisor": "#9a3412", Judge: "#6d28d9", Proctor: "#173f91", "Fair-day volunteer": "#be185d" };
  const roleColor = colors[record.role] ?? "#173f91";
  const waiver = record.photoOptOut ? '<p class="waiver">PHOTO/MEDIA WAIVER: DO NOT PHOTOGRAPH OR RECORD</p>' : "";
  return `<article class="id-card"><div class="top-line"></div><img class="logo" src="${escapeHtml(template.logoUrl)}" alt="NJSRS logo"><p class="subtitle">${escapeHtml(template.subtitle)}</p><p class="number">ID ${number}</p><div class="identity"><p class="name">${escapeHtml(record.firstName)} ${escapeHtml(record.lastName)}</p><p class="role" style="color:${roleColor}">${escapeHtml(record.role)}</p></div><p class="school">${escapeHtml(record.school)}</p>${waiver}<p class="footer">${escapeHtml(template.footer)}</p></article>`;
}

export function renderStudentIdsPrintPage(records: StudentIdRecord[], template: StudentIdTemplate, chapterName: string): string {
  const cards = records.map((record, index) => renderStudentId(record, template, index + 1)).join("\n");
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(chapterName)} event IDs</title><style>@page{size:letter;margin:10mm}*{box-sizing:border-box}body{margin:0;font-family:Arial,sans-serif;color:#172033;background:#fff}.toolbar{padding:12px 0 18px;display:flex;gap:10px;align-items:center}.toolbar button{background:#173f91;color:#fff;border:0;padding:10px 16px;font-weight:700;border-radius:4px;cursor:pointer}.toolbar a{color:#173f91}.sheet{display:grid;grid-template-columns:repeat(2,85.6mm);gap:8mm 10mm;justify-content:center}.id-card{width:85.6mm;height:54mm;border:1px solid #173f91;border-radius:4mm;padding:4mm 5mm;position:relative;overflow:hidden;page-break-inside:avoid;background:#fff}.top-line{position:absolute;top:0;left:0;right:0;height:3mm;background:#173f91}.logo{display:block;width:18mm;height:10mm;object-fit:contain;margin:1mm auto 1mm}.subtitle{margin:0 0 1mm;font-size:6pt;color:#516079;text-align:center;text-transform:uppercase;letter-spacing:.04em}.number{position:absolute;right:5mm;top:5mm;margin:0;font-size:7pt;color:#516079}.identity{text-align:center;margin-top:2mm}.name{font-size:14pt;font-weight:700;margin:0 0 2mm}.role{font-size:10pt;font-weight:700;margin:0}.school{position:absolute;left:5mm;right:5mm;bottom:10mm;text-align:center;font-size:8.5pt;font-weight:600;margin:0}.waiver{position:absolute;left:5mm;right:5mm;bottom:6mm;margin:0;padding:1mm;background:#fff0f0;border:1px solid #b91c1c;color:#991b1b;font-size:5.5pt;font-weight:700;text-align:center}.footer{position:absolute;left:5mm;right:5mm;bottom:2mm;margin:0;font-size:5.5pt;color:#516079;text-align:center}@media print{.toolbar{display:none}.sheet{gap:7mm 9mm}}</style></head><body><div class="toolbar"><button onclick="window.print()">Print all IDs</button><a href="?download=zip">Download numbered ID files (.zip)</a><span>${records.length} event IDs</span></div><main class="sheet">${cards}</main></body></html>`;
}

function crc32(data: Uint8Array): number { let crc = 0xffffffff; for (const byte of data) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0); } return (crc ^ 0xffffffff) >>> 0; }
function u16(value: number): number[] { return [value & 255, (value >>> 8) & 255]; }
function u32(value: number): number[] { return [value & 255, (value >>> 8) & 255, (value >>> 16) & 255, (value >>> 24) & 255]; }

/** Small uncompressed ZIP writer so event-day ID files download as one archive without a new dependency. */
export function createStudentIdZip(records: StudentIdRecord[], template: StudentIdTemplate, chapterName: string): Uint8Array {
  const encoder = new TextEncoder(); const chunks: number[] = []; const central: number[][] = [];
  records.forEach((record, index) => {
    const name = `${index + 1}_${record.lastName}_${record.firstName}_${record.role}_id.html`.replace(/[^a-zA-Z0-9_.-]+/g, "_");
    const nameBytes = encoder.encode(name); const data = encoder.encode(renderStudentIdsPrintPage([record], template, chapterName)); const crc = crc32(data); const offset = chunks.length;
    chunks.push(...[0x50,0x4b,0x03,0x04, ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nameBytes.length), ...u16(0), ...nameBytes, ...data]);
    central.push([0x50,0x4b,0x01,0x02, ...u16(20), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nameBytes.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset), ...nameBytes]);
  });
  const centralOffset = chunks.length; for (const entry of central) chunks.push(...entry); const centralSize = chunks.length - centralOffset;
  chunks.push(...[0x50,0x4b,0x05,0x06, ...u16(0), ...u16(0), ...u16(records.length), ...u16(records.length), ...u32(centralSize), ...u32(centralOffset), ...u16(0)]);
  return Uint8Array.from(chunks);
}
