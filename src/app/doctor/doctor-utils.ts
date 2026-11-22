export function normalizeDoctorName(raw: string): string {
  let clean = raw.trim();
  if (/^dr\s+/i.test(clean)) {
    clean = "Dr. " + clean.replace(/^dr\s+/i, "");
  } else if (/^dr\.\s*/i.test(clean)) {
    clean = "Dr. " + clean.replace(/^dr\.\s*/i, "");
  }
  return clean;
}

export function doctorToSlug(name: string): string {
  const normalized = normalizeDoctorName(name);
  const slug = normalized
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "unknown-doctor";
}
