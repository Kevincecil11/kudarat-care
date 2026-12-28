"use client";
import { useEffect, useState, type FormEvent } from "react";
import { site } from "@/lib/site";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { Icon } from "./Icon";

const PIN_KEY = "kc-pin";
const isPin = (v: string) => /^[1-9][0-9]{5}$/.test(v);

export function PincodeCheck() {
  const [pin, setPin] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  // Remember the shopper's PIN across product pages and checkout.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(PIN_KEY);
      if (saved && isPin(saved)) setPin(saved);
    } catch {
      /* storage unavailable */
    }
  }, []);

  const check = async (e: FormEvent) => {
    e.preventDefault();
    if (!isPin(pin)) {
      setResult("Please enter a valid 6-digit PIN code.");
      return;
    }
    try {
      window.localStorage.setItem(PIN_KEY, pin);
    } catch {
      /* storage unavailable */
    }
    setChecking(true);
    setResult(null);
    try {
      const supabase = getSupabaseBrowser();
      if (!supabase) {
        setResult(`Estimated delivery to ${pin}: ${site.shipping.deliveryEstimate}.`);
        return;
      }
      // An empty PIN list means KudaratCare delivers everywhere in India.
      const [countRes, settingsRes] = await Promise.all([
        supabase.from("serviceable_pincodes").select("pincode", { count: "exact", head: true }),
        supabase.from("site_settings").select("delivery_estimate").eq("id", 1).maybeSingle(),
      ]);
      if (countRes.error) throw countRes.error;
      const eta = (settingsRes.data as { delivery_estimate?: string } | null)?.delivery_estimate || site.shipping.deliveryEstimate;
      if (countRes.count) {
        const { data, error } = await supabase.from("serviceable_pincodes").select("pincode").eq("pincode", pin).maybeSingle();
        if (error) throw error;
        if (!data) {
          setResult(`Sorry, we do not deliver to ${pin} yet. Message us and we will try to help.`);
          return;
        }
      }
      setResult(`Good news, we deliver to ${pin}. Estimated delivery: ${eta}.`);
    } catch (err) {
      console.error("[pincode]", err);
      setResult(`We could not check ${pin} right now. Most orders arrive in ${site.shipping.deliveryEstimate}, and we confirm delivery at checkout.`);
    } finally {
      setChecking(false);
    }
  };

  return (
    <form className="pincode" onSubmit={check} aria-busy={checking}>
      <label htmlFor="pincode">
        <Icon name="truck" size={18} /> Check delivery
      </label>
      <div className="pincode__row">
        <input
          id="pincode"
          className="input"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={6}
          placeholder="Enter PIN code"
          value={pin}
          onChange={(e) => {
            setPin(e.target.value.replace(/\D/g, ""));
            setResult(null);
          }}
        />
        <button className="btn btn-ghost" type="submit" disabled={checking}>
          {checking ? "Checking…" : "Check"}
        </button>
      </div>
      <p className="pincode__result" role="status" aria-live="polite">
        {result ?? ""}
      </p>
    </form>
  );
}
