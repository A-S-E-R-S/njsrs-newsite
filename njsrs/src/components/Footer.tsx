import Link from "next/link";

export default async function Footer() {
  return (
    <footer className="bg-brand text-white">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-3">
        <div>
          <p className="font-condensed text-[22px] uppercase tracking-tight">NJSRS</p>
          <p className="mt-2 text-sm font-light leading-relaxed text-brand-pale">
            New Jersey Science Research Symposium. Student-run research
            competitions with shared standards.
          </p>
        </div>
        <div>
          <p className="font-condensed text-lg uppercase tracking-tight text-brand-pale">
            Symposium
          </p>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link className="hover:underline" href="/competition">Competition</Link></li>
            <li><Link className="hover:underline" href="/judging">Judging</Link></li>
            <li><Link className="hover:underline" href="/donate">Donate</Link></li>
            <li><Link className="hover:underline" href="/about">About</Link></li>
          </ul>
        </div>
        <div>
          <p className="font-condensed text-lg uppercase tracking-tight text-brand-pale">
            Contact
          </p>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <a className="hover:underline" href="mailto:contact@njsrs.org">contact@njsrs.org</a>
            </li>
            <li>
              <a className="hover:underline" href="mailto:newjersey@njsrs.org">
                newjersey@njsrs.org (NJ)
              </a>
            </li>
            <li>
              <a
                className="hover:underline"
                href="https://discord.gg/ZTDKEAS2hB"
                target="_blank"
                rel="noopener noreferrer"
              >
                Join us on Discord
              </a>
            </li>
            <li>
              <a
                className="hover:underline"
                href="https://www.instagram.com/njsrs_official"
                target="_blank"
                rel="noopener noreferrer"
              >
                Follow us on Instagram
              </a>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/20 py-4 text-center text-xs text-brand-pale">
        © {new Date().getFullYear()} New Jersey Science Research Symposium
      </div>
    </footer>
  );
}
