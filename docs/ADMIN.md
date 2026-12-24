# KudaratCare admin guide

Admin lives at `/admin` on the live site (for example https://kudarat-care.vercel.app/admin).

## How sign-in works

- There are no passwords. You type your email, Supabase emails a one-time login link, you open it on the same device and you are in.
- Admin rights come from the **admin allowlist** in the database, not from the login itself. Anyone can sign in (that is how customers get KC Circle accounts), but only allowlisted emails see the dashboard.
- When an allowlisted email signs in for the first time, its profile is created as `admin` automatically. If the person already had a customer account, adding their email upgrades it on the spot.
- Removing an email from the list turns that account back into a customer immediately. Every admin action is also checked by the database's Row Level Security, so a non-admin can never read orders or enquiries even by calling the API directly.

## Giving the client admin control

1. Sign in at `/admin` with an existing admin email.
2. Go to **Site settings > Admin access**, add the client's email, press **Add admin**.
3. Ask them to open `/admin` and request a login link with that email.
4. Remove admins from the same list when needed (you cannot remove yourself).

## What each section does

| Section | Use it for |
| --- | --- |
| Overview | Today at a glance: new orders, enquiries and reviews waiting |
| Orders | Change status (paid, packed, shipped, delivered, cancelled, refunded) |
| Products & stock | Add, edit, hide products, upload photos, set price, MRP and stock |
| Reviews | Approve or reject customer reviews and photo or video reviews |
| Enquiries | Doctor consultations, bulk orders and contact messages |
| Journal | Write and publish articles |
| KC Circle | Points per ₹100, point value, minimum redeem, expiry, review bonuses |
| Policies | Terms, privacy, shipping and refund text |
| Site settings | Contact details, GST, shipping, PIN codes, About page, advisors, admins |

After editing products, articles, policies or settings, press **Publish changes**. The site rebuilds in about a minute.

## Keeping it running

- A daily Vercel cron calls `/api/health` so the free Supabase project never pauses for inactivity.
- Open `/api/health` any time to see whether the database, payments, payment webhook and publish button are configured. It shows only yes or no, never the keys.

## Before launch (client to provide)

Business details, GSTIN, address, phone, WhatsApp, clinic WhatsApp, social links, founder note and photo, advisors, real products and photos, real reviews, final policy text (replace every [TO CONFIRM]), Razorpay live keys and the domain. Then hide the sample products, articles and reviews and remove NEXT_PUBLIC_NOINDEX.
