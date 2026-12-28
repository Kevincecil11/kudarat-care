import { NextResponse } from "next/server";
import { createRazorpayOrder, razorpayConfigured } from "@/lib/razorpay";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { priceCartFromDb } from "@/lib/checkout";
import type { CartLine } from "@/lib/types";

export const runtime = "nodejs";

type Body = {
  lines?: CartLine[];
  customer?: Record<string, string>;
  address?: Record<string, string>;
  redeemPoints?: boolean;
  checkoutKey?: string;
};

const s = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

// Indian mobile numbers: optional +91 / 91 / 0, then 10 digits starting with 6 to 9.
function normalPhone(v: string): string | null {
  const m = v.replace(/[\s()-]/g, "").match(/^(?:\+?91|0)?([6-9]\d{9})$/);
  return m ? m[1] : null;
}

export async function POST(request: Request) {
  const db = getSupabaseAdmin();
  if (!razorpayConfigured() || !db) return fail("Payments are not configured", 503);
  let body: Body;
  try {
    body = await request.json();
  } catch {
    return fail("Invalid request", 400);
  }

  // Signed-in customers send their session token so the order and points attach to their account.
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const userId = token ? (await db.auth.getUser(token)).data.user?.id ?? null : null;

  const name = s(body.customer?.name, 80);
  const email = s(body.customer?.email, 160).toLowerCase();
  const phone = normalPhone(s(body.customer?.phone, 20));
  const address = { line1: s(body.address?.line1, 300), city: s(body.address?.city, 80), state: s(body.address?.state, 60), pincode: s(body.address?.pincode, 6) };
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Please check your name and email", 400);
  if (!phone) return fail("Please enter a 10-digit mobile number", 400);
  if (!/^[1-9][0-9]{5}$/.test(address.pincode) || !address.line1 || !address.city || !address.state) return fail("Please check your delivery address", 400);
  const checkoutKey = /^[A-Za-z0-9-]{16,64}$/.test(String(body.checkoutKey ?? "")) ? String(body.checkoutKey) : null;

  // Delivery area. An empty list means all India; if the lookup fails we stop rather than assume.
  const pinList = await db.from("serviceable_pincodes").select("pincode", { count: "exact", head: true });
  if (pinList.error) return fail("We could not check delivery to your PIN code right now. Please try again.", 503);
  if (pinList.count) {
    const { data: pin, error: pinError } = await db.from("serviceable_pincodes").select("pincode").eq("pincode", address.pincode).maybeSingle();
    if (pinError) return fail("We could not check delivery to your PIN code right now. Please try again.", 503);
    if (!pin) return fail(`Sorry, we do not deliver to ${address.pincode} yet`, 409);
  }

  const priced = await priceCartFromDb(db, Array.isArray(body.lines) ? body.lines : [], { userId, redeemPoints: Boolean(body.redeemPoints) });
  if ("error" in priced) return fail(priced.error, 409);
  if (priced.total < 1) return fail("Order total is too low for online payment", 409);

  // A retry of the same checkout attempt (double tap, network retry) reuses its order instead of creating a duplicate.
  if (checkoutKey) {
    const { data: existing } = await db.from("orders").select("id, order_number, status, total, razorpay_order_id").eq("checkout_key", checkoutKey).maybeSingle();
    const ex = existing as { id: string; order_number: string; status: string; total: number; razorpay_order_id: string | null } | null;
    if (ex) {
      if (ex.status === "paid") return fail("This order is already paid. Your confirmation is on its way.", 409);
      if (ex.status === "pending" && ex.razorpay_order_id && ex.total === priced.total) {
        return NextResponse.json({ orderId: ex.razorpay_order_id, amount: ex.total * 100, currency: "INR", receipt: ex.order_number });
      }
      // The bag changed or the earlier attempt failed: release the key so this attempt gets a fresh order.
      await db.from("orders").update({ checkout_key: null }).eq("id", ex.id);
    }
  }

  // 1. Save a pending order, 2. save its items, 3. create the Razorpay order, 4. link them.
  const { data: order, error } = await db
    .from("orders")
    .insert({
      user_id: userId,
      customer_name: name,
      customer_email: email,
      customer_phone: phone,
      shipping_address: address,
      subtotal: priced.subtotal,
      shipping_fee: priced.shipping,
      points_redeemed: priced.pointsRedeemed,
      discount: priced.discount,
      total: priced.total,
      checkout_key: checkoutKey,
    })
    .select("id, order_number")
    .single();
  if (error || !order) {
    if (error?.code === "23505") return fail("Your order is already being set up. Please wait a moment and try again.", 409);
    return fail("Could not save the order. Please try again.", 500);
  }
  const saved = order as { id: string; order_number: string };
  const markFailed = () => db.from("orders").update({ status: "failed", checkout_key: null }).eq("id", saved.id);

  const items = await db.from("order_items").insert(
    priced.items.map((i) => ({ order_id: saved.id, product_id: i.productId, product_slug: i.slug, product_name: i.name, unit_price: i.price, quantity: i.qty })),
  );
  if (items.error) {
    await markFailed();
    return fail("Could not save the order. Please try again.", 500);
  }

  try {
    const rp = await createRazorpayOrder(priced.total * 100, saved.order_number, { order_number: saved.order_number, email });
    const link = await db.from("orders").update({ razorpay_order_id: rp.id }).eq("id", saved.id);
    if (link.error) {
      await markFailed();
      return fail("Could not start the payment. Please try again.", 500);
    }
    return NextResponse.json({ orderId: rp.id, amount: rp.amount, currency: rp.currency, receipt: saved.order_number });
  } catch {
    await markFailed();
    return fail("Could not start the payment. Please try again.", 502);
  }
}
