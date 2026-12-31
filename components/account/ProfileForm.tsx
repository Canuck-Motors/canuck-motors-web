"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { updateProfile, type ProfileState } from "@/app/account/actions";
import { formatGst, gstError, normalizeGst } from "@/lib/gst";

export type ProfileValues = {
  first_name: string;
  last_name: string;
  email: string;
  phone_number: string;
  whatsapp_opt_in: boolean;
  address: { line1: string; line2: string; city: string; province: string; postal_code: string };
  gst: { number: string; business_name: string; verified: boolean } | null;
};

const PROVINCES: [string, string][] = [
  ["AB", "Alberta"],
  ["BC", "British Columbia"],
  ["MB", "Manitoba"],
  ["NB", "New Brunswick"],
  ["NL", "Newfoundland and Labrador"],
  ["NS", "Nova Scotia"],
  ["NT", "Northwest Territories"],
  ["NU", "Nunavut"],
  ["ON", "Ontario"],
  ["PE", "Prince Edward Island"],
  ["QC", "Quebec"],
  ["SK", "Saskatchewan"],
  ["YT", "Yukon"],
];

const input =
  "w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20";
const label = "mb-1 block text-xs font-bold uppercase tracking-wide text-ink/60";

export default function ProfileForm({ values }: { values: ProfileValues }) {
  const [state, action, pending] = useActionState<ProfileState, FormData>(updateProfile, null);
  const a = values.address;
  type Suggestion = { street: string; city: string; zip: string; province: string; label: string };
  const [line1, setLine1] = useState(a.line1);
  const [city, setCity] = useState(a.city);
  const [province, setProvince] = useState(a.province);
  const [postal, setPostal] = useState(a.postal_code);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const picked = useRef(a.line1);
  const [gst, setGst] = useState(formatGst(values.gst?.number ?? ""));
  const [gstName, setGstName] = useState(values.gst?.business_name ?? "");
  const gstProblem = gstError(gst);
  // Stay quiet while they are still typing the first 9 digits
  const showGstProblem = Boolean(gstProblem) && normalizeGst(gst).length >= 9;
  const gstSaved = Boolean(values.gst?.number) && normalizeGst(gst) === values.gst?.number && gstName.trim() === values.gst?.business_name;

  // Street suggestions anywhere in Canada: wait for a short pause in typing, then ask the server.
  useEffect(() => {
    if (line1.trim().length < 3 || line1 === picked.current) {
      setSuggestions([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/address-suggest?scope=canada&q=${encodeURIComponent(line1)}`);
        const json = await res.json();
        setSuggestions(json.suggestions ?? []);
        setOpen(true);
      } catch {
        setSuggestions([]);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [line1]);

  function pick(sg: Suggestion) {
    picked.current = sg.street;
    setLine1(sg.street);
    setCity(sg.city);
    if (PROVINCES.some(([code]) => code === sg.province)) setProvince(sg.province);
    setPostal(sg.zip);
    setOpen(false);
    setSuggestions([]);
  }

  return (
    <form action={action} className="mt-6 space-y-8">
      <div>
        <h3 className="text-sm font-black uppercase tracking-widest text-ink">Your details</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className={label} htmlFor="first_name">First name</label>
            <input id="first_name" name="first_name" defaultValue={values.first_name} required autoComplete="given-name" className={input} />
          </div>
          <div>
            <label className={label} htmlFor="last_name">Last name</label>
            <input id="last_name" name="last_name" defaultValue={values.last_name} autoComplete="family-name" className={input} />
          </div>
          <div>
            <label className={label} htmlFor="email">Email</label>
            <input id="email" value={values.email} disabled readOnly className={`${input} cursor-not-allowed bg-secondary text-ink/50`} />
          </div>
          <div>
            <label className={label} htmlFor="phone_number">Phone</label>
            <input id="phone_number" name="phone_number" type="tel" defaultValue={values.phone_number} placeholder="+1 416 555 0123" autoComplete="tel" className={input} />
          </div>
        </div>
        <label className="mt-4 flex items-start gap-2 text-sm text-muted-foreground">
          <input name="whatsapp_opt_in" type="checkbox" defaultChecked={values.whatsapp_opt_in} className="mt-1" />
          <span>Send WhatsApp order and delivery updates.</span>
        </label>
      </div>

      <div>
        <h3 className="text-sm font-black uppercase tracking-widest text-ink">Delivery address</h3>
        <p className="mt-1 text-sm text-muted-foreground">We deliver within Canada. Leave it all empty to remove your saved address.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className={label} htmlFor="line1">Street address</label>
            <div className="relative">
              <input
                id="line1"
                name="line1"
                value={line1}
                onChange={(e) => setLine1(e.target.value)}
                onFocus={() => setOpen(true)}
                onBlur={() => setTimeout(() => setOpen(false), 150)}
                placeholder="Start typing your street address"
                autoComplete="off"
                className={input}
              />
              {open && suggestions.length > 0 && (
                <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-black/10 bg-white shadow-lg">
                  {suggestions.map((sg) => (
                    <li key={sg.label}>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => pick(sg)}
                        className="block w-full px-4 py-2.5 text-left text-sm hover:bg-secondary"
                      >
                        {sg.label}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className={label} htmlFor="line2">Apartment, suite, unit (optional)</label>
            <input id="line2" name="line2" defaultValue={a.line2} autoComplete="address-line2" className={input} />
          </div>
          <div>
            <label className={label} htmlFor="city">City</label>
            <input id="city" name="city" value={city} onChange={(e) => setCity(e.target.value)} autoComplete="address-level2" className={input} />
          </div>
          <div>
            <label className={label} htmlFor="province">Province</label>
            <select id="province" name="province" value={province} onChange={(e) => setProvince(e.target.value)} autoComplete="address-level1" className={input}>
              <option value="">Select province</option>
              {PROVINCES.map(([code, name]) => (
                <option key={code} value={code}>{name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="postal_code">Postal code</label>
            <input id="postal_code" name="postal_code" value={postal} onChange={(e) => setPostal(e.target.value)} placeholder="M5V 2T6" autoComplete="postal-code" maxLength={10} className={`${input} uppercase`} />
          </div>
          <div>
            <label className={label} htmlFor="country">Country</label>
            <input id="country" value="Canada" disabled readOnly className={`${input} cursor-not-allowed bg-secondary text-ink/50`} />
          </div>
        </div>
      </div>

      {values.gst && (
        <div>
          <h3 className="text-sm font-black uppercase tracking-widest text-ink">GST/HST number (optional)</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            For GST-registered businesses. GST/HST is still charged at payment. Your number is shown on your invoices for your tax records.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className={label} htmlFor="gst_number">GST/HST number</label>
              <input
                id="gst_number"
                name="gst_number"
                value={gst}
                onChange={(e) => setGst(e.target.value)}
                onBlur={() => !gstProblem && setGst(formatGst(normalizeGst(gst)))}
                placeholder="123456789 RT0001"
                autoComplete="off"
                maxLength={20}
                aria-invalid={showGstProblem}
                aria-describedby="gst-help"
                className={input}
              />
              <p id="gst-help" aria-live="polite" className={`mt-1.5 text-xs font-semibold ${showGstProblem ? "text-red-600" : gstSaved && values.gst.verified ? "text-green-700" : "text-muted-foreground"}`}>
                {showGstProblem ? gstProblem : gstSaved ? (values.gst.verified ? "Verified with the CRA registry" : "Saved, not verified yet") : ""}
              </p>
            </div>
            <div>
              <label className={label} htmlFor="gst_business_name">Registered business name</label>
              <input
                id="gst_business_name"
                name="gst_business_name"
                value={gstName}
                onChange={(e) => setGstName(e.target.value)}
                required={gst.trim() !== ""}
                placeholder="ABC Auto Parts Ltd."
                autoComplete="organization"
                maxLength={120}
                className={input}
              />
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} className="cm-button-dark min-w-40 disabled:opacity-60">
          {pending ? "Saving..." : "Save changes"}
        </button>
        {state && (
          <p role="status" className={`text-sm font-semibold ${state.ok ? "text-green-700" : "text-brand"}`}>
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}
