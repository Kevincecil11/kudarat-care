"use client";
import { useEffect, useState } from "react";
import { formatINR } from "@/lib/format";
import { when, type SectionProps } from "./shared";
import "./admin-extra.css";

const PAID = ["paid", "packed", "shipped", "delivered"];

type PaidOrder = {
  id: string;
  order_number: string;
  total: number;
  status: string;
  customer_name: string;
  created_at: string;
  order_items: { product_name: string; quantity: number; unit_price: number }[] | null;
};

type Day = { key: string; label: string; total: number };

type Data = {
  products: number;
  low: { name: string; stock: number }[];
  pendingReviews: number;
  toShip: number;
  newEnquiries: number;
  customers: number;
  salesToday: number;
  ordersToday: number;
  sales30: number;
  orders30: number;
  days: Day[];
  top: { name: string; qty: number; revenue: number }[];
  recent: PaidOrder[];
};

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function Overview({ db, go }: SectionProps & { go: (s: string) => void }) {
  const [c, setC] = useState<Data | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const since = new Date(today);
      since.setDate(since.getDate() - 29);
      const head = { count: "exact" as const, head: true };
      const [p, low, rv, ship, cr, be, cm, cu, paid] = await Promise.all([
        db.from("products").select("id", head),
        db.from("products").select("name, stock").lt("stock", 10).eq("is_active", true).order("stock"),
        db.from("reviews").select("id", head).eq("status", "pending"),
        db.from("orders").select("id", head).in("status", ["paid", "packed"]),
        db.from("consult_requests").select("id", head).eq("status", "new"),
        db.from("bulk_enquiries").select("id", head).eq("status", "new"),
        db.from("contact_messages").select("id", head).eq("status", "new"),
        db.from("profiles").select("id", head).eq("role", "customer"),
        db
          .from("orders")
          .select("id, order_number, total, status, customer_name, created_at, order_items(product_name, quantity, unit_price)")
          .in("status", PAID)
          .gte("created_at", since.toISOString())
          .order("created_at", { ascending: false })
          .limit(1000),
      ]);
      if (!alive) return;

      const orders = (paid.data ?? []) as PaidOrder[];
      const todayKey = dayKey(today);
      const days: Day[] = Array.from({ length: 14 }, (_, i) => {
        const d = new Date(today);
        d.setDate(d.getDate() - (13 - i));
        return { key: dayKey(d), label: d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }), total: 0 };
      });
      const top = new Map<string, { name: string; qty: number; revenue: number }>();
      let salesToday = 0;
      let ordersToday = 0;
      let sales30 = 0;
      for (const o of orders) {
        const k = dayKey(new Date(o.created_at));
        sales30 += o.total;
        if (k === todayKey) {
          salesToday += o.total;
          ordersToday += 1;
        }
        const day = days.find((d) => d.key === k);
        if (day) day.total += o.total;
        for (const i of o.order_items ?? []) {
          const t = top.get(i.product_name) ?? { name: i.product_name, qty: 0, revenue: 0 };
          t.qty += i.quantity;
          t.revenue += i.quantity * i.unit_price;
          top.set(i.product_name, t);
        }
      }

      setC({
        products: p.count ?? 0,
        low: (low.data ?? []) as { name: string; stock: number }[],
        pendingReviews: rv.count ?? 0,
        toShip: ship.count ?? 0,
        newEnquiries: (cr.count ?? 0) + (be.count ?? 0) + (cm.count ?? 0),
        customers: cu.count ?? 0,
        salesToday,
        ordersToday,
        sales30,
        orders30: orders.length,
        days,
        top: Array.from(top.values())
          .sort((a, b) => b.revenue - a.revenue)
          .slice(0, 5),
        recent: orders.slice(0, 6),
      });
    })();
    return () => {
      alive = false;
    };
  }, [db]);

  if (!c) return <div className="empty" aria-busy="true">Loading…</div>;
  const aov = c.orders30 ? Math.round(c.sales30 / c.orders30) : 0;
  const max = Math.max(0, ...c.days.map((d) => d.total));

  return (
    <>
      <h1>Good day.</h1>

      <div className="kpis">
        <div className="kpi">
          <span>Sales today</span>
          <b>{formatINR(c.salesToday)}</b>
          <small>
            {c.ordersToday} paid order{c.ordersToday === 1 ? "" : "s"}
          </small>
        </div>
        <div className="kpi">
          <span>Sales, last 30 days</span>
          <b>{formatINR(c.sales30)}</b>
          <small>
            {c.orders30} paid order{c.orders30 === 1 ? "" : "s"}
          </small>
        </div>
        <div className="kpi">
          <span>Average order</span>
          <b>{formatINR(aov)}</b>
          <small>last 30 days</small>
        </div>
        <button type="button" className="kpi kpi--btn" onClick={() => go("customers")}>
          <span>Customer accounts</span>
          <b>{c.customers}</b>
          <small>View customers</small>
        </button>
      </div>

      <div className="card">
        <h2>Sales, last 14 days</h2>
        <div className="bars" role="img" aria-label={`Daily sales for the last 14 days, highest ${formatINR(max)}`}>
          {c.days.map((d) => (
            <div key={d.key} className="bars__col" title={`${d.label}: ${formatINR(d.total)}`}>
              <div className="bars__track">
                <i className="bars__bar" style={{ height: `${max ? Math.max(2, (d.total / max) * 100) : 2}%` }} />
              </div>
              <span>{d.label.split(" ")[0]}</span>
            </div>
          ))}
        </div>
        {c.sales30 === 0 ? <p className="muted">No paid orders yet. Sales show up here as soon as Razorpay confirms a payment.</p> : null}
      </div>

      <div className="stats">
        <button type="button" className="stat" onClick={() => go("orders")}>
          <span>Orders to pack or ship</span>
          <b>{c.toShip}</b>
        </button>
        <button type="button" className="stat" onClick={() => go("reviews")}>
          <span>Reviews to approve</span>
          <b>{c.pendingReviews}</b>
        </button>
        <button type="button" className="stat" onClick={() => go("enquiries")}>
          <span>New enquiries</span>
          <b>{c.newEnquiries}</b>
        </button>
        <button type="button" className="stat" onClick={() => go("products")}>
          <span>Products in catalogue</span>
          <b>{c.products}</b>
        </button>
      </div>

      <div className="admin-grid-2">
        <div className="card">
          <h2>Best sellers, last 30 days</h2>
          {c.top.length ? (
            <ul className="rank-list">
              {c.top.map((t) => (
                <li key={t.name}>
                  <span>
                    {t.name} <span className="muted">× {t.qty}</span>
                  </span>
                  <b>{formatINR(t.revenue)}</b>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Best sellers appear after the first paid orders.</p>
          )}
        </div>
        <div className="card">
          <h2>Latest paid orders</h2>
          {c.recent.length ? (
            <ul className="rank-list">
              {c.recent.map((o) => (
                <li key={o.id}>
                  <span>
                    <b>{o.order_number}</b> <span className="muted">· {o.customer_name} · {when(o.created_at)}</span>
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
          <button type="button" className="text-btn" onClick={() => go("orders")}>
            All orders
          </button>
        </div>
      </div>

      <div className="card">
        <h2>Low or out of stock</h2>
        {c.low.length ? (
          <ul className="plain-list">
            {c.low.map((r) => (
              <li key={r.name}>
                {r.name} <span className={r.stock === 0 ? "tag tag--rejected" : "tag tag--pending"}>{r.stock === 0 ? "Out of stock" : `${r.stock} left`}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Everything is well stocked.</p>
        )}
      </div>
    </>
  );
}
