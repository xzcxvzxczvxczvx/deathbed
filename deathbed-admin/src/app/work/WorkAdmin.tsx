"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

type Staff = {
  id: string;
  name: string;
  role: string;
  prefix: string;
  active: boolean;
  notes: string | null;
  lastSeenAt: string | null;
  createdAt: string;
};
type Role = { id: string; name: string; permissionLevel: "admin" | "staff" | "affiliate"; notes: string | null; createdAt: string };

const PERMISSION_LABELS: Record<Role["permissionLevel"], string> = {
  admin: "admin (admin + work)",
  staff: "staff (work only)",
  affiliate: "affiliate (affiliate panel only)",
};

type RevealedNumber = { id: string; formatted: string; raw: string };

export default function WorkAdmin() {
  const [staff, setStaff] = useState<Staff[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<RevealedNumber | null>(null);
  const [copied, setCopied] = useState(false);

  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<{ name: string; role: string; notes: string }>({
    name: "", role: "staff", notes: "",
  });
  const [submitting, setSubmitting] = useState(false);

  async function reload() {
    setLoading(true);
    setErr(null);
    try {
      const [sR, rR] = await Promise.all([
        fetch("/api/staff", { cache: "no-store" }),
        fetch("/api/staff-roles", { cache: "no-store" }),
      ]);
      const sJ = await sR.json();
      const rJ = await rR.json();
      setStaff(sJ.staff ?? []);
      setRoles(rJ.roles ?? []);
      // Make sure the create-form draft has a valid default role.
      if (rJ.roles?.length > 0 && !rJ.roles.find((r: Role) => r.name === draft.role)) {
        setDraft((d) => ({ ...d, role: rJ.roles[0].name }));
      }
    } catch {
      setErr("Failed to load.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { reload(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  async function create() {
    setSubmitting(true); setErr(null);
    try {
      const r = await fetch("/api/staff", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft),
      });
      const j = await r.json();
      if (!r.ok) { setErr(j.error ?? "Create failed."); return; }
      setDraft({ name: "", role: roles[0]?.name ?? "staff", notes: "" });
      setCreating(false);
      setRevealed({ id: j.staff.id, formatted: j.accountNumberFormatted, raw: j.accountNumber });
      reload();
    } finally { setSubmitting(false); }
  }

  async function regenerate(id: string, name: string) {
    if (!confirm(`Regenerate ${name}'s account number? Their current number stops working immediately.`)) return;
    const r = await fetch(`/api/staff/${id}/regenerate`, { method: "POST" });
    const j = await r.json();
    if (!r.ok) { alert(j.error ?? "Regenerate failed."); return; }
    setRevealed({ id: j.staff.id, formatted: j.accountNumberFormatted, raw: j.accountNumber });
    reload();
  }
  async function deactivate(id: string, name: string) {
    if (!confirm(`Deactivate ${name}? Their account number stops working immediately. The row stays for audit.`)) return;
    const r = await fetch(`/api/staff/${id}`, { method: "DELETE" });
    if (!r.ok) { const j = await r.json().catch(() => ({})); alert(j.error ?? "Deactivate failed."); return; }
    reload();
  }
  async function update(id: string, patch: Partial<Staff>) {
    const r = await fetch(`/api/staff/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch),
    });
    if (!r.ok) { const j = await r.json().catch(() => ({})); alert(j.error ?? "Update failed."); return; }
    reload();
  }

  function copyNumber() {
    if (!revealed) return;
    navigator.clipboard.writeText(revealed.raw);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="panel-quiet p-3 text-[11px] text-[var(--text-muted)] leading-relaxed">
        <strong className="text-[var(--text)]">Account numbers</strong> are 16 random digits, hashed
        in the DB, and shown exactly once — at creation or regeneration. If a staff member forgets
        theirs or it leaks, click <strong>Regenerate</strong>, copy the new number, and send it to
        them. The previous number stops working the instant you regenerate.
      </div>

      {revealed && (
        <div className="panel p-4 border border-[#4ade80]/40 bg-[#4ade80]/5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#4ade80] font-bold">
                New account number — copy now, won&apos;t be shown again
              </p>
              <p className="font-mono text-2xl mt-1 tracking-widest">{revealed.formatted}</p>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={copyNumber} className="btn btn-primary text-xs py-2 px-3">
                {copied ? "Copied" : "Copy"}
              </button>
              <button type="button" onClick={() => setRevealed(null)} className="btn btn-secondary text-xs py-2 px-3">
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {err && <p className="text-sm text-[#f87171]">{err}</p>}

      <RolesSection roles={roles} onChange={reload} />

      <WorkActivityLog staff={staff} />

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Staff</h2>
          {!creating && (
            <button onClick={() => setCreating(true)} className="text-xs font-semibold px-3 py-1.5 rounded-md border border-[var(--border)] hover:border-[var(--primary)]/40">
              + New staff account
            </button>
          )}
        </div>

        {creating && (
          <div className="panel p-4 flex flex-col gap-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
              <label className="flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">Name *</span>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  placeholder="Alex"
                  className="px-2 py-1.5 rounded bg-[var(--bg)] border border-[var(--border)] text-[var(--text)] focus:outline-none focus:border-[var(--primary)]/60"
                />
              </label>
              <RolePicker
                roles={roles}
                value={draft.role}
                onChange={(v) => setDraft({ ...draft, role: v })}
                label="Role"
              />
            </div>
            <label className="flex flex-col gap-1 text-xs">
              <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">Notes</span>
              <input
                type="text"
                value={draft.notes}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                className="px-2 py-1.5 rounded bg-[var(--bg)] border border-[var(--border)] text-[var(--text)] focus:outline-none focus:border-[var(--primary)]/60"
              />
            </label>
            <div className="flex gap-2">
              <button onClick={create} disabled={submitting || !draft.name.trim()} className="btn btn-primary text-xs py-2 px-3 disabled:opacity-40">
                {submitting ? "Creating…" : "Create"}
              </button>
              <button onClick={() => { setCreating(false); setErr(null); }} className="btn btn-secondary text-xs py-2 px-3">
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="panel overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[var(--bg-2)] text-[var(--text-dim)] text-[10px] uppercase tracking-wider">
              <tr>
                <th className="px-3 py-2 text-left"></th>
                <th className="px-3 py-2 text-left">Name</th>
                <th className="px-3 py-2 text-left">Role</th>
                <th className="px-3 py-2 text-left">Number</th>
                <th className="px-3 py-2 text-left">Last seen</th>
                <th className="px-3 py-2 text-right">Delivered</th>
                <th className="px-3 py-2 text-right">Approved</th>
                <th className="px-3 py-2 text-right">Coupons</th>
                <th className="px-3 py-2 text-center">Active</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {staff.map((s) => (
                <StaffRow
                  key={s.id}
                  s={s}
                  roles={roles}
                  onUpdate={(p) => update(s.id, p)}
                  onRegenerate={() => regenerate(s.id, s.name)}
                  onDeactivate={() => deactivate(s.id, s.name)}
                />
              ))}
              {!loading && staff.length === 0 && (
                <tr><td colSpan={10} className="px-3 py-8 text-center text-[var(--text-dim)]">No staff accounts yet — create one above.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

// ── Staff row (with lazy-loaded stats + expandable detail) ─────

type StaffStats = {
  ordersDelivered: number;
  reviewsApproved: number;
  couponsCreated: number;
  couponsUpdated: number;
  couponsDeleted: number;
  affiliatesCreated: number;
  rolesCreated: number;
  logins: number;
  recent: Array<{ id: string; eventType: string; summary: string; createdAt: string }>;
};

function StaffRow({
  s, roles, onUpdate, onRegenerate, onDeactivate,
}: {
  s: Staff;
  roles: Role[];
  onUpdate: (patch: Partial<Staff>) => void;
  onRegenerate: () => void;
  onDeactivate: () => void;
}) {
  const [stats, setStats] = useState<StaffStats | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [loadingStats, setLoadingStats] = useState(false);

  // Load stats lazily — only when the row is expanded for the first time.
  // After that we keep the cached values so toggling open/closed is instant.
  useEffect(() => {
    // Counts in the collapsed row also need stats so show 0 if not loaded yet.
    if (!stats && !loadingStats) {
      setLoadingStats(true);
      fetch(`/api/staff/${s.id}/stats`, { cache: "no-store" })
        .then((r) => r.json())
        .then((j) => setStats(j))
        .finally(() => setLoadingStats(false));
    }
  /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [s.id]);

  return (
    <Fragment>
      <tr className="border-t border-[var(--border)]">
        <td className="px-3 py-2 align-middle">
          <button
            onClick={() => setExpanded((v) => !v)}
            className="text-[var(--text-dim)] text-[10px] hover:text-[var(--primary)]"
            title="Show recent activity"
          >
            {expanded ? "▼" : "▶"}
          </button>
        </td>
        <td className="px-3 py-2 font-semibold">
          <input
            defaultValue={s.name}
            onBlur={(e) => { if (e.target.value.trim() !== s.name) onUpdate({ name: e.target.value.trim() }); }}
            className="bg-transparent border border-transparent hover:border-[var(--border)] focus:border-[var(--primary)]/60 rounded px-1 py-0.5 outline-none text-xs"
          />
        </td>
        <td className="px-3 py-2">
          <RolePicker roles={roles} value={s.role} onChange={(v) => onUpdate({ role: v })} compact />
        </td>
        <td className="px-3 py-2 font-mono text-[var(--text-muted)]">···· ···· ···· {s.prefix}</td>
        <td className="px-3 py-2 text-[var(--text-muted)] whitespace-nowrap">
          {s.lastSeenAt
            ? new Date(s.lastSeenAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
            : <span className="text-[var(--text-dim)] italic">never</span>}
        </td>
        <td className="px-3 py-2 text-right font-mono">{stats?.ordersDelivered ?? (loadingStats ? "…" : 0)}</td>
        <td className="px-3 py-2 text-right font-mono">{stats?.reviewsApproved ?? (loadingStats ? "…" : 0)}</td>
        <td className="px-3 py-2 text-right font-mono">{stats?.couponsCreated ?? (loadingStats ? "…" : 0)}</td>
        <td className="px-3 py-2 text-center">
          <input type="checkbox" checked={s.active} onChange={(e) => onUpdate({ active: e.target.checked })} />
        </td>
        <td className="px-3 py-2 text-right">
          <div className="inline-flex gap-2">
            <button
              type="button"
              onClick={onRegenerate}
              className="text-xs font-semibold px-2 py-1 rounded-md border border-[var(--border)] hover:border-[var(--primary)]/40 text-[var(--text-muted)] hover:text-[var(--text)]"
              title="Issue a new number — old one stops working immediately"
            >
              Regenerate
            </button>
            <button
              type="button"
              onClick={onDeactivate}
              className="text-xs font-semibold px-2 py-1 rounded-md text-[#f87171] hover:bg-[#f87171]/10"
            >
              Deactivate
            </button>
          </div>
        </td>
      </tr>
      {expanded && (
        <tr className="bg-[var(--bg-2)]/30">
          <td></td>
          <td colSpan={9} className="px-3 py-3">
            {!stats ? (
              <p className="text-[11px] text-[var(--text-dim)] italic">Loading…</p>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-[11px]">
                  <Stat label="Orders delivered" value={stats.ordersDelivered} />
                  <Stat label="Reviews approved" value={stats.reviewsApproved} />
                  <Stat label="Coupons created" value={stats.couponsCreated} />
                  <Stat label="Coupons edited" value={stats.couponsUpdated} />
                  <Stat label="Coupons deleted" value={stats.couponsDeleted} />
                  <Stat label="Affiliates created" value={stats.affiliatesCreated} />
                  <Stat label="Roles created" value={stats.rolesCreated} />
                  <Stat label="Logins" value={stats.logins} />
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-[var(--text-dim)] font-bold mb-1">Recent activity</p>
                  {stats.recent.length === 0 ? (
                    <p className="text-[11px] text-[var(--text-dim)] italic">No activity yet.</p>
                  ) : (
                    <ul className="flex flex-col gap-1 text-[11px]">
                      {stats.recent.slice(0, 25).map((r) => (
                        <li key={r.id} className="flex gap-3">
                          <span className="text-[var(--text-dim)] font-mono whitespace-nowrap">
                            {new Date(r.createdAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                          </span>
                          <span className="text-[var(--text)]">{r.summary}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </td>
        </tr>
      )}
    </Fragment>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="panel-quiet p-2 flex flex-col gap-0.5">
      <span className="text-[9px] uppercase tracking-wider text-[var(--text-dim)]">{label}</span>
      <span className="font-mono font-bold text-base">{value}</span>
    </div>
  );
}

// ── Per-staff activity log ─────────────────────────────────────

type LogEntry = {
  id: string;
  eventType: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  meta: Record<string, unknown>;
  createdAt: string;
};

function WorkActivityLog({ staff }: { staff: Staff[] }) {
  // Collapsed by default — admin only opens it when they need to dig in.
  // State persists across navigation via localStorage so toggling sticks.
  const [open, setOpen] = useState<boolean>(false);
  useEffect(() => {
    try {
      const v = localStorage.getItem("deathbed.admin.workActivityLog.open");
      if (v === "1") setOpen(true);
    } catch {}
  }, []);
  useEffect(() => {
    try { localStorage.setItem("deathbed.admin.workActivityLog.open", open ? "1" : "0"); } catch {}
  }, [open]);

  const [staffId, setStaffId] = useState<string>("");
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [rows, setRows] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    // Don't bother hitting the API until the panel is open.
    if (!open) return;
    let alive = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (debouncedQ) params.set("q", debouncedQ);
    if (staffId) params.set("staffId", staffId);
    params.set("limit", "500");
    fetch(`/api/admin-events?${params}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => { if (alive) setRows(j.events ?? []); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [debouncedQ, staffId, open]);

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-2 text-lg font-bold hover:text-[var(--primary)]"
          aria-expanded={open}
        >
          <span className="text-[var(--text-dim)] text-xs">{open ? "▼" : "▶"}</span>
          Activity log
          {!open && rows.length === 0 && (
            <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)] font-normal">
              · click to open
            </span>
          )}
        </button>
        {open && (
          <div className="flex items-center gap-2 ml-auto">
            <StaffFilterPicker staff={staff} value={staffId} onChange={setStaffId} />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search summary / id / meta…"
              className="px-3 py-1.5 rounded-md bg-[var(--bg)] border border-[var(--border)] text-xs w-72 focus:outline-none focus:border-[var(--primary)]/60"
            />
          </div>
        )}
      </div>
      {open && (
      <div className="panel overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-[var(--bg-2)] text-[var(--text-dim)] text-[10px] uppercase tracking-wider">
            <tr>
              <th className="px-3 py-2 text-left">When</th>
              <th className="px-3 py-2 text-left">Who</th>
              <th className="px-3 py-2 text-left">Event</th>
              <th className="px-3 py-2 text-left">Summary</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id} className="border-t border-[var(--border)] align-top">
                <td className="px-3 py-2 whitespace-nowrap text-[var(--text-muted)]">
                  {new Date(e.createdAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                </td>
                <td className="px-3 py-2 text-[var(--text)] whitespace-nowrap">
                  {typeof e.meta?.staffName === "string"
                    ? e.meta.staffName
                    : <span className="text-[var(--text-dim)] italic">unattributed</span>}
                </td>
                <td className="px-3 py-2 font-mono text-[10px] text-[var(--text-dim)]">{e.eventType}</td>
                <td className="px-3 py-2 text-[var(--text)]">{e.summary}</td>
              </tr>
            ))}
            {!loading && rows.length === 0 && (
              <tr><td colSpan={4} className="px-3 py-6 text-center text-[var(--text-dim)]">
                {staffId ? "No activity for that staff member yet." : debouncedQ ? "No events match that search." : "No activity yet."}
              </td></tr>
            )}
            {loading && rows.length === 0 && (
              <tr><td colSpan={4} className="px-3 py-6 text-center text-[var(--text-dim)]">Loading…</td></tr>
            )}
          </tbody>
        </table>
      </div>
      )}
    </section>
  );
}

