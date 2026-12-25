"use client";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { formatINR } from "@/lib/format";
import { Filters, when, type SectionProps } from "./shared";
import "./admin-extra.css";

type ProfileRow = { id: string; email: string | null; full_name: string | null; phone: string | null; created_at: string };
type OrderRow = {
  order_number: string;
  user_id: string | null;
  customer_email: string;
  customer_name: string;
  customer_phone: string;
  total: number;
  status: string;
  created_at: string;
};
type Customer = {
  key: string;
  name: string;
  email: string;
  phone: string;
  account: boolean;
  joined: string | null;
  orders: OrderRow[];
  spent: number;
  points: number;
};

const PAID = ["paid", "packed", "shipped", "delivered"];

// Everyone who has a KC Circle account or has placed a paid order, merged by email.
export function Customers({ db, flash }: SectionProps) {
  const [all, setAll] = useState<Customer[] | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [p, o, b] = await Promise.all([
      db.from("profiles").select("id, email, full_name, phone, created_at").eq("role", "customer").order("created_at", { ascending: false }).limit(2000),
      db
        .from("orders")
        .select("order_number, user_id, customer_email, customer_name, customer_phone, total, status, created_at")
        .in("status", PAID)
        .order("created_at", { ascending: false })
        .limit(5000),
      db.from("reward_balances").select("user_id, balance"),
    ]);
    if (p.error) flash(p.error.message);

    const points = new Map(((b.data ?? []) as { user_id: string; balance: number }[]).map((r) => [r.user_id, r.balance]));
    const byUser = new Map<string, Customer>();
    const byEmail = new Map<string, Customer>();

    for (const r of (p.data ?? []) as ProfileRow[]) {
      const email = (r.email ?? "").toLowerCase();
      const c: Customer = { key: r.id, name: r.full_name ?? "", email, phone: r.phone ?? "", account: true, joined: r.created_at, orders: [], spent: 0, points: points.get(r.id) ?? 0 };
      byUser.set(r.id, c);
      if (email) byEmail.set(email, c);
    }

    for (const r of (o.data ?? []) as OrderRow[]) {
      const email = (r.customer_email ?? "").toLowerCase();
      let c = (r.user_id ? byUser.get(r.user_id) : undefined) ?? byEmail.get(email);
      if (!c) {
        c = { key: `guest:${email}`, name: r.customer_name, email, phone: r.customer_phone, account: false, joined: null, orders: [], spent: 0, points: 0 };
        byEmail.set(email, c);
      }
      c.orders.push(r);
      c.spent += r.total;
      if (!c.name) c.name = r.customer_name;
      if (!c.phone) c.phone = r.customer_phone;
    }

    const list = Array.from(new Set([...byUser.values(), ...byEmail.values()]));
    list.sort((a, b) => b.spent - a.spent || (b.joined ?? "").localeCompare(a.joined ?? ""));
    setAll(list);
  }, [db, flash]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db]);

  const list = useMemo(() => {
    if (!all) return [];
    const q = query.trim().toLowerCase();
    return all.filter((c) => {
      if (filter === "accounts" && !c.account) return false;
      if (filter === "guests" && c.account) return false;
      if (filter === "repeat" && c.orders.length < 2) return false;
      if (!q) return true;
      return [c.name, c.email, c.phone].some((v) => v.toLowerCase().includes(q));
    });
  }, [all, query, filter]);

  const exportCsv = () => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const head = ["Name", "Email", "Phone", "Type", "Joined", "Paid orders", "Total spent (INR)", "Last order", "KC Circle points"];
    const rows = list.map((c) =>
      [c.name, c.email, c.phone, c.account ? "Account" : "Guest", c.joined?.slice(0, 10) ?? "", c.orders.length, c.spent, c.orders[0]?.created_at.slice(0, 10) ?? "", c.account ? c.points : ""]
        .map(esc)
        .join(","),
    );
    const blob = new Blob([[head.map(esc).join(","), ...rows].join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `kudaratcare-customers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  if (!all) return <div className="empty" aria-busy="true">Loading…</div>;

  const accounts = all.filter((c) => c.account).length;
  const repeat = all.filter((c) => c.orders.length >= 2).length;
  const revenue = all.reduce((n, c) => n + c.spent, 0);

  return (
    <>
      <h1>Customers</h1>
      <div className="kpis">
        <div className="kpi">
          <span>All customers</span>
          <b>{all.length}</b>
          <small>accounts and guest buyers</small>
        </div>
        <div className="kpi">
          <span>KC Circle accounts</span>
          <b>{accounts}</b>
          <small>signed up on the site</small>
        </div>
        <div className="kpi">
          <span>Repeat buyers</span>
          <b>{repeat}</b>
          <small>2 or more paid orders</small>
        </div>
        <div className="kpi">
          <span>Lifetime sales</span>
          <b>{formatINR(revenue)}</b>
          <small>paid orders only</small>
        </div>
      </div>

      <div className="admin-toolbar">
        <input className="input input--sm" type="search" placeholder="Search name, email or phone" aria-label="Search customers" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Filters
          value={filter}
          onChange={setFilter}
          options={[
            { id: "all", label: "All" },
            { id: "accounts", label: "Accounts" },
            { id: "guests", label: "Guests" },
            { id: "repeat", label: "Repeat buyers" },
          ]}
        />
        <span className="grow" />
        <button type="button" className="btn btn-ghost" onClick={exportCsv} disabled={!list.length}>
          Export CSV
        </button>
      </div>

      {list.length ? (
        <div className="kc-table-wrap" data-lenis-prevent>
          <table className="kc-table">
            <thead>
              <tr>
                <th>Customer</th>
                <th>Phone</th>
                <th>Type</th>
                <th className="num">Orders</th>
                <th className="num">Spent</th>
                <th className="num">Points</th>
                <th>Last activity</th>
              </tr>
            </thead>
            <tbody>
              {list.map((c) => (
                <Fragment key={c.key}>
                  <tr>
                    <td>
                      <button type="button" className="linkish" aria-expanded={open === c.key} onClick={() => setOpen(open === c.key ? null : c.key)}>
                        {c.name || "No name yet"}
                      </button>
                      <div className="small muted">{c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : "No email"}</div>
                    </td>
                    <td>{c.phone ? <a href={`tel:${c.phone}`}>{c.phone}</a> : <span className="muted">Not given</span>}</td>
                    <td>
                      <span className={c.account ? "tag" : "tag tag--pending"}>{c.account ? "Account" : "Guest"}</span>
                    </td>
                    <td className="num">{c.orders.length}</td>
                    <td className="num">{formatINR(c.spent)}</td>
                    <td className="num">{c.account ? c.points : ""}</td>
                    <td className="small">{c.orders[0] ? `Ordered ${when(c.orders[0].created_at)}` : c.joined ? `Joined ${when(c.joined)}` : ""}</td>
                  </tr>
                  {open === c.key ? (
                    <tr className="kc-sub">
                      <td colSpan={7}>
                        {c.orders.length ? (
                          <ul className="rank-list">
                            {c.orders.slice(0, 10).map((o) => (
                              <li key={o.order_number}>
                                <span>
                                  <b>{o.order_number}</b> <span className="muted">· {when(o.created_at)}</span>
                                </span>
                                <span>
                                  <span className={`tag tag--${o.status}`}>{o.status}</span> {formatINR(o.total)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="muted">No paid orders yet.</p>
                        )}
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="card empty">
          <p>{all.length ? "No customers match this search." : "No customers yet. People appear here when they create a KC Circle account or place a paid order."}</p>
        </div>
      )}
    </>
  );
}
