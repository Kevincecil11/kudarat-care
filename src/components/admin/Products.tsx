"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { mapSheet, readSheet, slugify, type SheetProduct } from "@/lib/admin/sheet";
import { resolveMedia } from "@/lib/media-resolve";
import { formatINR } from "@/lib/format";
import { Icon } from "../Icon";
import { errText, uploadPublic, type Db, type Flash, type SectionProps } from "./shared";
import "./products-admin.css";

type Cat = { id: string; slug: string; name: string };
type Row = {
  id: string;
  slug: string;
  name: string;
  category_id: string | null;
  sub_category: string;
  size: string;
  short_description: string;
  description: string;
  key_ingredients: string[];
  how_to_use: string[];
  mrp: number;
  price: number;
  stock: number;
  images: string[];
  sku: string | null;
  hsn_code: string | null;
  gst_rate: number;
  is_active: boolean;
  is_featured: boolean;
  is_sample: boolean;
  sort_order: number;
};
type Filter = "all" | "live" | "hidden" | "low" | "out" | "sample";

const COLS =
  "id, slug, name, category_id, sub_category, size, short_description, description, key_ingredients, how_to_use, mrp, price, stock, images, sku, hsn_code, gst_rate, is_active, is_featured, is_sample, sort_order";
const LOW = 10;
const MAX_PHOTOS = 6;

const norm = (r: Row): Row => ({
  ...r,
  sub_category: r.sub_category ?? "",
  size: r.size ?? "",
  short_description: r.short_description ?? "",
  description: r.description ?? "",
  key_ingredients: Array.isArray(r.key_ingredients) ? r.key_ingredients : [],
  how_to_use: Array.isArray(r.how_to_use) ? r.how_to_use : [],
  images: Array.isArray(r.images) ? r.images : [],
  gst_rate: Number(r.gst_rate ?? 18),
});
const quick = (r: Row) => JSON.stringify([r.mrp, r.price, r.stock, r.is_active, r.is_featured]);
const n = (v: number) => (Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0);
const toInt = (v: string) => {
  const x = Math.round(Number(v));
  return Number.isFinite(x) && x > 0 ? x : 0;
};

function img(k: string | undefined): string {
  try {
    return resolveMedia(k || "botanical").small || "";
  } catch {
    return "";
  }
}

function stockState(stock: number) {
  if (stock <= 0) return { cls: "out", label: "Out of stock" };
  if (stock < LOW) return { cls: "low", label: `Low · ${stock} left` };
  return { cls: "ok", label: "In stock" };
}

function priceHint(mrp: number, price: number) {
  if (!mrp || !price) return { cls: "", text: "Add MRP and price" };
  if (price > mrp) return { cls: "is-bad", text: "Price is above MRP" };
  if (mrp > price) return { cls: "is-good", text: `Customer saves ${formatINR(mrp - price)} (${Math.round(((mrp - price) / mrp) * 100)}% off)` };
  return { cls: "", text: "No discount shown" };
}

function Switch({ checked, onChange, on, off, label }: { checked: boolean; onChange: (v: boolean) => void; on: string; off: string; label: string }) {
  return (
    <label className="pa-switch">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label={label} />
      <i aria-hidden="true" />
      <b>{checked ? on : off}</b>
    </label>
  );
}

