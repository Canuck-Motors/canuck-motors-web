"use client";
import { useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { actions, kinds, type Kind, type Status } from "@/lib/warranty-model";

const field =
  "mt-1.5 block w-full rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-base font-normal text-ink focus:border-brand focus:outline-brand";
const button =
  "rounded-full bg-brand px-5 py-3 text-sm font-bold text-white hover:bg-brand-dark disabled:opacity-50";
type Props = {
  order: string;
  item: number;
  unit: number;
  ticket?: string;
  baseline?: number;
  deliveryDate?: string;
  adminStatus?: Status;
};
export default function WarrantyForm({
  order,
  item,
  unit,
  ticket,
  baseline,
  deliveryDate,
  adminStatus,
}: Props) {
  const router = useRouter();
  const [next, setNext] = useState<Status | "">("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [failedFile, setFailedFile] = useState<Kind | null>(null);
  const errorId = useId();
  const [dateError, setDateError] = useState(false);
  // File IDs expire after one hour. Keep passed files only for this form session.
  const passed = useRef<Partial<Record<Kind, { id: string; until: number }>>>(
    {},
  );
  const [done, setDone] = useState(false);
  const files: Kind[] = adminStatus
    ? next === "inspection"
      ? ["label"]
      : []
    : ticket
      ? ["odometer", "part", "video"]
      : ["baseline"];
  const options = adminStatus ? actions[adminStatus] : null;
  if (adminStatus && !options) return null;
  if (done)
    return (
      <p
        role="status"
        className="rounded-xl bg-emerald-50 p-4 font-semibold text-emerald-900"
      >
        Saved. Your warranty status has been updated.
      </p>
    );
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const formElement = e.currentTarget;
    const data = new FormData(formElement);
    let current: Kind | null = null;
    const context = {
      order,
      item: String(item),
      unit: String(unit),
      ticket: ticket || "",
      admin: adminStatus ? "1" : "0",
      consent: String(data.get("consent") || ""),
    };
    async function post(form: FormData) {
      for (const [k, v] of Object.entries(context)) form.set(k, v);
      const res = await fetch("/api/warranty", {
        method: "POST",
        body: form,
      }).catch(() => null);
      if (!res)
        throw Error(
          "We lost the connection. Check your internet and try again.",
        );
      if (res.redirected)
        throw Error("Please sign in again, then reopen this order.");
      if (res.status === 413)
        throw Error(
          "Upload too large. Choose a video up to 6 MB or a photo or PDF up to 4 MB.",
        );
      const json = await res.json().catch(() => null);
      if (!json)
        throw Error(
          "We couldn’t finish this step. Please try again in a few minutes.",
        );
      if (!res.ok) throw Error(json.error || "Please retry.");
      return json.id;
    }
    setError("");
    setFailedFile(null);
    try {
      for (const k of files) {
        current = k;
        const file = data.get(k);
        if (
          k === "video" &&
          file instanceof File &&
          (!/\.(mp4|mov)$/i.test(file.name) || file.size > 6000000)
        )
          throw Error(
            "Choose an MP4 (.mp4) or MOV (.mov) video no larger than 6 MB.",
          );
        if (
          !(file instanceof File) ||
          !file.size ||
          (k !== "video" && file.size > 4000000)
        )
          throw Error(kinds[k] + " must be under 4 MB.");
      }
      for (const k of files) {
        current = k;
        const existing = passed.current[k];
        if (existing && existing.until > Date.now()) {
          data.set(k, existing.id);
          continue;
        }
        setBusy(
          (adminStatus ? "Saving " : "Checking ") +
            kinds[k].toLowerCase() +
            "…",
        );
        const upload = new FormData();
        const file = data.get(k) as File;
        if (k === "video" && file.size > 4000000) {
          const tail = new FormData();
          tail.set("kind", "video");
          tail.set("stage", "tail");
          tail.set("file", file.slice(4000000), "tail.bin");
          const token = await post(tail);
          upload.set("tail", token);
          upload.set("file", file.slice(0, 4000000, file.type), file.name);
        } else upload.set("file", file);
        upload.set("kind", k);
        const id = await post(upload);
        passed.current[k] = { id, until: Date.now() + 55 * 60000 };
        data.set(k, id);
      }
      current = null;
      setBusy("Saving…");
      await post(data);
      setDone(true);
      router.refresh();
    } catch (err) {
      if (!current) passed.current = {};
      setFailedFile(current);
      if (current) {
        const input = formElement.elements.namedItem(current);
        if (input instanceof HTMLInputElement)
          requestAnimationFrame(() => input.focus());
      }
      setError(err instanceof Error ? err.message : "Please try again.");
    } finally {
      setBusy("");
    }
  }
  return (
    <form onSubmit={submit} className="mt-5 space-y-5">
      <fieldset
        disabled={!!busy}
        className="min-w-0 space-y-5 text-sm font-semibold"
      >
        {adminStatus ? (
          <>
            <label className="block">
              Next step
              <select
                required
                name="next"
                value={next}
                onChange={(e) => setNext(e.target.value as Status)}
                className={field}
              >
                <option value="">Choose an action</option>
                {Object.entries(options || {}).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {(next === "inspection" || next === "shipped") && (
              <div className="rounded-xl bg-amber-50 p-4">
                <p className="mb-3 font-normal">
                  {next === "inspection"
                    ? "Arrange express pickup or return postage to Canuck Motors. Attach the prepaid carrier PDF below."
                    : "Dispatch the replacement by express shipping before recording it here."}{" "}
                  Canuck Motors pays all shipping costs.
                </p>
                <label>
                  Express carrier and tracking number
                  <input
                    name="tracking"
                    className={field}
                    required
                    minLength={3}
                    maxLength={120}
                  />
                </label>
                <label className="mt-3 flex gap-2">
                  <input required type="checkbox" /> I confirmed express
                  shipping at no charge to the customer.
                </label>
              </div>
            )}
            <label className="block">
              Message to customer (optional)
              <textarea className={field} name="note" maxLength={600} />
            </label>
          </>
        ) : (
          <>
            {!ticket ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {[
                  ["year", "Year", "2021"],
                  ["make", "Make", "Ford"],
                  ["model", "Model", "F-150"],
                  ["trim", "Trim", "XLT"],
                  ["engine", "Engine", "3.5 L V6"],
                  ["position", "Part position (optional)", "Front axle"],
                  ["vin", "Last 6 VIN characters (optional)", "123456"],
                ].map(([name, label, example]) => (
                  <label key={name}>
                    {label}
                    <input
                      name={name}
                      className={field}
                      required={!["position", "vin"].includes(name)}
                      maxLength={
                        name === "vin" ? 6 : name === "position" ? 80 : 100
                      }
                      pattern={
                        name === "year"
                          ? "[0-9]{4}"
                          : name === "vin"
                            ? "[a-hj-npr-zA-HJ-NPR-Z0-9]{6}"
                            : undefined
                      }
                      placeholder={example}
                    />
                  </label>
                ))}
              </div>
            ) : (
              <>
                <label className="block">
                  Installation date
                  <input
                    type="date"
                    className={field + " aria-invalid:border-red-600"}
                    name="installed"
                    max={deliveryDate}
                    aria-invalid={dateError}
                    aria-describedby={dateError ? errorId + "-date" : undefined}
                    onChange={(e) =>
                      setDateError(e.currentTarget.validity.rangeOverflow)
                    }
                    onInvalid={(e) => {
                      if (e.currentTarget.validity.rangeOverflow) {
                        e.preventDefault();
                        setDateError(true);
                        e.currentTarget.focus();
                      }
                    }}
                    required
                  />
                  {dateError && (
                    <span
                      id={errorId + "-date"}
                      role="alert"
                      className="mt-2 block rounded-xl bg-red-50 p-3 text-sm text-red-800"
                    >
                      Installation date cannot be later than the delivery date (
                      {deliveryDate}).
                    </span>
                  )}
                </label>
                <label className="block">
                  What went wrong?
                  <textarea
                    className={field}
                    name="issue"
                    rows={4}
                    required
                    minLength={10}
                    maxLength={2000}
                    placeholder="Describe the symptoms, when they started and any diagnosis."
                  />
                </label>
              </>
            )}
            <label className="block">
              Current odometer (km)
              <input
                type="number"
                name="km"
                required
                min={baseline ?? 0}
                max={9999999}
                className={field}
                placeholder="Whole kilometres"
              />
            </label>
            <div>
              <h3 className="font-bold">Original camera evidence</h3>
              <p className="mt-1 text-sm font-normal text-zinc-600">
                Show the mileage and units clearly.{" "}
                {ticket &&
                  "Include the affected part and any visible damage. Use an original camera recording. "}
                Use JPG or PNG photos. Maximum 4 MB per photo. Keep faces and
                personal documents out of frame.
              </p>
            </div>
          </>
        )}
        {files.map((k) => (
          <div key={k}>
            <label className="block">
              {kinds[k]}
              {k === "video" && (
                <span className="mt-1 block text-sm font-medium text-zinc-700">
                  MP4 (.mp4) or MOV (.mov) · Maximum 6 MB · Under 60 seconds
                </span>
              )}
              <input
                required
                name={k}
                type="file"
                aria-invalid={failedFile === k}
                aria-describedby={failedFile === k ? errorId : undefined}
                onChange={() => {
                  delete passed.current[k];
                  if (failedFile === k) {
                    setFailedFile(null);
                    setError("");
                  }
                }}
                accept={
                  k === "label"
                    ? "application/pdf"
                    : k === "video"
                      ? ".mp4,.mov,video/mp4,video/quicktime"
                      : "image/jpeg,image/png"
                }
                className="mt-2 block w-full rounded-xl border border-dashed aria-invalid:border-red-500 border-zinc-300 p-3 text-xs font-normal file:mr-3 file:rounded-full file:border-0 file:bg-zinc-100 file:px-3 file:py-2 file:font-semibold"
              />
            </label>
            {failedFile === k && (
              <div
                id={errorId}
                role="alert"
                className="mt-2 rounded-xl bg-red-50 p-3 text-sm font-normal text-red-900"
              >
                <p>{error}</p>
                {!adminStatus && (
                  <p className="mt-1">
                    Need help?{" "}
                    <a
                      href="tel:+16044450147"
                      className="font-semibold underline"
                    >
                      Call 604-445-0147
                    </a>
                    .
                  </p>
                )}
              </div>
            )}
          </div>
        ))}
        {!adminStatus && (
          <label className="flex items-start gap-2 font-normal">
            <input
              name="consent"
              value="yes"
              className="mt-1"
              type="checkbox"
              required
            />
            I confirm these are original captures and consent to Sightengine
            checking them for AI generation. Only files that pass will be saved
            for review.
          </label>
        )}
        {adminStatus && next && (
          <label className="flex gap-2">
            <input key={next} type="checkbox" required />
            Confirm this update and notify both parties.
          </label>
        )}
      </fieldset>
      {error && !failedFile && (
        <p
          role="alert"
          className="rounded-xl bg-red-50 p-3 text-sm text-red-900"
        >
          {error}
        </p>
      )}
      <button disabled={!!busy || (!!adminStatus && !next)} className={button}>
        {busy ||
          (adminStatus
            ? "Save and notify"
            : ticket
              ? "Submit warranty claim"
              : "Register this part")}
      </button>
    </form>
  );
}
