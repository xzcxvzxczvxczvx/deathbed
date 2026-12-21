// Shared store for sidebar Sheet subtabs ("workspaces"). Lives in
// localStorage so it persists per device; mutations broadcast a custom event
// so other components in the same tab (AppShell sidebar, Sheet index) re-read.

export const EXTRA_SHEETS_LS = "deathbed.admin.extraSheets.v1";
export const EXTRA_SHEETS_EVENT = "deathbed:extra-sheets-changed";

export type ExtraSheet = {
  id: string;
  name: string;
  // Where this subtab points. Older entries may omit href — callers should
  // fall back to /sheet?ws=<id>.
  href?: string;
};

export function readExtraSheets(): ExtraSheet[] {
  try {
    const raw = localStorage.getItem(EXTRA_SHEETS_LS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeExtraSheets(next: ExtraSheet[]) {
  try {
    localStorage.setItem(EXTRA_SHEETS_LS, JSON.stringify(next));
  } catch {}
  window.dispatchEvent(new Event(EXTRA_SHEETS_EVENT));
}

// Slug "name" into a unique id against existing sheets, then return the new
// entry. hrefTemplate may contain __ID__ which is replaced with the encoded id.
export function createExtraSheet(name: string, hrefTemplate: string): ExtraSheet {
  const existing = readExtraSheets();
  const base =
    name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") ||
    `s-${Date.now()}`;
  let id = base;
  for (let i = 2; existing.some((s) => s.id === id); i++) id = `${base}-${i}`;
  const href = hrefTemplate.replace("__ID__", encodeURIComponent(id));
  const entry: ExtraSheet = { id, name, href };
  writeExtraSheets([...existing, entry]);
  return entry;
}

export function removeExtraSheet(id: string) {
  writeExtraSheets(readExtraSheets().filter((s) => s.id !== id));
}
