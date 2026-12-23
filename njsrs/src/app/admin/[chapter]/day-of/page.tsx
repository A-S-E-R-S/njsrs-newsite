import { requireChapterAdmin } from "@/lib/admin";
import { all, first } from "@/lib/db";
import { listJudgingRounds } from "@/lib/judging";
import { listCategories } from "@/lib/categories";
import { saveRoomAssignmentAction, saveStudentIdTemplateAction, toggleCheckInAction } from "@/app/actions/day-of";
import ActionForm from "@/components/ActionForm";
import PrintButton from "@/components/admin/PrintButton";
import SubmitButton from "@/components/SubmitButton";
import { Card, Field, Input, Select, smallButtonClass } from "@/components/ui";

type Props = { params: Promise<{ chapter: string }>; searchParams: Promise<{ q?: string }> };

export default async function DayOfAdminPage({ params, searchParams }: Props) {
  const { chapter: slug } = await params;
  const query = await searchParams;
  const { chapter } = await requireChapterAdmin(slug);
  const like = `%${(query.q ?? "").replace(/[%_]/g, "")}%`;
  const [people, rounds, rooms, winners, assignments, alerts, presentationLinks, categories, idTemplate] = await Promise.all([
    all<{ registration_id: string; role: string; first_name: string; last_name: string; email: string; school_name: string | null; project_code: string | null; project_title: string | null; checked_in_at: string | null; checked_out_at: string | null }>(
      `SELECT r.id AS registration_id, r.role, u.first_name, u.last_name, u.email, s.name AS school_name, p.project_code, p.title AS project_title, ec.checked_in_at, ec.checked_out_at
       FROM registrations r JOIN users u ON u.id = r.user_id LEFT JOIN schools s ON s.id = r.school_id LEFT JOIN projects p ON p.id = r.project_id
       LEFT JOIN event_checkins ec ON ec.registration_id = r.id AND ec.chapter_slug = r.chapter_slug
       WHERE r.chapter_slug = ? AND r.status IN ('pending','approved') AND (u.first_name || ' ' || u.last_name LIKE ? OR u.email LIKE ? OR IFNULL(s.name,'') LIKE ? OR IFNULL(p.title,'') LIKE ?)
       ORDER BY r.role, s.name, u.last_name, u.first_name`, slug, like, like, like, like
    ),
    listJudgingRounds(slug),
    all<{ round_id: string; category: string; room: string; session_label: string }>("SELECT round_id, category, room, session_label FROM judging_room_assignments WHERE chapter_slug = ? ORDER BY round_id, category", slug).catch(() => []),
    all<{ award_type: string; title: string; project_code: string | null; project_title: string }>("SELECT award_type, title, p.project_code, p.title AS project_title FROM award_winners aw JOIN projects p ON p.id = aw.project_id WHERE aw.chapter_slug = ? ORDER BY award_type, title", slug).catch(() => []),
    all<{ round_name: string; room: string; session_label: string; category: string; judge_name: string; project_code: string | null; project_title: string }>(`SELECT jr.name AS round_name, a.room, a.session_label, COALESCE(p.focus_other, p.focus, '') AS category, u.first_name || ' ' || u.last_name AS judge_name, p.project_code, p.title AS project_title
      FROM judge_assignments a JOIN judging_rounds jr ON jr.id = a.round_id JOIN registrations r ON r.id = a.judge_registration_id JOIN users u ON u.id = r.user_id JOIN projects p ON p.id = a.project_id
      WHERE jr.chapter_slug = ? ORDER BY jr.created_at, a.room, a.session_label, category, judge_name, p.project_code`, slug).catch(() => []),
    all<{ message: string; room: string; category: string; created_at: string }>(`SELECT pa.room, pa.category, pa.message, pa.created_at FROM proctor_alerts pa JOIN proctor_assignments p ON p.id = pa.assignment_id WHERE pa.chapter_slug = ? AND pa.acknowledged_at IS NULL ORDER BY pa.created_at DESC`, slug).catch(() => []),
    all<{ project_code: string | null; project_title: string; source_url: string }>(`SELECT p.project_code, p.title AS project_title, d.source_url FROM documents d JOIN registrations r ON r.id = d.registration_id JOIN projects p ON p.id = r.project_id WHERE d.chapter_slug = ? AND d.source_url IS NOT NULL AND d.status != 'superseded' ORDER BY p.project_code, d.created_at DESC`, slug).catch(() => []),
    listCategories(slug),
    first<{ title: string; subtitle: string; footer: string; logoUrl: string }>("SELECT student_id_title AS title, student_id_subtitle AS subtitle, student_id_footer AS footer, student_id_logo_url AS logoUrl FROM chapters WHERE slug = ?", slug),
  ]);
  const dayRounds = rounds.filter((round, index) => round.format === "oral" || rounds.findIndex((candidate) => candidate.format === round.format) === index);
  const roomCategories = (format: string) => format === "oral" ? categories.map((category) => category.name) : [format === "poster" ? "__ALL_POSTER__" : "__ALL_FINAL__"];
  const roomMap = new Map(rooms.map((room) => [`${room.round_id}:${room.category}`, room]));
  return <div className="space-y-6 print:space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-2xl font-bold">Day-of operations</h2><p className="mt-1 text-sm font-light">Check in participants, configure rooms, and print operational lists.</p></div><PrintButton /></div>
    {alerts.length > 0 && <Card title="Proctor schedule alerts"><div className="space-y-2">{alerts.map((alert, index) => <p key={index} className="border-l-4 border-red-500 bg-red-50 p-3 text-sm font-medium" role="alert">{alert.message} · {alert.category} · {alert.room}</p>)}</div></Card>}
    <Card title="Check-in and attendance">
      <form className="mb-4 flex flex-wrap items-end gap-3" method="get"><Field label="Search"><Input name="q" defaultValue={query.q} placeholder="Name, school, project, email" /></Field><button className={smallButtonClass} type="submit">Search</button></form>
      <div className="overflow-x-auto"><table className="w-full min-w-[820px] text-left text-sm"><thead className="border-b-2 border-brand-pale text-xs uppercase text-ink-soft"><tr><th className="px-3 py-2">Person</th><th className="px-3 py-2">Role</th><th className="px-3 py-2">School / project</th><th className="px-3 py-2">Attendance</th><th className="px-3 py-2">Action</th></tr></thead><tbody>{people.map((person) => <tr key={person.registration_id} className="border-b border-brand-pale"><td className="px-3 py-2"><span className="font-medium">{person.first_name} {person.last_name}</span><span className="block text-xs font-light">{person.email}</span></td><td className="px-3 py-2 capitalize">{person.role}</td><td className="px-3 py-2">{person.school_name ?? "—"}{person.project_title && <span className="block text-xs font-light">{person.project_code ?? "Project"} · {person.project_title}</span>}</td><td className="px-3 py-2">{person.checked_in_at && !person.checked_out_at ? <span className="text-green-700">Checked in</span> : person.checked_out_at ? "Checked out" : "Not checked in"}</td><td className="px-3 py-2"><ActionForm action={toggleCheckInAction} className="flex items-center gap-2"><input type="hidden" name="chapter" value={slug} /><input type="hidden" name="registrationId" value={person.registration_id} /><SubmitButton className={smallButtonClass}>{person.checked_in_at && !person.checked_out_at ? "Check out" : "Check in"}</SubmitButton></ActionForm></td></tr>)}</tbody></table></div>
    </Card>
    <Card title="Event IDs">
      <p className="mb-4 text-sm font-light">Print an ID for every active student, SRA, judge, proctor, and fair-day volunteer. Each card has the NJSRS logo, the person&apos;s role, their affiliation, and a clear photo/media waiver notice when applicable.</p>
      <div className="mb-5 flex flex-wrap gap-3"><a className={smallButtonClass} href={`/api/student-ids/${slug}`} target="_blank" rel="noreferrer">Print all event IDs</a><a className={smallButtonClass} href={`/api/student-ids/${slug}?download=zip`}>Download numbered ID files (.zip)</a></div>
      <ActionForm action={saveStudentIdTemplateAction} className="grid gap-4 sm:grid-cols-3">
        <input type="hidden" name="chapter" value={slug} />
        <Field label="ID title"><Input name="title" defaultValue={idTemplate?.title ?? "NJSRS Student ID"} required /></Field>
        <Field label="Subtitle"><Input name="subtitle" defaultValue={idTemplate?.subtitle ?? "New Jersey Science Research Symposium"} required /></Field>
        <Field label="Footer"><Input name="footer" defaultValue={idTemplate?.footer ?? "Please wear this ID during the fair."} required /></Field>
        <Field label="Logo URL" hint="Default: /njsrs_logo.png"><Input name="logoUrl" defaultValue={idTemplate?.logoUrl ?? "/njsrs_logo.png"} required /></Field>
        <div className="sm:col-span-3"><SubmitButton className={smallButtonClass}>Save ID template text</SubmitButton></div>
      </ActionForm>
    </Card>
    <Card title="Room assignments and judge schedules">
      <p className="mb-4 text-sm font-light">Oral categories can use different rooms. Poster judging uses one shared room, and the final round uses one shared room.</p>
      <div className="space-y-4">{dayRounds.map((round) => roomCategories(round.format).map((category) => { const room = roomMap.get(`${round.id}:${category}`); const label = category === "__ALL_POSTER__" ? "All poster judging" : category === "__ALL_FINAL__" ? "Final round (one room)" : category; return <ActionForm key={`${round.id}-${category}`} action={saveRoomAssignmentAction} className="grid gap-3 border-2 border-brand-pale p-3 sm:grid-cols-[1.4fr_1.4fr_1fr_1fr_auto]"><input type="hidden" name="chapter" value={slug} /><input type="hidden" name="roundId" value={round.id} /><input type="hidden" name="category" value={category} /><div className="self-center text-sm font-medium">{round.name}</div><div className="self-center text-sm">{label}</div><Field label="Room"><Input name="room" defaultValue={room?.room ?? ""} required placeholder="Room 201" /></Field><Field label="Session"><Input name="session" defaultValue={room?.session_label ?? ""} placeholder="8:30 AM" /></Field><div className="self-end"><SubmitButton className={smallButtonClass}>Save</SubmitButton></div></ActionForm>; }))}</div>
    </Card>
    <Card title="Award sheets">
      {winners.length === 0 ? <p className="text-sm font-light">No award winners recorded yet.</p> : <div className="grid gap-3 sm:grid-cols-2">{winners.map((winner, index) => <div key={`${winner.award_type}-${winner.title}-${index}`} className="border-2 border-brand-pale p-4"><p className="text-xs uppercase text-brand">{winner.award_type}</p><p className="mt-1 font-bold">{winner.title}</p><p className="mt-2">{winner.project_code ?? "Project"} · {winner.project_title}</p></div>)}</div>}
    </Card>
    <Card title="Printable judge schedules and room lists">
      {assignments.length === 0 ? <p className="text-sm font-light">No judge assignments have been created yet.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="border-b-2 border-brand-pale text-xs uppercase text-ink-soft"><tr><th className="px-3 py-2">Round / session</th><th className="px-3 py-2">Room</th><th className="px-3 py-2">Category</th><th className="px-3 py-2">Judge</th><th className="px-3 py-2">Project</th></tr></thead><tbody>{assignments.map((item, index) => <tr key={`${item.round_name}-${item.judge_name}-${item.project_code}-${index}`} className="border-b border-brand-pale"><td className="px-3 py-2">{item.round_name}{item.session_label && <span className="block text-xs font-light">{item.session_label}</span>}</td><td className="px-3 py-2">{item.room || "—"}</td><td className="px-3 py-2">{item.category || "—"}</td><td className="px-3 py-2">{item.judge_name}</td><td className="px-3 py-2">{item.project_code ?? "Project"} · {item.project_title}</td></tr>)}</tbody></table></div>}
    </Card>
    <Card title="Backup presentation links and exports">
      <p className="mb-4 text-sm font-light">Print or save these links before event day so the event team has a single backup list if a judge or proctor cannot find a presentation.</p>
      {presentationLinks.length === 0 ? <p className="text-sm font-light">No Google Slides links have been submitted yet.</p> : <div className="space-y-2 text-sm">{presentationLinks.map((item, index) => <p key={`${item.project_code}-${index}`}><span className="font-medium">{item.project_code ?? "Project"} · {item.project_title}:</span> <a className="break-all text-brand underline" href={item.source_url} target="_blank" rel="noreferrer">{item.source_url}</a></p>)}</div>}
      <div className="mt-5 flex flex-wrap gap-3 border-t-2 border-brand-pale pt-4 text-sm"><a className="text-brand underline" href={`/admin/${slug}/export/student`}>Download student CSV</a><a className="text-brand underline" href={`/admin/${slug}/export/judge`}>Download judge CSV</a><a className="text-brand underline" href={`/admin/${slug}/export/sra`}>Download SRA CSV</a></div>
    </Card>
  </div>;
}