function StaffFilterPicker({
  staff, value, onChange,
}: { staff: Staff[]; value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; minWidth: number } | null>(null);
  const [mounted, setMounted] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => { setMounted(true); }, []);
  useEffect(() => {
    if (!open) return;
    const place = () => {
      const r = btnRef.current?.getBoundingClientRect();
      if (!r) return;
      setPos({ top: r.bottom + 4, left: r.left, minWidth: Math.max(r.width, 160) });
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      const t = e.target as Node;
      if (btnRef.current?.contains(t)) return;
      if (menuRef.current?.contains(t)) return;
      setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);
  const current = value ? staff.find((s) => s.id === value)?.name ?? "(deleted)" : "Everyone";
  const menu = open && pos && mounted ? createPortal(
    <div
      ref={menuRef}
      style={{ position: "fixed", top: pos.top, left: pos.left, minWidth: pos.minWidth, zIndex: 10000 }}
      className="panel py-1 shadow-lg max-h-[300px] overflow-y-auto"
    >
      <button
        type="button"
        onClick={() => { onChange(""); setOpen(false); }}
        className={`block w-full text-left px-3 py-1.5 text-xs hover:bg-[var(--bg-2)] ${value === "" ? "text-[var(--primary)] font-semibold" : "text-[var(--text)]"}`}
      >
        Everyone
      </button>
      {staff.map((s) => (
        <button
          key={s.id}
          type="button"
          onClick={() => { onChange(s.id); setOpen(false); }}
          className={`block w-full text-left px-3 py-1.5 text-xs hover:bg-[var(--bg-2)] ${value === s.id ? "text-[var(--primary)] font-semibold" : "text-[var(--text)]"}`}
        >
          {s.name}
        </button>
      ))}
    </div>,
    document.body,
  ) : null;
  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="tab-pill"
        style={{ padding: "6px 12px", fontSize: "11px" }}
        data-active={open}
      >
        {current}
        <span className="ml-1 text-[var(--text-dim)]">▾</span>
      </button>
      {menu}
    </>
  );
}

