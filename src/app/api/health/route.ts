import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Two jobs:
// 1. A daily Vercel cron (vercel.json) calls this so the Supabase project always has activity
//    and the free plan never pauses it for inactivity (a paused database breaks admin, forms and checkout).
// 2. A quick launch check: shows whether each integration is configured. It never returns any key or value.
export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  let database = "not configured";
  if (url && key) {
    try {
      const res = await fetch(`${url}/rest/v1/site_settings?id=eq.1&select=id`, { headers: { apikey: key }, cache: "no-store" });
      database = res.ok ? "ok" : `error ${res.status}`;
    } catch {
      database = "unreachable";
    }
  }

  const rzpKey = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ?? "";
  return NextResponse.json(
    {
      database,
      serverKey: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
      payments: Boolean(rzpKey && process.env.RAZORPAY_KEY_SECRET),
      paymentsMode: rzpKey.startsWith("rzp_live_") ? "live" : rzpKey ? "test" : "none",
      paymentWebhook: Boolean(process.env.RAZORPAY_WEBHOOK_SECRET),
      publishButton: Boolean(process.env.VERCEL_DEPLOY_HOOK_URL),
      checkedAt: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