export function Products({ db, flash }: SectionProps) {
  const [rows, setRows] = useState<Row[]>([]);
  const [orig, setOrig] = useState<Record<string, Row>>({});
  const [cats, setCats] = useState<Cat[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [catFilter, setCatFilter] = useState("");
  const [sort, setSort] = useState("order");
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [sheet, setSheet] = useState<{ products: SheetProduct[]; problems: string[] } | null>(null);

  const load = useCallback(async () => {
    const [p, c] = await Promise.all([db.from("products").select(COLS).order("sort_order").order("name"), db.from("categories").select("id, slug, name").order("sort_order")]);
    if (p.error) flash(errText(p.error));
    const list = ((p.data ?? []) as Row[]).map(norm);
    setRows(list);
    setOrig(Object.fromEntries(list.map((r) => [r.id, r])));
    setCats((c.data ?? []) as Cat[]);
    setLoaded(true);
  }, [db, flash]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db]);

  const changed = useMemo(() => rows.filter((r) => orig[r.id] && quick(orig[r.id]) !== quick(r)), [rows, orig]);

  // Warn before closing the tab with unsaved price or stock edits.
  useEffect(() => {
    if (!changed.length) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed.length]);

  const set = (id: string, patch: Partial<Row>) => setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const catName = (id: string | null) => cats.find((c) => c.id === id)?.name ?? "";

  const applySaved = (row: Row) => {
    setRows((prev) => (prev.some((r) => r.id === row.id) ? prev.map((r) => (r.id === row.id ? row : r)) : [...prev, row]));
    setOrig((prev) => ({ ...prev, [row.id]: row }));
  };

  const saveQuick = async () => {
    const bad = changed.find((r) => r.price > r.mrp);
    if (bad) return flash(`${bad.name}: selling price can't be above MRP`);
    setBusy(true);
    try {
      for (const r of changed) {
        const { error } = await db.from("products").update({ mrp: r.mrp, price: r.price, stock: r.stock, is_active: r.is_active, is_featured: r.is_featured }).eq("id", r.id);
        if (error) throw error;
      }
      setOrig((prev) => ({ ...prev, ...Object.fromEntries(changed.map((r) => [r.id, r])) }));
      flash(`Saved ${changed.length} product${changed.length === 1 ? "" : "s"}`);
    } catch (e) {
      flash(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const discard = () =>
    setRows((prev) =>
      prev.map((r) => {
        const o = orig[r.id];
        return o ? { ...r, mrp: o.mrp, price: o.price, stock: o.stock, is_active: o.is_active, is_featured: o.is_featured } : r;
      }),
    );

  const hideSamples = async () => {
    if (!window.confirm("Hide all sample products from the website? You can switch any of them back on later.")) return;
    const { error } = await db.from("products").update({ is_active: false }).eq("is_sample", true);
    if (error) return flash(errText(error));
    flash("Sample products hidden");
    await load();
  };

  const pickSheet = async (file: File | undefined) => {
    if (!file) return;
    try {
      setSheet(mapSheet(await readSheet(file)));
    } catch (e) {
      flash(errText(e));
    }
  };

  const importSheet = async () => {
    if (!sheet?.products.length) return;
    setBusy(true);
    try {
      const catMap = new Map<string, string>();
      cats.forEach((c) => {
        catMap.set(c.slug, c.id);
        catMap.set(c.name.toLowerCase(), c.id);
      });
      const names = Array.from(new Set(sheet.products.map((p) => p.category).filter(Boolean)));
      for (const name of names) {
        if (catMap.has(name.toLowerCase()) || catMap.has(slugify(name))) continue;
        const { data, error } = await db.from("categories").insert({ slug: slugify(name), name, sort_order: cats.length }).select("id").single();
        if (error) throw error;
        catMap.set(name.toLowerCase(), (data as { id: string }).id);
      }
      const payload = sheet.products.map((p, i) => {
        const { category, ...rest } = p;
        const categoryId = category ? catMap.get(category.toLowerCase()) ?? catMap.get(slugify(category)) ?? null : null;
        return { ...rest, category_id: categoryId, is_sample: false, is_active: true, sort_order: i };
      });
      const { error } = await db.from("products").upsert(payload, { onConflict: "slug" });
      if (error) throw error;
      flash(`Imported ${payload.length} products. Open each one to add photos.`);
      setSheet(null);
      setShowImport(false);
      await load();
    } catch (e) {
      flash(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const counts = useMemo(() => {
    const live = rows.filter((r) => r.is_active).length;
    return {
      all: rows.length,
      live,
      hidden: rows.length - live,
      low: rows.filter((r) => r.stock > 0 && r.stock < LOW).length,
      out: rows.filter((r) => r.stock <= 0).length,
      sample: rows.filter((r) => r.is_sample).length,
      activeSamples: rows.filter((r) => r.is_sample && r.is_active).length,
      units: rows.reduce((s, r) => s + r.stock, 0),
      value: rows.reduce((s, r) => s + r.stock * r.price, 0),
    };
  }, [rows]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out = rows.filter((r) => {
      if (filter === "live" && !r.is_active) return false;
      if (filter === "hidden" && r.is_active) return false;
      if (filter === "low" && !(r.stock > 0 && r.stock < LOW)) return false;
      if (filter === "out" && r.stock > 0) return false;
      if (filter === "sample" && !r.is_sample) return false;
      if (catFilter && r.category_id !== catFilter) return false;
      if (q && ![r.name, r.sub_category, r.sku ?? ""].some((v) => v.toLowerCase().includes(q))) return false;
      return true;
    });
    // Sort by saved values so rows don't jump around while you type.
    const base = (r: Row) => orig[r.id] ?? r;
    if (sort === "stock") out.sort((a, b) => base(a).stock - base(b).stock);
    else if (sort === "price") out.sort((a, b) => base(b).price - base(a).price);
    else if (sort === "name") out.sort((a, b) => a.name.localeCompare(b.name));
    return out;
  }, [rows, orig, query, filter, catFilter, sort]);

  const tiles: { id: Filter; label: string; value: number | string; tone?: string }[] = [
    { id: "all", label: "All products", value: counts.all },
    { id: "live", label: "Live on site", value: counts.live },
    { id: "hidden", label: "Hidden", value: counts.hidden },
    { id: "low", label: `Low stock (under ${LOW})`, value: counts.low, tone: counts.low ? "warn" : undefined },
    { id: "out", label: "Out of stock", value: counts.out, tone: counts.out ? "bad" : undefined },
  ];

  return (
    <div className="admin-section">
      <div className="pa-head">
        <div>
          <h1>Products & stock</h1>
          <p className="muted">
            {counts.units} units in stock · stock value {formatINR(counts.value)} at selling price
          </p>
        </div>
        <div className="pa-head__acts">
          <button type="button" className="btn btn-ghost" onClick={() => setShowImport((v) => !v)}>
            <Icon name="upload" size={18} /> Import sheet
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>
            <Icon name="plus" size={18} /> Add product
          </button>
        </div>
      </div>

      <div className="pa-kpis" role="group" aria-label="Filter by stock status">
        {tiles.map((t) => (
          <button key={t.id} type="button" className={`pa-kpi${t.tone ? ` pa-kpi--${t.tone}` : ""}${filter === t.id ? " is-on" : ""}`} aria-pressed={filter === t.id} onClick={() => setFilter(t.id)}>
            <span>{t.label}</span>
            <b>{t.value}</b>
          </button>
        ))}
      </div>

      {showImport ? (
        <section className="card form pa-import">
          <div className="pa-import__hd">
            <h2 className="form__title">Import from a spreadsheet</h2>
            <button type="button" className="icon-btn" aria-label="Close import" onClick={() => setShowImport(false)}>
              <Icon name="close" size={20} />
            </button>
          </div>
          <p className="muted">
            Upload the Excel sheet (.xlsx) or a CSV with these columns: Product name, Category, Sub-category, MRP, Selling price, Stock, Size, Short description, Description, Key
            ingredients, How to use, SKU, HSN, GST. Products with the same name are updated, not duplicated.
          </p>
          <input type="file" className="input" accept=".xlsx,.csv" aria-label="Product sheet" onChange={(e) => void pickSheet(e.target.files?.[0])} />
          {sheet ? (
            <div>
              {sheet.problems.length ? (
                <ul className="notice">
                  {sheet.problems.slice(0, 8).map((p, i) => (
                    <li key={`${i}-${p}`}>{p}</li>
                  ))}
                </ul>
              ) : null}
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">Name</th>
                      <th scope="col">Category</th>
                      <th scope="col">MRP</th>
                      <th scope="col">Price</th>
                      <th scope="col">Stock</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sheet.products.slice(0, 50).map((p, i) => (
                      <tr key={`${i}-${p.slug}`}>
                        <th scope="row">{p.name}</th>
                        <td>{p.category || "None"}</td>
                        <td>{String(p.mrp)}</td>
                        <td>{String(p.price)}</td>
                        <td>{String(p.stock)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="admin-row-actions">
                <button type="button" className="btn btn-primary" disabled={busy || !sheet.products.length} onClick={() => void importSheet()}>
                  {`Import ${sheet.products.length} products`}
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setSheet(null)}>
                  Cancel
                </button>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      <div className="pa-toolbar">
        <label className="pa-search">
          <Icon name="search" size={18} />
          <input className="input input--sm" type="search" placeholder="Search by name, type or SKU" aria-label="Search products" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <select className="input input--sm" aria-label="Category" value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
          <option value="">All categories</option>
          {cats.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select className="input input--sm" aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="order">Catalogue order</option>
          <option value="stock">Stock: lowest first</option>
          <option value="price">Price: highest first</option>
          <option value="name">Name: A to Z</option>
        </select>
        {counts.sample ? (
          <button type="button" className={filter === "sample" ? "chip is-on" : "chip"} aria-pressed={filter === "sample"} onClick={() => setFilter(filter === "sample" ? "all" : "sample")}>
            Samples ({counts.sample})
          </button>
        ) : null}
        {counts.activeSamples ? (
          <button type="button" className="text-btn" onClick={() => void hideSamples()}>
            Hide all samples
          </button>
        ) : null}
      </div>

      {!loaded ? (
        <div className="empty" aria-busy="true">
          Loading…
        </div>
      ) : list.length ? (
        <div className="pa-list">
          {list.map((r) => {
            const dirty = Boolean(orig[r.id]) && quick(orig[r.id]) !== quick(r);
            const st = stockState(r.stock);
            const hint = priceHint(r.mrp, r.price);
            const t = img(r.images[0]);
            return (
              <article key={r.id} className={`pa-row${dirty ? " is-dirty" : ""}${r.is_active ? "" : " is-hidden"}`}>
                <button type="button" className="pa-thumb" style={t ? { backgroundImage: `url("${t}")` } : undefined} onClick={() => setEditing(r)} aria-label={`Edit ${r.name}`} />
                <div className="pa-name">
                  <button type="button" onClick={() => setEditing(r)}>
                    {r.name}
                  </button>
                  <small>{[catName(r.category_id), r.sub_category, r.size].filter(Boolean).join(" · ") || "No category"}</small>
                  <div className="pa-badges">
                    {r.is_sample ? <span className="tag tag--pending">Sample</span> : null}
                    {dirty ? <span className="tag tag--new">Unsaved</span> : null}
                  </div>
                </div>
                <div className="pa-price">
                  <div className="pa-money">
                    <label>
                      <span className="pa-label">Price</span>
                      <span className="pa-prefix">
                        <input
                          className={r.price > r.mrp ? "input input--sm is-warn" : "input input--sm"}
                          type="number"
                          inputMode="numeric"
                          min={0}
                          aria-label={`Selling price for ${r.name}`}
                          value={r.price}
                          onChange={(e) => set(r.id, { price: n(e.target.valueAsNumber) })}
                        />
                      </span>
                    </label>
                    <label>
                      <span className="pa-label">MRP</span>
                      <span className="pa-prefix">
                        <input className="input input--sm" type="number" inputMode="numeric" min={0} aria-label={`MRP for ${r.name}`} value={r.mrp} onChange={(e) => set(r.id, { mrp: n(e.target.valueAsNumber) })} />
                      </span>
                    </label>
                  </div>
                  <span className={`pa-hint ${hint.cls}`}>{hint.text}</span>
                </div>
                <div className="pa-stockcell">
                  <span className="pa-label">Stock</span>
                  <div className="pa-stock" role="group" aria-label={`Stock for ${r.name}`}>
                    <button type="button" aria-label={`One less ${r.name}`} disabled={r.stock <= 0} onClick={() => set(r.id, { stock: Math.max(0, r.stock - 1) })}>
                      <Icon name="minus" size={14} />
                    </button>
                    <input type="number" inputMode="numeric" min={0} aria-label={`Units in stock for ${r.name}`} value={r.stock} onChange={(e) => set(r.id, { stock: n(e.target.valueAsNumber) })} />
                    <button type="button" aria-label={`One more ${r.name}`} onClick={() => set(r.id, { stock: r.stock + 1 })}>
                      <Icon name="plus" size={14} />
                    </button>
                  </div>
                  <span className={`pa-pill pa-pill--${st.cls}`}>{st.label}</span>
                </div>
                <div className="pa-flags">
                  <Switch checked={r.is_active} onChange={(v) => set(r.id, { is_active: v })} on="Live" off="Hidden" label={`Show ${r.name} on the website`} />
                  <button
                    type="button"
                    className={r.is_featured ? "pa-star is-on" : "pa-star"}
                    aria-pressed={r.is_featured}
                    title={r.is_featured ? "Featured on the homepage" : "Not featured. Click to show it on the homepage"}
                    onClick={() => set(r.id, { is_featured: !r.is_featured })}
                  >
                    <Icon name="star" size={16} />
                    <span>{r.is_featured ? "Featured" : "Feature"}</span>
                  </button>
                </div>
                <button type="button" className="btn btn-ghost pa-edit" onClick={() => setEditing(r)}>
                  Edit
                </button>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="pa-empty">
          {rows.length ? (
            <p>No products match these filters.</p>
          ) : (
            <>
              <p>No products yet.</p>
              <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>
                Add your first product
              </button>
            </>
          )}
        </div>
      )}

      {changed.length ? (
        <div className="pa-savebar" role="status">
          <p>
            <b>{changed.length}</b> product{changed.length === 1 ? "" : "s"} with unsaved changes
          </p>
          <button type="button" className="btn btn-ghost" onClick={discard} disabled={busy}>
            Discard
          </button>
          <button type="button" className="btn btn-light" onClick={() => void saveQuick()} disabled={busy}>
            {busy ? "Saving…" : "Save changes"}
          </button>
        </div>
      ) : null}

      {editing ? (
        <ProductEditor
          db={db}
          flash={flash}
          cats={cats}
          setCats={setCats}
          rows={rows}
          initial={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(row, isNew) => {
            applySaved(row);
            setEditing(null);
            flash(isNew ? "Product added. Press Publish changes to put it on the website." : `${row.name} saved`);
          }}
          onDeleted={(id) => {
            setRows((prev) => prev.filter((r) => r.id !== id));
            setEditing(null);
            flash("Product deleted");
          }}
        />
      ) : null}
    </div>
  );
}

type Draft = {
  id: string | null;
  slug: string;
  name: string;
  category_id: string;
  sub_category: string;
  size: string;
  mrp: string;
  price: string;
  stock: string;
  short_description: string;
  description: string;
  ingredients: string;
  howto: string;
  sku: string;
  hsn_code: string;
  gst_rate: string;
  images: string[];
  is_active: boolean;
  is_featured: boolean;
  is_sample: boolean;
};

function toDraft(r: Row | null, cats: Cat[]): Draft {
  if (!r) {
    return {
      id: null,
      slug: "",
      name: "",
      category_id: cats[0]?.id ?? "",
      sub_category: "",
      size: "",
      mrp: "",
      price: "",
      stock: "",
      short_description: "",
      description: "",
      ingredients: "",
      howto: "",
      sku: "",
      hsn_code: "",
      gst_rate: "18",
      images: [],
      is_active: true,
      is_featured: false,
      is_sample: false,
    };
  }
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    category_id: r.category_id ?? "",
    sub_category: r.sub_category,
    size: r.size,
    mrp: String(r.mrp || ""),
    price: String(r.price || ""),
    stock: String(r.stock),
    short_description: r.short_description,
    description: r.description,
    ingredients: r.key_ingredients.join(", "),
    howto: r.how_to_use.join("\n"),
    sku: r.sku ?? "",
    hsn_code: r.hsn_code ?? "",
    gst_rate: String(r.gst_rate ?? 18),
    images: r.images,
    is_active: r.is_active,
    is_featured: r.is_featured,
    is_sample: r.is_sample,
  };
}

function ProductEditor({
  db,
  flash,
  cats,
  setCats,
  rows,
  initial,
  onClose,
  onSaved,
  onDeleted,
}: {
  db: Db;
  flash: Flash;
  cats: Cat[];
  setCats: (c: Cat[]) => void;
  rows: Row[];
  initial: Row | null;
  onClose: () => void;
  onSaved: (row: Row, isNew: boolean) => void;
  onDeleted: (id: string) => void;
}) {
  const [start] = useState(() => toDraft(initial, cats));
  const [d, setD] = useState<Draft>(start);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [newCat, setNewCat] = useState<string | null>(null);
  const dirty = JSON.stringify(d) !== JSON.stringify(start);
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const nameRef = useRef<HTMLInputElement>(null);

  const up = (patch: Partial<Draft>) => setD((prev) => ({ ...prev, ...patch }));
  const tryClose = () => {
    if (dirtyRef.current && !window.confirm("Close without saving your changes?")) return;
    closeRef.current();
  };

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.dispatchEvent(new CustomEvent("kc:scroll-lock", { detail: true }));
    nameRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") tryClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.dispatchEvent(new CustomEvent("kc:scroll-lock", { detail: false }));
      window.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mrp = toInt(d.mrp);
  const price = toInt(d.price);
  const stock = Math.max(0, Math.round(Number(d.stock) || 0));
  const hint = priceHint(mrp, price);
  const st = stockState(stock);

  const addPhotos = async (files: FileList | null) => {
    const room = MAX_PHOTOS - d.images.length;
    const list = Array.from(files ?? []).slice(0, Math.max(0, room));
    if (!list.length) {
      if (room <= 0) flash(`Up to ${MAX_PHOTOS} photos per product`);
      return;
    }
    setUploading(true);
    try {
      const folder = d.slug || slugify(d.name) || "product";
      const urls: string[] = [];
      for (const file of list) urls.push(await uploadPublic(db, "product-images", folder, file));
      setD((prev) => ({ ...prev, images: [...prev.images, ...urls] }));
    } catch (e) {
      flash(errText(e));
    } finally {
      setUploading(false);
    }
  };

  const movePhoto = (i: number) => setD((prev) => ({ ...prev, images: [prev.images[i], ...prev.images.filter((_, j) => j !== i)] }));
  const dropPhoto = (i: number) => setD((prev) => ({ ...prev, images: prev.images.filter((_, j) => j !== i) }));

  const addCategory = async () => {
    const name = (newCat ?? "").trim();
    if (!name) return;
    const { data, error } = await db.from("categories").insert({ slug: slugify(name), name, sort_order: cats.length }).select("id, slug, name").single();
    if (error) return flash(errText(error));
    const c = data as Cat;
    setCats([...cats, c]);
    up({ category_id: c.id });
    setNewCat(null);
  };

  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = d.name.trim();
    if (!name) return setErr("Add a product name.");
    if (!mrp) return setErr("Add the MRP.");
    if (!price) return setErr("Add the selling price.");
    if (price > mrp) return setErr("Selling price can't be above MRP.");
    setErr(null);
    setSaving(true);
    const payload = {
      name,
      category_id: d.category_id || null,
      sub_category: d.sub_category.trim(),
      size: d.size.trim(),
      mrp,
      price,
      stock,
      short_description: d.short_description.trim(),
      description: d.description.trim(),
      key_ingredients: d.ingredients
        .split(/[,;\n]+/)
        .map((x) => x.trim())
        .filter(Boolean),
      how_to_use: d.howto
        .split(/\n+/)
        .map((x) => x.trim())
        .filter(Boolean),
      sku: d.sku.trim() || null,
      hsn_code: d.hsn_code.trim() || null,
      gst_rate: Number.isFinite(Number(d.gst_rate)) && d.gst_rate !== "" ? Number(d.gst_rate) : 18,
      images: d.images.length ? d.images : ["botanical"],
      is_active: d.is_active,
      is_featured: d.is_featured,
      is_sample: d.is_sample,
    };
    try {
      let slug = d.slug;
      if (!d.id) {
        const base = slugify(name) || "product";
        slug = base;
        let i = 2;
        while (rows.some((r) => r.slug === slug)) slug = `${base}-${i++}`;
      }
      const res = d.id
        ? await db.from("products").update(payload).eq("id", d.id).select(COLS).single()
        : await db
            .from("products")
            .insert({ ...payload, slug, sort_order: rows.length })
            .select(COLS)
            .single();
      if (res.error) throw res.error;
      onSaved(norm(res.data as Row), !d.id);
    } catch (e2) {
      setErr(errText(e2));
    } finally {
      setSaving(false);
    }
  };

  const del = async () => {
    if (!d.id) return;
    if (!window.confirm(`Delete "${d.name}" permanently? Past orders keep their record. To just take it off the website, switch it to Hidden instead.`)) return;
    const { error } = await db.from("products").delete().eq("id", d.id);
    if (error) return setErr(errText(error));
    onDeleted(d.id);
  };

  return (
    <>
      <div className="pa-scrim" onClick={tryClose} aria-hidden="true" />
      <form className="pa-drawer" role="dialog" aria-modal="true" aria-label={d.id ? `Edit ${start.name}` : "Add a product"} onSubmit={save} noValidate>
        <div className="pa-drawer__hd">
          <h2>{d.id ? "Edit product" : "Add a product"}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={tryClose}>
            <Icon name="close" size={22} />
          </button>
        </div>

        <div className="pa-drawer__body" data-lenis-prevent>
          <section className="pa-group">
            <h3>Photos</h3>
            <div className="pa-photos">
              {d.images.map((k, i) => (
                <div key={`${k}-${i}`} className="pa-photo" style={img(k) ? { backgroundImage: `url("${img(k)}")` } : undefined}>
                  {i === 0 ? <em>Cover</em> : null}
                  <div className="pa-photo__acts">
                    {i > 0 ? (
                      <button type="button" onClick={() => movePhoto(i)}>
                        Make cover
                      </button>
                    ) : null}
                    <button type="button" onClick={() => dropPhoto(i)} aria-label={`Remove photo ${i + 1}`}>
                      <Icon name="trash" size={14} />
                    </button>
                  </div>
                </div>
              ))}
              {d.images.length < MAX_PHOTOS ? (
                <label className="pa-photo pa-photo--add">
                  <Icon name="upload" size={22} />
                  <span>{uploading ? "Uploading…" : "Add photos"}</span>
                  <input type="file" accept="image/*" multiple className="sr-only" disabled={uploading} onChange={(e) => void addPhotos(e.target.files)} />
                </label>
              ) : null}
            </div>
            <small className="muted">The first photo is the cover on the shop. Up to {MAX_PHOTOS} photos, 5 MB each.</small>
          </section>

          <section className="pa-group">
            <h3>Basics</h3>
            <div className="pa-grid">
              <label className="pa-field full">
                <span>Product name</span>
                <input ref={nameRef} className="input" value={d.name} onChange={(e) => up({ name: e.target.value })} placeholder="e.g. Kesar Glow Face Serum" />
              </label>
              <div className="pa-field">
                <span>Category</span>
                {newCat === null ? (
                  <select
                    className="input"
                    value={d.category_id}
                    onChange={(e) => (e.target.value === "__new" ? setNewCat("") : up({ category_id: e.target.value }))}
                    aria-label="Category"
                  >
                    <option value="">None</option>
                    {cats.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                    <option value="__new">+ New category…</option>
                  </select>
                ) : (
                  <div className="pa-newcat">
                    <input className="input" autoFocus placeholder="Category name" value={newCat} onChange={(e) => setNewCat(e.target.value)} aria-label="New category name" />
                    <button type="button" className="btn btn-ghost" onClick={() => void addCategory()}>
                      Add
                    </button>
                    <button type="button" className="text-btn" onClick={() => setNewCat(null)}>
                      Cancel
                    </button>
                  </div>
                )}
              </div>
              <label className="pa-field">
                <span>Type</span>
                <input className="input" value={d.sub_category} onChange={(e) => up({ sub_category: e.target.value })} placeholder="e.g. Serums" />
              </label>
              <label className="pa-field">
                <span>Size / weight</span>
                <input className="input" value={d.size} onChange={(e) => up({ size: e.target.value })} placeholder="e.g. 30 ml" />
              </label>
            </div>
          </section>

          <section className="pa-group">
            <h3>Price</h3>
            <div className="pa-grid">
              <label className="pa-field">
                <span>Selling price</span>
                <span className="pa-prefix">
                  <input className={price > mrp && mrp ? "input is-warn" : "input"} type="number" inputMode="numeric" min={0} value={d.price} onChange={(e) => up({ price: e.target.value })} />
                </span>
              </label>
              <label className="pa-field">
                <span>MRP (crossed-out price)</span>
                <span className="pa-prefix">
                  <input className="input" type="number" inputMode="numeric" min={0} value={d.mrp} onChange={(e) => up({ mrp: e.target.value })} />
                </span>
              </label>
            </div>
            <div className="pa-preview">
              <span className="pa-preview__label">On the shop:</span>
              <b>{price ? formatINR(price) : "₹–"}</b>
              {mrp > price && price ? <s>{formatINR(mrp)}</s> : null}
              <span className={`pa-hint ${hint.cls}`}>{hint.text}</span>
            </div>
          </section>

          <section className="pa-group">
            <h3>Stock</h3>
            <div className="pa-stockrow">
              <div className="pa-stock pa-stock--lg" role="group" aria-label="Units in stock">
                <button type="button" aria-label="One less" disabled={stock <= 0} onClick={() => up({ stock: String(Math.max(0, stock - 1)) })}>
                  <Icon name="minus" size={16} />
                </button>
                <input type="number" inputMode="numeric" min={0} value={d.stock} onChange={(e) => up({ stock: e.target.value })} aria-label="Units in stock" />
                <button type="button" aria-label="One more" onClick={() => up({ stock: String(stock + 1) })}>
                  <Icon name="plus" size={16} />
                </button>
              </div>
              <div className="pa-quick">
                {[10, 25, 50].map((q) => (
                  <button key={q} type="button" className="chip" onClick={() => up({ stock: String(stock + q) })}>
                    +{q}
                  </button>
                ))}
              </div>
              <span className={`pa-pill pa-pill--${st.cls}`}>{st.label}</span>
            </div>
            <small className="muted">Stock goes down automatically with every paid order. Below {LOW} units it shows as low stock.</small>
          </section>

          <section className="pa-group">
            <h3>On the website</h3>
            <div className="pa-toggles">
              <Switch checked={d.is_active} onChange={(v) => up({ is_active: v })} on="Live on the shop" off="Hidden from the shop" label="Show on the website" />
              <Switch checked={d.is_featured} onChange={(v) => up({ is_featured: v })} on="Featured on the homepage" off="Not featured" label="Feature on the homepage" />
            </div>
          </section>

          <section className="pa-group">
            <h3>Description</h3>
            <label className="pa-field">
              <span>Short description</span>
              <input className="input" maxLength={160} value={d.short_description} onChange={(e) => up({ short_description: e.target.value })} placeholder="One line under the product name" />
              <small>{d.short_description.length}/160</small>
            </label>
            <label className="pa-field">
              <span>Full description</span>
              <textarea className="input" rows={5} value={d.description} onChange={(e) => up({ description: e.target.value })} />
            </label>
            <div className="pa-grid">
              <label className="pa-field">
                <span>Key ingredients</span>
                <textarea className="input" rows={3} value={d.ingredients} onChange={(e) => up({ ingredients: e.target.value })} placeholder="Saffron, Aloe vera, Vitamin C" />
                <small>Separate with commas</small>
              </label>
              <label className="pa-field">
                <span>How to use</span>
                <textarea className="input" rows={3} value={d.howto} onChange={(e) => up({ howto: e.target.value })} placeholder={"Apply 2 to 3 drops\nMassage gently"} />
                <small>One step per line</small>
              </label>
            </div>
          </section>

          <details className="pa-group pa-more">
            <summary>Tax and stock codes</summary>
            <div className="pa-grid">
              <label className="pa-field">
                <span>SKU</span>
                <input className="input" value={d.sku} onChange={(e) => up({ sku: e.target.value })} />
              </label>
              <label className="pa-field">
                <span>HSN code</span>
                <input className="input" value={d.hsn_code} onChange={(e) => up({ hsn_code: e.target.value })} />
              </label>
              <label className="pa-field">
                <span>GST %</span>
                <input className="input" type="number" min={0} step="0.01" value={d.gst_rate} onChange={(e) => up({ gst_rate: e.target.value })} />
              </label>
              {d.is_sample ? (
                <div className="pa-field">
                  <span>Sample product</span>
                  <Switch checked={d.is_sample} onChange={(v) => up({ is_sample: v })} on="Marked as sample" off="Real product" label="Sample product" />
                </div>
              ) : null}
            </div>
          </details>

          {d.id ? (
            <section className="pa-group pa-dangerzone">
              <button type="button" className="text-btn pa-danger" onClick={() => void del()}>
                <Icon name="trash" size={16} /> Delete this product
              </button>
            </section>
          ) : null}
        </div>

        <div className="pa-drawer__ft">
          {err ? (
            <p className="form__error pa-err" role="alert">
              {err}
            </p>
          ) : (
            <span className="grow muted">{dirty ? "Unsaved changes" : d.id ? "No changes yet" : ""}</span>
          )}
          <button type="button" className="btn btn-ghost" onClick={tryClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving || uploading || (!!d.id && !dirty)}>
            {saving ? "Saving…" : d.id ? "Save product" : "Add product"}
          </button>
        </div>
      </form>
    </>
  );
}
