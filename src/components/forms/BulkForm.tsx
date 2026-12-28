"use client";
import { useState, type FormEvent } from "react";
import { site } from "@/lib/site";
import { whatsappLink } from "@/lib/format";
import { clean, orNull, saveSubmission } from "@/lib/submit";
import { Field } from "./Field";
import { Icon } from "../Icon";

// Only name, WhatsApp and enquiry type are needed to start a conversation. Everything else is optional.
export function BulkForm({ productNames }: { productNames: string[] }) {
  const [summary, setSummary] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const today = new Date().toISOString().slice(0, 10);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "").trim();
    const product = get("product") || "Not sure yet";
    const rows: [string, string][] = [
      ["Enquiry type", get("type")],
      ["Name", get("name")],
      ["Business name", get("business")],
      ["WhatsApp", get("phone")],
      ["Email", get("email")],
      ["Product of interest", product],
      ["Quantity required", get("quantity")],
      ["Expected budget", get("budget")],
      ["Delivery address", get("address")],
      ["Required delivery date", get("date")],
    ];
    const text = ["Bulk / consultant enquiry from the KudaratCare website", ...rows.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`)].join("\n");
    setBusy(true);
    const res = await saveSubmission("bulk_enquiries", {
      enquiry_type: get("type") || "Consultant",
      name: clean(get("name"), 80),
      business_name: clean(get("business"), 120),
      phone: clean(get("phone"), 20),
      email: clean(get("email"), 160),
      product_of_interest: clean(product, 200),
      quantity: clean(get("quantity"), 60),
      expected_budget: orNull(get("budget")),
      delivery_address: clean(get("address"), 500),
      required_by: orNull(get("date")),
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setSummary(text);
  };

  if (summary) {
    return (
      <div className="card form-done" role="status">
        <Icon name="check" size={28} />
        <h3>Thank you, we have your enquiry.</h3>
        <p>The KudaratCare team will get back to you on WhatsApp with pricing and availability.</p>
        <pre className="message-preview">{summary}</pre>
        <div className="form__actions">
          {site.contact.whatsapp ? (
            <a className="btn btn-primary" href={whatsappLink(site.contact.whatsapp, summary)} target="_blank" rel="noopener noreferrer">
              Also send on WhatsApp
            </a>
          ) : null}
          <button type="button" className="btn btn-ghost" onClick={() => setSummary(null)}>
            Send another enquiry
          </button>
        </div>
      </div>
    );
  }

  return (
    <form className="card form" onSubmit={submit}>
      <fieldset className="radio-row">
        <legend>I am a</legend>
        {["Consultant", "Retailer", "Reseller", "Bulk buyer"].map((t, i) => (
          <label key={t} className="radio-pill">
            <input type="radio" name="type" value={t} defaultChecked={i === 0} required />
            <span>{t}</span>
          </label>
        ))}
      </fieldset>
      <p className="form__note">Just your name and WhatsApp number to get started. Add more if you have it, it helps us quote faster.</p>
      <div className="form__grid">
        <Field label="Name" htmlFor="b-name">
          <input id="b-name" name="name" className="input" required autoComplete="name" maxLength={80} />
        </Field>
        <Field label="WhatsApp number" htmlFor="b-phone" hint="10-digit mobile number">
          <input id="b-phone" name="phone" type="tel" className="input" required autoComplete="tel" inputMode="tel" pattern="[0-9+ ]{10,15}" maxLength={15} />
        </Field>
        <Field label="Business name (optional)" htmlFor="b-business">
          <input id="b-business" name="business" className="input" autoComplete="organization" maxLength={120} />
        </Field>
        <Field label="Email (optional)" htmlFor="b-email">
          <input id="b-email" name="email" type="email" className="input" autoComplete="email" maxLength={160} />
        </Field>
        <Field label="Product of interest (optional)" htmlFor="b-product">
          <select id="b-product" name="product" className="input" defaultValue="">
            <option value="">Not sure yet</option>
            {productNames.map((n) => (
              <option key={n}>{n}</option>
            ))}
            <option>Multiple products</option>
          </select>
        </Field>
        <Field label="Quantity required (optional)" htmlFor="b-qty">
          <input id="b-qty" name="quantity" className="input" placeholder="e.g. 100 units" maxLength={60} />
        </Field>
        <Field label="Expected budget (optional)" htmlFor="b-budget">
          <input id="b-budget" name="budget" className="input" placeholder="e.g. ₹25,000" maxLength={60} />
        </Field>
        <Field label="Required delivery date (optional)" htmlFor="b-date">
          <input id="b-date" name="date" type="date" className="input" min={today} />
        </Field>
        <Field label="Delivery address (optional)" htmlFor="b-address" full>
          <textarea id="b-address" name="address" className="input" rows={3} autoComplete="street-address" maxLength={500} />
        </Field>
      </div>
      {error ? (
        <p className="form__error" role="alert">
          {error}
        </p>
      ) : null}
      <button className="btn btn-primary" type="submit" disabled={busy}>
        {busy ? "Sending…" : "Send enquiry"}
      </button>
    </form>
  );
}
