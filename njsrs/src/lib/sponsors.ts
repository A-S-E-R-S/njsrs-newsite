import "server-only";
import { all } from "@/lib/db";
import { sponsorTiers, type SponsorTier } from "@/data/sponsors";

export type SponsorRow = {
  id: string; chapter_slug: string; tier: string; name: string; logo: string; url: string;
  amount: string; notes: string; sort_order: number; active: number;
};

export async function getSponsors(slug: string, includeInactive = false): Promise<SponsorRow[]> {
  const rows = await all<SponsorRow>(`SELECT * FROM sponsors WHERE chapter_slug = ?${includeInactive ? "" : " AND active = 1"} ORDER BY sort_order, name`, slug);
  const allRows = includeInactive ? rows : await all<SponsorRow>("SELECT * FROM sponsors WHERE chapter_slug = ? ORDER BY sort_order, name", slug);
  return allRows.length ? rows : sponsorTiers.flatMap((tier) => tier.sponsors.map((sponsor, index) => ({
    id: `default-${tier.name}-${index}`, chapter_slug: slug, tier: tier.name, name: sponsor.name,
    logo: sponsor.logo ?? "", url: sponsor.url ?? "", amount: tier.amount, notes: "", sort_order: index, active: 1,
  })));
}

export function sponsorTierNames(): SponsorTier["name"][] {
  return ["Presenting Sponsor", "Gold", "Silver", "Bronze", "Supporter"];
}
