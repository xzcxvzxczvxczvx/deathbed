"use client";

import { useEffect, useMemo, useState } from "react";
import type { Product, Category } from "@/db/schema";

type Draft = {
  description: string;
  instructions: string;
  inStock: boolean;
  price: string;
  dirty: boolean;
  saving: boolean;
  saved?: boolean;
  err?: string | null;
};

export default function InventoryEditor({
  products,
  categories,
  keyCounts,
}: {
  products: Product[];
  categories: Category[];
  keyCounts: Record<string, number>;
}) {
  const [filterCat, setFilterCat] = useState<string>("all");
  const [search, setSearch] = useState("");
  // Global view density. Compact shows just the header row per card;
  // expanded reveals the editable description / instructions / save bar.
  const [viewMode, setViewMode] = useState<"compact" | "expanded">("compact");
  // In compact view, each card can pop open a specific field inline so the
  // worker can edit without leaving the dense list. Keyed by product id;
  // value is which field's textarea is currently expanded.
  const [openField, setOpenField] = useState<Record<string, "description" | "instructions" | null>>({});
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() => {
    const init: Record<string, Draft> = {};
    for (const p of products) {
      init[p.id] = {
        description: p.description ?? "",
        instructions: p.instructions ?? "",
        inStock: p.inStock,
        price: String(p.price),
        dirty: false,
        saving: false,
      };
    }
    return init;
  });

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: products.length };
    for (const p of products) {
      if (p.categoryId) c[p.categoryId] = (c[p.categoryId] ?? 0) + 1;
    }
    return c;
  }, [products]);

  const filtered = useMemo(() => {
    return products.filter((p) => {
      const cOk = filterCat === "all" || p.categoryId === filterCat;
      const sOk = !search ||
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.id.toLowerCase().includes(search.toLowerCase());
      return cOk && sOk;
    });
  }, [products, filterCat, search]);

  // Keyboard nav over the visible products. Enter pops the description
  // editor open on the focused card.
  const [sel, setSel] = useState(-1);
  useEffect(() => { setSel(-1); }, [filterCat, search]);

  function update(id: string, patch: Partial<Draft>) {
    setDrafts((prev) => ({ ...prev, [id]: { ...prev[id], ...patch, dirty: true, saved: false, err: null } }));
  }

  async function save(id: string) {
    const d = drafts[id];
    if (!d) return;
    setDrafts((prev) => ({ ...prev, [id]: { ...prev[id], saving: true, err: null, saved: false } }));
    try {
      const r = await fetch(`/api/products/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: d.description,
          instructions: d.instructions,
          inStock: d.inStock,
          price: d.price,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setDrafts((prev) => ({
          ...prev,
          [id]: { ...prev[id], saving: false, err: j?.error || `Save failed (${r.status})` },
        }));
        return;
      }
      setDrafts((prev) => ({
        ...prev,
        [id]: { ...prev[id], saving: false, dirty: false, saved: true, err: null },
      }));
    } catch {
      setDrafts((prev) => ({
        ...prev,
        [id]: { ...prev[id], saving: false, err: "Network error. Try again." },
      }));
    }
  }

  function reset(id: string) {
    const p = products.find((x) => x.id === id);
    if (!p) return;
    setDrafts((prev) => ({
      ...prev,
      [id]: {
        description: p.description ?? "",
        instructions: p.instructions ?? "",
        inStock: p.inStock,
        price: String(p.price),
        dirty: false,
        saving: false,
      },
    }));
  }

  async function removeProduct(id: string, name: string) {
    if (!confirm(`Delete "${name}"? This cannot be undone.`)) return;
    try {
      const r = await fetch(`/api/products/${id}`, { method: "DELETE" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        alert(j?.error || `Delete failed (${r.status})`);
        return;
      }
      window.location.reload();
    } catch {
      alert("Network error. Try again.");
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (!filtered.length) return;
      if (e.key === "j") {
        e.preventDefault();
        setSel((i) => Math.min(filtered.length - 1, i < 0 ? 0 : i + 1));
      } else if (e.key === "k") {
        e.preventDefault();
        setSel((i) => Math.max(0, i < 0 ? 0 : i - 1));
      } else if (e.key === "Enter" && sel >= 0 && sel < filtered.length) {
        e.preventDefault();
        const id = filtered[sel].id;
        setOpenField((s) => ({ ...s, [id]: s[id] ? null : "description" }));
      } else if (e.key === "Escape") {
        setSel(-1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [filtered, sel]);

  // ── New product form state ──
  const [creating, setCreating] = useState(false);
  const blankNew = {
    id: "",
    name: "",
    price: "",
    categoryId: categories[0]?.id ?? "",
    durationTag: "",
    description: "",
    instructions: "",
    imageUrl: "",
    inStock: true,
  };
  const [newProd, setNewProd] = useState(blankNew);
  const [newSaving, setNewSaving] = useState(false);
  const [newErr, setNewErr] = useState<string | null>(null);

  // ── Category management state ──
  // Single panel toggle that exposes "new" + "edit existing" + "delete".
  const [managingCats, setManagingCats] = useState(false);
  const [newCat, setNewCat] = useState({ id: "", name: "", sortOrder: "" });
  const [newCatSaving, setNewCatSaving] = useState(false);
  const [newCatErr, setNewCatErr] = useState<string | null>(null);
  // Per-row edit drafts so each category renames independently.
  type CatDraft = { name: string; sortOrder: string; dirty: boolean; saving: boolean; saved?: boolean; err?: string | null };
  const [catDrafts, setCatDrafts] = useState<Record<string, CatDraft>>(() => {
    const init: Record<string, CatDraft> = {};
    for (const c of categories) {
      init[c.id] = { name: c.name, sortOrder: String(c.sortOrder), dirty: false, saving: false };
    }
    return init;
  });
  function updateCatDraft(id: string, patch: Partial<CatDraft>) {
    setCatDrafts((p) => ({ ...p, [id]: { ...p[id], ...patch, dirty: true, saved: false, err: null } }));
  }
  async function saveCat(id: string) {
    const d = catDrafts[id];
    if (!d) return;
    setCatDrafts((p) => ({ ...p, [id]: { ...p[id], saving: true, err: null } }));
    try {
      const r = await fetch(`/api/categories/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: d.name, sortOrder: Number(d.sortOrder) || 0 }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setCatDrafts((p) => ({ ...p, [id]: { ...p[id], saving: false, err: j?.error || `Save failed` } })); return; }
      setCatDrafts((p) => ({ ...p, [id]: { ...p[id], saving: false, dirty: false, saved: true, err: null } }));
    } catch {
      setCatDrafts((p) => ({ ...p, [id]: { ...p[id], saving: false, err: "Network error" } }));
    }
  }
  async function deleteCat(id: string, name: string) {
    if (!confirm(`Delete category "${name}"? This only works if no products are in it.`)) return;
    try {
      const r = await fetch(`/api/categories/${id}`, { method: "DELETE" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { alert(j?.error || `Delete failed (${r.status})`); return; }
      window.location.reload();
    } catch {
      alert("Network error. Try again.");
    }
  }

  async function submitNewCategory() {
    setNewCatErr(null);
    setNewCatSaving(true);
    try {
      const r = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: newCat.id,
          name: newCat.name,
          sortOrder: newCat.sortOrder ? Number(newCat.sortOrder) : undefined,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setNewCatErr(j?.error || `Create failed (${r.status})`); return; }
      setNewCat({ id: "", name: "", sortOrder: "" });
      setManagingCats(false);
      window.location.reload();
    } catch {
      setNewCatErr("Network error. Try again.");
    } finally {
      setNewCatSaving(false);
    }
  }

  async function submitNew() {
    setNewErr(null);
    setNewSaving(true);
    try {
      const r = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newProd),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setNewErr(j?.error || `Create failed (${r.status})`);
        return;
      }
      setNewProd(blankNew);
      setCreating(false);
      window.location.reload();
    } catch {
      setNewErr("Network error. Try again.");
    } finally {
      setNewSaving(false);
    }
  }

  return (
    <>
      <div className="flex flex-wrap gap-1.5 mb-4">
        <button
          type="button"
          onClick={() => setFilterCat("all")}
          data-active={filterCat === "all"}
          className="tab-pill"
        >
          All
          <span className="tab-count">{counts.all}</span>
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setFilterCat(c.id)}
            data-active={filterCat === c.id}
            className="tab-pill"
          >
            {c.name}
            <span className="tab-count">{counts[c.id] ?? 0}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => { setManagingCats((v) => !v); setNewCatErr(null); }}
          title="Manage categories"
          className="tab-pill"
          style={{ minWidth: 36, padding: "8px 12px" }}
        >
          {managingCats ? "× close" : "⚙ manage"}
        </button>
      </div>

      {managingCats && (
        <div className="panel p-4 mb-4 flex flex-col gap-4">
          <header className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[var(--text)]">Manage categories</h2>
            <span className="text-[10px] text-[var(--text-dim)]">Shows up as a tab on the customer shop too.</span>
          </header>

          {/* New category row */}
          <div className="flex flex-col gap-2 panel-quiet p-3">
            <p className="text-[10px] uppercase tracking-wider text-[var(--text-dim)] font-bold">Add new</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <NewField label="Slug (id)" hint="e.g. game-passes">
                <input
                  value={newCat.id}
                  onChange={(e) => setNewCat((p) => ({ ...p, id: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") }))}
                  placeholder="game-passes"
                  className="w-full px-3 py-2 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-sm font-mono text-[var(--text)] focus:outline-none focus:border-[var(--primary)]/60"
                />
              </NewField>
              <NewField label="Name">
                <input
                  value={newCat.name}
                  onChange={(e) => setNewCat((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Game Passes"
                  className="w-full px-3 py-2 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)] focus:outline-none focus:border-[var(--primary)]/60"
                />
              </NewField>
              <NewField label="Sort order (optional)" hint="Lower numbers come first.">
                <input
                  value={newCat.sortOrder}
                  onChange={(e) => setNewCat((p) => ({ ...p, sortOrder: e.target.value.replace(/[^0-9-]/g, "") }))}
                  placeholder="10"
                  className="w-full px-3 py-2 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-sm font-mono text-[var(--text)] focus:outline-none focus:border-[var(--primary)]/60"
                />
              </NewField>
            </div>
            <div className="flex items-center gap-3 justify-end">
              {newCatErr && <span className="text-xs text-[#fbbf24] mr-auto">{newCatErr}</span>}
              <button
                type="button"
                onClick={submitNewCategory}
                disabled={newCatSaving || !newCat.id || !newCat.name}
                className="text-xs font-semibold px-4 py-1.5 rounded-md bg-[var(--primary)]/15 border border-[var(--primary)]/40 text-[var(--primary)] hover:bg-[var(--primary)]/25 disabled:opacity-40"
              >
                {newCatSaving ? "Creating…" : "Create"}
              </button>
            </div>
          </div>

          {/* Existing categories — edit name / sort order / delete */}
          <div className="flex flex-col gap-2">
            <p className="text-[10px] uppercase tracking-wider text-[var(--text-dim)] font-bold">Existing</p>
            <div className="flex flex-col gap-2">
              {categories.map((c) => {
                const cd = catDrafts[c.id] ?? { name: c.name, sortOrder: String(c.sortOrder), dirty: false, saving: false };
                const productCount = counts[c.id] ?? 0;
                return (
                  <div key={c.id} className="panel-quiet p-3 flex items-center gap-3 flex-wrap">
                    <span className="font-mono text-[11px] text-[var(--text-dim)] shrink-0 min-w-[120px]">{c.id}</span>
                    <input
                      value={cd.name}
                      onChange={(e) => updateCatDraft(c.id, { name: e.target.value })}
                      className="flex-1 min-w-[180px] px-2 py-1.5 rounded bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)] focus:outline-none focus:border-[var(--primary)]/60"
                    />
                    <label className="inline-flex items-center gap-1.5 shrink-0 text-[10px] uppercase tracking-wider text-[var(--text-dim)]">
                      sort
                      <input
                        value={cd.sortOrder}
                        onChange={(e) => updateCatDraft(c.id, { sortOrder: e.target.value.replace(/[^0-9-]/g, "") })}
                        className="w-16 px-2 py-1 rounded bg-[var(--bg)] border border-[var(--border)] text-xs font-mono text-right text-[var(--text)] focus:outline-none focus:border-[var(--primary)]/60"
                      />
                    </label>
                    <span className="shrink-0 text-[10px] text-[var(--text-dim)]">{productCount} product{productCount === 1 ? "" : "s"}</span>
                    <div className="shrink-0 flex items-center gap-2">
                      {cd.err && <span className="text-[11px] text-[#fbbf24]">{cd.err}</span>}
                      {cd.saved && !cd.err && <span className="text-[11px] text-[#4ade80]">Saved.</span>}
                      {cd.dirty && !cd.saving && <span className="text-[11px] text-[var(--primary)]">unsaved</span>}
                      <button
                        type="button"
                        onClick={() => deleteCat(c.id, c.name)}
                        disabled={productCount > 0}
                        title={productCount > 0 ? "Move or delete products first" : "Delete category"}
                        className="text-xs font-semibold px-3 py-1.5 rounded-md text-[#f87171] hover:bg-[#f87171]/10 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => saveCat(c.id)}
                        disabled={!cd.dirty || cd.saving}
                        className="text-xs font-semibold px-3 py-1.5 rounded-md bg-[var(--primary)]/15 border border-[var(--primary)]/40 text-[var(--primary)] hover:bg-[var(--primary)]/25 disabled:opacity-40"
                      >
                        {cd.saving ? "Saving…" : "Save"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <div className="flex gap-3 mb-5 flex-wrap items-center">
        <label className="search-wrap">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input
            placeholder="Search by name or product id…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="search-input"
          />
        </label>
        <span className="text-xs text-[var(--text-dim)] ml-1">
          {filtered.length} {filtered.length === 1 ? "product" : "products"}
        </span>

        <button
          type="button"
          onClick={() => { setCreating((v) => !v); setNewErr(null); }}
          className="ml-auto text-xs font-semibold px-3 py-1.5 rounded-lg bg-[var(--primary)]/15 border border-[var(--primary)]/40 text-[var(--primary)] hover:bg-[var(--primary)]/25 inline-flex items-center gap-1.5"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          {creating ? "Close new product" : "New product"}
        </button>

        {/* Global density toggle — flips every card between header-only and
            the full editable form. */}
        <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--bg-3)] overflow-hidden">
          <button
            type="button"
            onClick={() => setViewMode("compact")}
            aria-pressed={viewMode === "compact"}
            className={`px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 ${
              viewMode === "compact"
                ? "bg-[var(--primary)]/15 text-[var(--primary)]"
                : "text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
            Compact
          </button>
          <button
            type="button"
            onClick={() => setViewMode("expanded")}
            aria-pressed={viewMode === "expanded"}
            className={`px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 border-l border-[var(--border)] ${
              viewMode === "expanded"
                ? "bg-[var(--primary)]/15 text-[var(--primary)]"
                : "text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/></svg>
            Expanded
          </button>
        </div>
      </div>

      {creating && (
        <div className="panel p-5 mb-4 flex flex-col gap-3">
          <header className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[var(--text)]">New product</h2>
            <span className="text-[10px] text-[var(--text-dim)]">All fields except description/instructions/image required.</span>
          </header>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <NewField label="Slug (id)" hint="lowercase letters, digits, dashes (e.g. nitro-6mo)">
              <input
                value={newProd.id}
                onChange={(e) => setNewProd((p) => ({ ...p, id: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") }))}
                placeholder="nitro-6mo"
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-sm font-mono text-[var(--text)] focus:outline-none focus:border-[var(--primary)]/60"
              />
            </NewField>
            <NewField label="Name">
              <input
                value={newProd.name}
                onChange={(e) => setNewProd((p) => ({ ...p, name: e.target.value }))}
                placeholder="Discord Nitro · 6 Months"
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)] focus:outline-none focus:border-[var(--primary)]/60"
              />
            </NewField>
            <NewField label="Price (USD)">
              <input
                value={newProd.price}
                onChange={(e) => setNewProd((p) => ({ ...p, price: e.target.value }))}
                placeholder="9.99"
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-sm font-mono text-[var(--text)] focus:outline-none focus:border-[var(--primary)]/60"
              />
            </NewField>
            <NewField label="Category">
              <select
                value={newProd.categoryId}
                onChange={(e) => setNewProd((p) => ({ ...p, categoryId: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)] focus:outline-none focus:border-[var(--primary)]/60"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </NewField>
            <NewField label="Duration tag (optional)" hint='Used to filter Nitro/Boost sub-pills, e.g. "1mo", "3mo".'>
              <input
                value={newProd.durationTag}
                onChange={(e) => setNewProd((p) => ({ ...p, durationTag: e.target.value }))}
                placeholder="1mo"
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-sm font-mono text-[var(--text)] focus:outline-none focus:border-[var(--primary)]/60"
              />
            </NewField>
            <NewField label="Image URL (optional)">
              <input
                value={newProd.imageUrl}
                onChange={(e) => setNewProd((p) => ({ ...p, imageUrl: e.target.value }))}
                placeholder="https://…/logo.png"
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)] focus:outline-none focus:border-[var(--primary)]/60"
              />
            </NewField>
            <NewField label="Description (optional)" full>
              <textarea
                rows={3}
                value={newProd.description}
                onChange={(e) => setNewProd((p) => ({ ...p, description: e.target.value }))}
                placeholder="Shown on the product card / modal."
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)] focus:outline-none focus:border-[var(--primary)]/60 resize-y"
              />
            </NewField>
            <NewField label="Delivery instructions (optional)" full>
              <textarea
                rows={3}
                value={newProd.instructions}
                onChange={(e) => setNewProd((p) => ({ ...p, instructions: e.target.value }))}
                placeholder="Shown on /shop/[uuid] after fulfillment."
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)] focus:outline-none focus:border-[var(--primary)]/60 resize-y"
              />
            </NewField>
          </div>
          <div className="flex items-center gap-3 border-t border-[var(--border)] pt-3">
            <label className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={newProd.inStock}
                onChange={(e) => setNewProd((p) => ({ ...p, inStock: e.target.checked }))}
                className="w-4 h-4 accent-[var(--primary)] cursor-pointer"
              />
              In stock on launch
            </label>
            <div className="ml-auto flex items-center gap-2">
              {newErr && <span className="text-xs text-[#fbbf24]">{newErr}</span>}
              <button
                type="button"
                onClick={() => { setCreating(false); setNewProd(blankNew); setNewErr(null); }}
                className="text-xs font-semibold px-3 py-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={submitNew}
                disabled={newSaving}
                className="text-xs font-semibold px-4 py-1.5 rounded-md bg-[var(--primary)]/15 border border-[var(--primary)]/40 text-[var(--primary)] hover:bg-[var(--primary)]/25 disabled:opacity-40"
              >
                {newSaving ? "Creating…" : "Create product"}
              </button>
            </div>
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="panel p-10 text-center text-[var(--text-dim)]">No products match.</div>
      ) : (
        <div className="flex flex-col gap-3">
          {filtered.map((p, idx) => {
            const focused = idx === sel;
            const d = drafts[p.id];
            if (!d) return null;
            const cat = categories.find((c) => c.id === p.categoryId);
            const keys = keyCounts[p.id] ?? 0;

            // Popout strip — same shape in both view modes: "Edit description"
            // / "Edit instructions" buttons that open an inline textarea, plus
            // Save / Reset / status indicators on the right.
            const which = openField[p.id] ?? null;
            const fieldLabel = which === "description"
              ? "Description"
              : which === "instructions"
              ? "Delivery instructions"
              : null;
            const fieldHint = which === "description"
              ? "Shown on the product card / modal."
              : which === "instructions"
              ? "Shown on /shop/[uuid] after fulfillment."
              : null;
            const fieldValue = which === "description"
              ? d.description
              : which === "instructions"
              ? d.instructions
              : "";
            const setFieldValue = (v: string) => {
              if (which === "description") update(p.id, { description: v });
              else if (which === "instructions") update(p.id, { instructions: v });
            };
            const editorStrip = (
              <div className="flex flex-col gap-2 border-t border-[var(--border)] pt-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setOpenField((s) => ({ ...s, [p.id]: which === "description" ? null : "description" }))}
                    aria-pressed={which === "description"}
                    className={`text-xs font-semibold px-3 py-1.5 rounded-md inline-flex items-center gap-1.5 border transition-colors ${
                      which === "description"
                        ? "bg-[var(--primary)]/15 border-[var(--primary)]/40 text-[var(--primary)]"
                        : "bg-[var(--bg)] border-[var(--border-2)] text-[var(--text-muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {which === "description" ? "Close" : "Edit"} description
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpenField((s) => ({ ...s, [p.id]: which === "instructions" ? null : "instructions" }))}
                    aria-pressed={which === "instructions"}
                    className={`text-xs font-semibold px-3 py-1.5 rounded-md inline-flex items-center gap-1.5 border transition-colors ${
                      which === "instructions"
                        ? "bg-[var(--primary)]/15 border-[var(--primary)]/40 text-[var(--primary)]"
                        : "bg-[var(--bg)] border-[var(--border-2)] text-[var(--text-muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {which === "instructions" ? "Close" : "Edit"} instructions
                  </button>
                  <div className="ml-auto text-xs flex items-center gap-2">
                    {d.err && <span className="text-[#fbbf24]">{d.err}</span>}
                    {d.saved && !d.err && <span className="text-[#4ade80]">Saved.</span>}
                    {d.dirty && !d.saving && <span className="text-[var(--primary)]">unsaved</span>}
                    <button
                      type="button"
                      onClick={() => removeProduct(p.id, p.name)}
                      className="text-xs font-semibold px-3 py-1.5 rounded-md text-[#f87171] hover:bg-[#f87171]/10"
                      title="Delete product"
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => reset(p.id)}
                      disabled={!d.dirty || d.saving}
                      className="text-xs font-semibold px-3 py-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text)] disabled:opacity-40"
                    >
                      Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => save(p.id)}
                      disabled={!d.dirty || d.saving}
                      className="text-xs font-semibold px-4 py-1.5 rounded-md bg-[var(--primary)]/15 border border-[var(--primary)]/40 text-[var(--primary)] hover:bg-[var(--primary)]/25 disabled:opacity-40"
                    >
                      {d.saving ? "Saving…" : "Save"}
                    </button>
                  </div>
                </div>
                {which && (
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <label className="text-[10px] uppercase tracking-wider text-[var(--text-dim)] font-bold">{fieldLabel}</label>
                      {fieldHint && <span className="text-[10px] text-[var(--text-dim)]">{fieldHint}</span>}
                    </div>
                    <textarea
                      autoFocus
                      rows={which === "instructions" ? 5 : 3}
                      value={fieldValue}
                      onChange={(e) => setFieldValue(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)] focus:outline-none focus:border-[var(--primary)]/60 leading-relaxed resize-y"
                    />
                  </div>
                )}
              </div>
            );

            // ── Compact: inbox-style single dense row, with the editor strip
            // popping out below when any action button is pressed.
            if (viewMode === "compact") {
              const editing = !!openField[p.id] || d.dirty;
              return (
                <article key={p.id} onMouseEnter={() => setSel(idx)} className={`panel px-3 py-2 flex flex-col gap-2 ${focused ? "border-[var(--primary)]/60 shadow-[0_0_0_1px_var(--primary)]/20" : ""}`}>
                  <div className="flex items-center gap-3 text-xs">
                    <span className="font-mono text-[var(--text-muted)] shrink-0">{p.id}</span>
                    {cat && <span className="pill pill-zinc text-[10px] shrink-0">{cat.name}</span>}
                    <span className={`pill ${d.inStock ? "pill-green" : "pill-red"} text-[10px] shrink-0`}>
                      {d.inStock ? "in" : "out"}
                    </span>
                    <span className={`pill ${keys > 0 ? "pill-blue" : "pill-amber"} text-[10px] shrink-0`}>
                      {keys} key{keys === 1 ? "" : "s"}
                    </span>
                    <span className="flex-1 min-w-0 truncate text-[var(--text)]" title={p.name}>{p.name}</span>
                    <label className="inline-flex items-center gap-1.5 shrink-0 cursor-pointer select-none text-[var(--text-muted)]" title="Toggle in-stock">
                      <input
                        type="checkbox"
                        checked={d.inStock}
                        onChange={(e) => update(p.id, { inStock: e.target.checked })}
                        className="w-3.5 h-3.5 accent-[var(--primary)] cursor-pointer"
                      />
                    </label>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-[var(--text-dim)]">$</span>
                      <input
                        value={d.price}
                        onChange={(e) => update(p.id, { price: e.target.value })}
                        className="w-16 px-1.5 py-0.5 rounded bg-[var(--bg)] border border-[var(--border)] text-xs font-mono text-right focus:outline-none focus:border-[var(--primary)]/60"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setOpenField((s) => ({ ...s, [p.id]: s[p.id] ? null : "description" }))}
                      className="shrink-0 text-xs font-semibold px-3 py-1 rounded-md bg-[var(--primary)]/15 border border-[var(--primary)]/40 text-[var(--primary)] hover:bg-[var(--primary)]/25"
                    >
                      {editing ? "Close" : "Edit"}
                    </button>
                  </div>
                  {(!!openField[p.id] || d.dirty || d.saved) && editorStrip}
                </article>
              );
            }

            // ── Expanded: full header card + editor strip below.
            return (
              <article key={p.id} onMouseEnter={() => setSel(idx)} className={`panel p-5 flex flex-col gap-4 ${focused ? "border-[var(--primary)]/60 shadow-[0_0_0_1px_var(--primary)]/20" : ""}`}>
                <header className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="flex flex-col gap-1 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      {cat && <span className="pill pill-zinc">{cat.name}</span>}
                      {d.inStock
                        ? <span className="pill pill-green">In stock</span>
                        : <span className="pill pill-red">Out of stock</span>}
                      <span className={`pill ${keys > 0 ? "pill-blue" : "pill-amber"}`}>
                        {keys} key{keys === 1 ? "" : "s"} in pool
                      </span>
                      {p.durationTag && <span className="pill pill-purple">{p.durationTag}</span>}
                    </div>
                    <h2 className="text-base font-bold text-[var(--text)] leading-tight">{p.name}</h2>
                    <p className="text-[11px] font-mono text-[var(--text-dim)]">{p.id}</p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <label className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={d.inStock}
                        onChange={(e) => update(p.id, { inStock: e.target.checked })}
                        className="w-4 h-4 accent-[var(--primary)] cursor-pointer"
                      />
                      In stock
                    </label>
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-[var(--text-dim)]">$</span>
                      <input
                        value={d.price}
                        onChange={(e) => update(p.id, { price: e.target.value })}
                        className="w-20 px-2 py-1.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-sm font-mono text-right focus:outline-none focus:border-[var(--primary)]/60"
                      />
                    </div>
                  </div>
                </header>

                {editorStrip}
              </article>
            );

          })}
        </div>
      )}
    </>
  );
}

function NewField({
  label,
  hint,
  full,
  children,
}: {
  label: string;
  hint?: string;
  full?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={`flex flex-col gap-1 ${full ? "md:col-span-2" : ""}`}>
      <div className="flex items-baseline justify-between gap-3">
        <label className="text-[10px] uppercase tracking-wider text-[var(--text-dim)] font-bold">{label}</label>
        {hint && <span className="text-[10px] text-[var(--text-dim)]">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function Field({
  label,
  hint,
  value,
  onChange,
  rows = 3,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label className="text-[10px] uppercase tracking-wider text-[var(--text-dim)] font-bold">{label}</label>
        {hint && <span className="text-[10px] text-[var(--text-dim)]">{hint}</span>}
      </div>
      <textarea
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-sm text-[var(--text)] focus:outline-none focus:border-[var(--primary)]/60 leading-relaxed resize-y"
      />
    </div>
  );
}