// ── Roles management ───────────────────────────────────────────

function RolesSection({ roles, onChange }: { roles: Role[]; onChange: () => void }) {
  const [draftName, setDraftName] = useState("");
  const [draftLevel, setDraftLevel] = useState<Role["permissionLevel"]>("staff");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function create() {
    const name = draftName.trim().toLowerCase();
    if (!name) return;
    setBusy(true); setErr(null);
    try {
      const r = await fetch("/api/staff-roles", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, permissionLevel: draftLevel }),
      });
      const j = await r.json();
      if (!r.ok) { setErr(j.error ?? "Create failed."); return; }
      setDraftName("");
      setDraftLevel("staff");
      onChange();
    } finally { setBusy(false); }
  }
  async function rename(id: string, current: string) {
    const next = prompt(`Rename role "${current}" to:`, current);
    if (next == null) return;
    const name = next.trim().toLowerCase();
    if (!name || name === current) return;
    const r = await fetch(`/api/staff-roles/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }),
    });
    if (!r.ok) { const j = await r.json().catch(() => ({})); alert(j.error ?? "Rename failed."); return; }
    onChange();
  }
  async function setLevel(id: string, level: Role["permissionLevel"]) {
    const r = await fetch(`/api/staff-roles/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ permissionLevel: level }),
    });
    if (!r.ok) { const j = await r.json().catch(() => ({})); alert(j.error ?? "Update failed."); return; }
    onChange();
  }
  async function remove(id: string, name: string) {
    if (!confirm(`Delete role "${name}"?`)) return;
    const r = await fetch(`/api/staff-roles/${id}`, { method: "DELETE" });
    if (!r.ok) { const j = await r.json().catch(() => ({})); alert(j.error ?? "Delete failed."); return; }
    onChange();
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">Roles</h2>
      <div className="panel overflow-hidden">
        <table className="w-full text-xs">
          <thead className="bg-[var(--bg-2)] text-[var(--text-dim)] text-[10px] uppercase tracking-wider">
            <tr>
              <th className="px-3 py-2 text-left">Name</th>
              <th className="px-3 py-2 text-left">Access</th>
              <th className="px-3 py-2 text-right"></th>
            </tr>
          </thead>
          <tbody>
            {roles.map((r) => (
              <tr key={r.id} className="border-t border-[var(--border)]">
                <td className="px-3 py-2">
                  <button
                    type="button"
                    onClick={() => rename(r.id, r.name)}
                    title="Click to rename"
                    className="tab-pill"
                    style={{ padding: "3px 10px", fontSize: "11px" }}
                  >
                    {r.name}
                  </button>
                </td>
                <td className="px-3 py-2">
                  <select
                    value={r.permissionLevel}
                    onChange={(e) => setLevel(r.id, e.target.value as Role["permissionLevel"])}
                    className="bg-[var(--bg)] border border-[var(--border)] rounded px-2 py-1 text-[11px] focus:outline-none focus:border-[var(--primary)]/60"
                  >
                    <option value="admin">{PERMISSION_LABELS.admin}</option>
                    <option value="staff">{PERMISSION_LABELS.staff}</option>
                    <option value="affiliate">{PERMISSION_LABELS.affiliate}</option>
                  </select>
                </td>
                <td className="px-3 py-2 text-right">
                  <button
                    type="button"
                    onClick={() => remove(r.id, r.name)}
                    title={`Delete role "${r.name}"`}
                    className="text-[var(--text-dim)] hover:text-[#f87171] text-xs px-1"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            <tr className="border-t border-[var(--border)] bg-[var(--bg-2)]/30">
              <td className="px-3 py-2">
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => { setDraftName(e.target.value); if (err) setErr(null); }}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); create(); } }}
                  placeholder="new role name"
                  disabled={busy}
                  className="px-2 py-1 rounded bg-[var(--bg)] border border-[var(--border)] text-[11px] focus:outline-none focus:border-[var(--primary)]/60"
                />
              </td>
              <td className="px-3 py-2">
                <select
                  value={draftLevel}
                  onChange={(e) => setDraftLevel(e.target.value as Role["permissionLevel"])}
                  className="bg-[var(--bg)] border border-[var(--border)] rounded px-2 py-1 text-[11px] focus:outline-none focus:border-[var(--primary)]/60"
                >
                  <option value="admin">{PERMISSION_LABELS.admin}</option>
                  <option value="staff">{PERMISSION_LABELS.staff}</option>
                  <option value="affiliate">{PERMISSION_LABELS.affiliate}</option>
                </select>
              </td>
              <td className="px-3 py-2 text-right">
                <button
                  type="button"
                  onClick={create}
                  disabled={busy || !draftName.trim()}
                  className="text-xs font-semibold px-3 py-1 rounded-md border border-[var(--border)] hover:border-[var(--primary)]/40 disabled:opacity-40"
                >
                  Add
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      {err && <p className="text-[11px] text-[#f87171]">{err}</p>}
      <p className="text-[10px] text-[var(--text-dim)] italic">
        Access controls which app(s) a role can sign into. Click a role name to rename. Delete is blocked while any staff member uses the role.
      </p>
    </section>
  );
}

