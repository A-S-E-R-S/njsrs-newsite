"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function AdminTabs({ groups }: { groups: { label: string; tabs: { href: string; label: string }[] }[] }) {
  const path = usePathname();
  const tabs = groups.flatMap((group) => group.tabs);
  // Longest matching prefix wins so /admin/x/students/... highlights "Students".
  const active = tabs
    .filter((t) => path === t.href || path.startsWith(`${t.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav className="mt-5 grid gap-3 border-y-2 border-brand-pale py-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
      {groups.map((group) => (
        <div key={group.label}>
          <p className="px-3 text-xs font-bold uppercase tracking-wide text-ink-soft">{group.label}</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {group.tabs.map((t) => (
              <Link key={t.href} href={t.href} className={`px-3 py-1.5 font-medium transition ${active === t.href ? "bg-brand text-white" : "text-ink-soft hover:bg-brand-pale hover:text-brand"}`}>
                {t.label}
              </Link>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );
}
