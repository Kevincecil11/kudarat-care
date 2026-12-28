"use client";
import { useCallback, useEffect, useState } from "react";
import { formatINR } from "@/lib/format";
import { errText, Filters, StatusSelect, when, type SectionProps } from "./shared";

type Order = {
  id: string;
  order_number: string;
  status: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  shipping_address: { line1?: string; city?: string; state?: string; pincode?: string };
  subtotal: number;
  shipping_fee: number;
  points_redeemed: number;
  discount: number;
  total: number;
  tracking_url: string | null;
  created_at: string;
  order_items: { product_name: string; quantity: number; unit_price: number }[];
};

const FLOW = ["paid", "packed", "shipped", "delivered", "cancelled", "refunded"];
const CLOSED = ["cancelled", "refunded"];

export function Orders({ db, flash }: SectionProps) {
  const [filter, setFilter] = useState("open");
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    let q = db
      .from("orders")
      .select("id, order_number, status, customer_name, customer_email, customer_phone, shipping_address, subtotal, shipping_fee, points_redeemed, discount, total, tracking_url, created_at, order_items(product_name, quantity, unit_price)")
      .order("created_at", { ascending: false })
      .limit(100);
    if (filter === "open") q = q.in("status", ["paid", "packed", "shipped"]);
    else if (filter === "done") q = q.in("status", ["delivered", "cancelled", "refunded"]);
    else if (filter === "unpaid") q = q.in("status", ["pending", "failed"]);
    const { data, error } = await q;
    setLoadError(error ? errText(error) : null);
    setOrders((data ?? []) as Order[]);
  }, [db, filter]);

  useEffect(() => {
    void load();
  }, [load]);

  // Status changes go through the database so cancelling or refunding puts stock back and reverses points exactly once.
  const setStatus = async (o: Order, status: string) => {
    if (CLOSED.includes(status)) {
      const ok = window.confirm(
        `${status === "cancelled" ? "Cancel" : "Mark as refunded"} order ${o.order_number}?\n\nStock goes back on the shelf and any KC Circle points from this order are reversed. This does not send money back: refund ${formatINR(o.total)} from your Razorpay dashboard. This cannot be undone.`,
      );
      if (!ok) {
        await load();
        return;
      }
    }
    const { error } = await db.rpc("admin_set_order_status", { p_order: o.id, p_status: status });
    if (error) {
      flash(errText(error));
      await load();
      return;
    }
    flash(`Order ${o.order_number} is now ${status}`);
    await load();
  };

  const setTracking = async (o: Order, tracking_url: string | null) => {
    const { error } = await db.from("orders").update({ tracking_url }).eq("id", o.id);
    if (error) return flash(errText(error));
    flash(`Tracking link saved for ${o.order_number}`);
    await load();
  };

  return (
    <>
      <h1>Orders</h1>
      <Filters
        value={filter}
        onChange={setFilter}
        options={[
          { id: "open", label: "To fulfil" },
          { id: "done", label: "Completed" },
          { id: "unpaid", label: "Unpaid / failed" },
          { id: "all", label: "All" },
        ]}
      />
      {loadError ? (
        <div className="card empty" role="alert">
          <p>Could not load orders: {loadError}</p>
          <button type="button" className="btn btn-ghost" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : !orders ? (
        <div className="empty" aria-busy="true">
          Loading…
        </div>
      ) : orders.length ? (
        <div className="admin-list">
          {orders.map((o) => (
            <article key={o.id} className="card">
              <div className="rcard__top">
                <b>
                  {o.order_number} · {formatINR(o.total)}
                </b>
                <span className={`tag tag--${o.status}`}>{o.status}</span>
              </div>
              <p className="muted">{o.order_items.map((i) => `${i.product_name} × ${i.quantity}`).join(", ")}</p>
              <dl>
                <dt>Placed</dt>
                <dd>{when(o.created_at)}</dd>
                <dt>Customer</dt>
                <dd>
                  {o.customer_name} · <a href={`tel:${o.customer_phone}`}>{o.customer_phone}</a> · <a href={`mailto:${o.customer_email}`}>{o.customer_email}</a>
                </dd>
                <dt>Deliver to</dt>
                <dd>{[o.shipping_address?.line1, o.shipping_address?.city, o.shipping_address?.state, o.shipping_address?.pincode].filter(Boolean).join(", ")}</dd>
                <dt>Breakdown</dt>
                <dd>
                  Items {formatINR(o.subtotal)} · Shipping {o.shipping_fee ? formatINR(o.shipping_fee) : "free"}
                  {o.points_redeemed ? ` · ${o.points_redeemed} points used (−${formatINR(o.discount)})` : ""}
                </dd>
              </dl>
              {o.status === "pending" || o.status === "failed" ? (
                <p className="muted" style={{ marginTop: 12 }}>
                  {o.status === "pending" ? "Payment not completed yet. Nothing to ship." : "Payment failed or was cancelled. Nothing to ship."}
                </p>
              ) : (
                <div className="admin-row-actions" style={{ marginTop: 12 }}>
                  <StatusSelect label={`Status for ${o.order_number}`} value={o.status} options={CLOSED.includes(o.status) ? CLOSED : FLOW} onChange={(v) => void setStatus(o, v)} />
                  <input
                    className="input input--sm"
                    placeholder="Paste tracking link"
                    defaultValue={o.tracking_url ?? ""}
                    aria-label={`Tracking link for ${o.order_number}`}
                    onBlur={(e) => {
                      const v = e.target.value.trim() || null;
                      if (v !== o.tracking_url) void setTracking(o, v);
                    }}
                  />
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <div className="card empty">
          <p>{filter === "open" ? "Nothing to fulfil right now. Paid orders show up here automatically." : "No orders here yet."}</p>
        </div>
      )}
    </>
  );
}