// ── Styled role picker (replaces the native <select>) ──────────

function RolePicker({
  roles, value, onChange, label, compact,
}: { roles: Role[]; value: string; onChange: (v: string) => void; label?: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; minWidth: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setMounted(true); }, []);

  // Recompute menu position when opening, and on scroll / resize. Position
  // is `fixed` so parent overflow doesn't clip it. We measure the button
  // and place the menu directly below.
  useEffect(() => {
    if (!open) return;
    const place = () => {
      const r = btnRef.current?.getBoundingClientRect();
      if (!r) return;
      setPos({ top: r.bottom + 4, left: r.left, minWidth: Math.max(r.width, 140) });
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open]);

  // Click-outside to close.
  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      const t = e.target as Node;
      if (btnRef.current?.contains(t)) return;
      if (menuRef.current?.contains(t)) return;
      setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const menu = open && pos && mounted ? createPortal(
    <div
      ref={menuRef}
      style={{ position: "fixed", top: pos.top, left: pos.left, minWidth: pos.minWidth, zIndex: 10000 }}
      className="panel py-1 shadow-lg"
    >
      {roles.length === 0 ? (
        <p className="px-3 py-1.5 text-[11px] text-[var(--text-dim)] italic">No roles defined</p>
      ) : roles.map((r) => (
        <button
          key={r.id}
          type="button"
          onClick={() => { onChange(r.name); setOpen(false); }}
          className={`block w-full text-left px-3 py-1.5 text-xs hover:bg-[var(--bg-2)] ${r.name === value ? "text-[var(--primary)] font-semibold" : "text-[var(--text)]"}`}
        >
          {r.name}
        </button>
      ))}
    </div>,
    document.body,
  ) : null;

  const button = (
    <button
      ref={btnRef}
      type="button"
      onClick={() => setOpen((v) => !v)}
      className="tab-pill"
      style={{ padding: compact ? "3px 10px" : "6px 12px", fontSize: "11px" }}
      data-active={open}
    >
      {value || "(none)"}
      <span className="ml-1 text-[var(--text-dim)]">▾</span>
    </button>
  );

  if (label) {
    return (
      <div className="flex flex-col gap-1">
        <span className="text-[10px] uppercase tracking-wider text-[var(--text-dim)]">{label}</span>
        {button}
        {menu}
      </div>
    );
  }
  return <>{button}{menu}</>;
}
