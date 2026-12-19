export function formatSignatureTimestamp(value: string | null | undefined): string {
  if (!value) return "timestamp unavailable";
  const date = new Date(value.includes("T") ? value : `${value.replace(" ", "T")}Z`);
  return date.toLocaleString("en-US", { timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short" }) + " ET";
}
