"use client";
import WarrantyProgress from "@/components/account/WarrantyProgress";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { actions, kinds, type Kind, type Status } from "@/lib/warranty-model";

const MB = 1000000;
const PHOTO_MAX = 6 * MB;
const VIDEO_MAX = 6 * MB;
const LABEL_MAX = 4 * MB;
const CHUNK = 4 * MB;

const field =
  "mt-1.5 block w-full rounded-xl border bg-white px-3 py-2.5 text-base font-normal text-ink transition-colors focus:outline-brand";
const ok = "border-zinc-300 focus:border-brand";
const bad = "border-red-500 bg-red-50/40";
const good = "border-emerald-500";
const button =
  "w-full rounded-full bg-brand px-6 py-3.5 text-base font-bold text-white shadow-sm transition hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto";

type Props = {
  order: string;
  item: number;
  unit: number;
  ticket?: string;
  baseline?: number;
  deliveryDate?: string;
  adminStatus?: Status;
};
type Info = {
  name: string;
  size: number;
  url?: string;
  error?: string;
  warn?: string;
  seconds?: number;
};
type Odo =
  | { state: "idle" }
  | { state: "checking" }
  | { state: "read"; km: number; miles?: number }
  | { state: "unclear" };

const fmt = (n: number) => n.toLocaleString("en-CA");
const size = (n: number) =>
  n >= MB ? (n / MB).toFixed(1) + " MB" : Math.round(n / 1000) + " KB";
const near = (entered: number, read: number) =>
  Math.abs(entered - read) <= Math.max(3, Math.round(entered * 0.005));

// Shrinks a photo so the odometer read is fast and never hits the upload size limit.
async function shrink(file: File): Promise<Blob | null> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise((r) => c.toBlob(r, "image/jpeg", 0.82));
  } catch {
    return null;
  }
}

// Picks evenly spaced still frames from a video, right in the browser.
async function extractFrames(file: File, count = 6): Promise<Blob[]> {
  const url = URL.createObjectURL(file);
  try {
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.src = url;
    await new Promise<void>((res, rej) => {
      v.onloadedmetadata = () => res();
      v.onerror = () => rej(new Error("decode"));
    });
    const d = v.duration;
    if (!Number.isFinite(d) || d <= 0) throw new Error("decode");
    const c = document.createElement("canvas");
    const scale = Math.min(1, 720 / Math.max(v.videoWidth || 720, v.videoHeight || 720));
    c.width = Math.max(2, Math.round((v.videoWidth || 720) * scale));
    c.height = Math.max(2, Math.round((v.videoHeight || 720) * scale));
    const ctx = c.getContext("2d")!;
    const out: Blob[] = [];
    for (let i = 0; i < count; i++) {
      v.currentTime = Math.min(d - 0.05, (d * (i + 0.5)) / count);
      await new Promise<void>((res, rej) => {
        v.onseeked = () => res();
        v.onerror = () => rej(new Error("decode"));
      });
      ctx.drawImage(v, 0, 0, c.width, c.height);
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.85));
      if (!blob) throw new Error("decode");
      out.push(blob);
    }
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function sha256(file: File) {
  const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

function validate(k: Kind, file: File): Pick<Info, "error"> {
  if (k === "video") {
    if (!/\.(mp4|mov)$/i.test(file.name))
      return { error: "Please choose an MP4 or MOV video." };
    if (file.size > VIDEO_MAX)
      return {
        error: `This video is ${size(file.size)}. The limit is 6 MB. Record a shorter clip or lower the quality.`,
      };
  } else if (k === "label") {
    if (file.size > LABEL_MAX) return { error: "PDF must be under 4 MB." };
  } else {
    if (!/\.(jpe?g|png)$/i.test(file.name) && !/^image\/(jpeg|png)$/.test(file.type))
      return { error: "Please choose a JPG or PNG photo." };
    if (file.size > PHOTO_MAX)
      return {
        error: `This photo is ${size(file.size)}. The limit is 6 MB. Try a smaller size or a screenshot-free original.`,
      };
  }
  if (!file.size) return { error: "This file looks empty. Choose another one." };
  return {};
}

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
  const [stage, setStage] = useState(0);
  const [error, setError] = useState("");
  const [failedFile, setFailedFile] = useState<Kind | null>(null);
  const errorId = useId();
  const [installed, setInstalled] = useState("");
  const [km, setKm] = useState("");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [infos, setInfos] = useState<Partial<Record<Kind, Info>>>({});
  const [odo, setOdo] = useState<Partial<Record<Kind, Odo>>>({});
  const [drag, setDrag] = useState<Kind | null>(null);
  const inputs = useRef<Partial<Record<Kind, HTMLInputElement | null>>>({});
  const readings = useRef<Partial<Record<Kind, File>>>({});
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "America/Vancouver",
  });
  // File IDs expire after one hour. Keep passed files only for this form session.
  const passed = useRef<Partial<Record<Kind, { id: string; until: number }>>>(
    {},
  );
  const [done, setDone] = useState(false);
  const files: Kind[] = adminStatus
    ? []
    : ticket
      ? ["odometer", "part", "video"]
      : ["baseline"];
  const odoKind: Kind | null = adminStatus ? null : ticket ? "odometer" : "baseline";
  const options = adminStatus ? actions[adminStatus] : null;

  // Live checks ----------------------------------------------------------
  const kmNum = /^\d{1,7}$/.test(km) ? Number(km) : null;
  let kmError = "";
  if (touched.km || km) {
    if (!km) kmError = touched.km ? "Enter the odometer reading in whole kilometres." : "";
    else if (kmNum === null) kmError = "Use digits only, for example 84500.";
    else if (baseline !== undefined && kmNum < baseline)
      kmError = `This is lower than the ${fmt(baseline)} km you registered. The reading can only go up.`;
  }
  let dateError = "";
  if (installed) {
    if (deliveryDate && installed < deliveryDate)
      dateError = `Installation can’t be earlier than your delivery date (${deliveryDate}).`;
    else if (installed > today) dateError = "Installation date can’t be in the future.";
  } else if (touched.installed) dateError = "Choose the date the part was installed.";

  const odoNow = odoKind ? odo[odoKind] : undefined;
  const mismatch =
    odoNow?.state === "read" && kmNum !== null && !near(kmNum, odoNow.km)
      ? odoNow.miles
        ? `Your odometer is in miles (${fmt(odoNow.miles)} mi). Please enter it in kilometres: about ${fmt(odoNow.km)} km.`
        : `The photo shows about ${fmt(odoNow.km)} km, but you entered ${fmt(kmNum)} km. Fix the number or upload a clearer photo.`
      : "";

  useEffect(() => {
    // Revoke preview URLs when the form closes.
    return () => Object.values(infos).forEach((i) => i?.url && URL.revokeObjectURL(i.url));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function readFromPhoto(k: Kind, file: File) {
    setOdo((o) => ({ ...o, [k]: { state: "checking" } }));
    const small = await shrink(file);
    if (readings.current[k] !== file) return;
    if (!small) return setOdo((o) => ({ ...o, [k]: { state: "unclear" } }));
    const form = new FormData();
    form.set("check", "odometer");
    form.set("admin", "0");
    form.set("file", small, "odometer.jpg");
    const res = await fetch("/api/warranty", { method: "POST", body: form }).catch(() => null);
    const json = await res?.json().catch(() => null);
    if (readings.current[k] !== file) return;
    setOdo((o) => ({
      ...o,
      [k]:
        json?.status === "read" && typeof json.km === "number"
          ? { state: "read", km: json.km, miles: typeof json.miles === "number" ? json.miles : undefined }
          : { state: "unclear" },
    }));
  }

  function pick(k: Kind, file: File | undefined) {
    delete passed.current[k];
    setFailedFile(null);
    setError("");
    const previous = infos[k]?.url;
    if (previous) URL.revokeObjectURL(previous);
    readings.current[k] = file;
    setOdo((o) => ({ ...o, [k]: { state: "idle" } }));
    if (!file) return setInfos((i) => ({ ...i, [k]: undefined }));
    const info: Info = { name: file.name, size: file.size, ...validate(k, file) };
    if (!info.error && k !== "label") info.url = URL.createObjectURL(file);
    setInfos((i) => ({ ...i, [k]: info }));
    if (info.error) return;
    if (k === "video" && info.url) {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.muted = true;
      v.onloadedmetadata = () => {
        if (readings.current[k] !== file) return;
        const seconds = Math.round(v.duration);
        setInfos((i) => ({
          ...i,
          [k]:
            seconds > 60
              ? { ...info, seconds, error: `This video is ${seconds} seconds long. Please keep it under 60 seconds.` }
              : { ...info, seconds },
        }));
      };
      v.onerror = () => {
        if (readings.current[k] !== file) return;
        setInfos((i) => ({
          ...i,
          [k]: {
            ...info,
            warn: "Your browser can’t preview this video. On iPhone, set Settings → Camera → Formats → Most Compatible, then record again if the upload fails.",
          },
        }));
      };
      v.src = info.url;
    }
    if (k === odoKind) void readFromPhoto(k, file);
  }

  function drop(k: Kind, e: DragEvent) {
    e.preventDefault();
    setDrag(null);
    const file = e.dataTransfer.files?.[0];
    const input = inputs.current[k];
    if (!file || !input) return;
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    pick(k, file);
  }

  if (adminStatus && !options) return null;
  if (done)
    return (
      <div
        role="status"
        className="rounded-2xl bg-emerald-50 p-5 text-emerald-900"
      >
        <p className="text-lg font-bold">All set ✓</p>
        <p className="mt-1">
          {adminStatus
            ? "Saved. Your warranty status has been updated."
            : ticket
              ? "Your claim was sent. We’ll email you the next steps."
              : "Your part is registered. Keep your installation records safe."}
        </p>
      </div>
    );

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setTouched({ km: true, installed: true });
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
        throw Error("Upload too large. Choose a video or photo up to 6 MB.");
      const json = await res.json().catch(() => null);
      if (!json)
        throw Error(
          "We couldn’t finish this step. Please try again in a few minutes.",
        );
      if (!res.ok) throw Error(json.error || "Please retry.");
      return json;
    }
    setError("");
    setFailedFile(null);
    try {
      if (dateError || kmError || mismatch) {
        const first = dateError
          ? "installed"
          : kmError
            ? "km"
            : odoKind || "km";
        const el = formElement.elements.namedItem(first);
        if (el instanceof HTMLInputElement) el.focus();
        throw Error(dateError || kmError || mismatch);
      }
      for (const k of files) {
        current = k;
        const file = data.get(k);
        if (!(file instanceof File) || !file.size)
          throw Error("Please choose a file for: " + kinds[k] + ".");
        const problem = validate(k, file).error || infos[k]?.error;
        if (problem) throw Error(problem);
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
      for (const k of files) {
        current = k;
        setStage(files.indexOf(k));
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
        if (k !== "label" && file.size > CHUNK) {
          const tail = new FormData();
          tail.set("kind", k);
          tail.set("stage", "tail");
          tail.set("file", file.slice(CHUNK), "tail.bin");
          const token = (await post(tail)).id;
          upload.set("tail", token);
          upload.set("file", file.slice(0, CHUNK, file.type), file.name);
        } else upload.set("file", file);
        if (k === "video") {
          setBusy("Checking video frames…");
          let frames: Blob[];
          try {
            frames = await extractFrames(file);
          } catch {
            throw Error(
              "We couldn’t read this video in your browser. Try Chrome or Safari, or record again as MP4 (iPhone: Settings → Camera → Formats → Most Compatible).",
            );
          }
          const check = new FormData();
          check.set("check", "frames");
          check.set("kind", "video");
          check.set("hash", await sha256(file));
          frames.forEach((b, i) => check.append("frames", b, "frame" + i + ".jpg"));
          upload.set("screen", (await post(check)).token);
          setBusy("Uploading video…");
        }
        upload.set("kind", k);
        if ((k === "odometer" || k === "baseline") && kmNum !== null)
          upload.set("km", String(kmNum));
        const id = (await post(upload)).id;
        passed.current[k] = { id, until: Date.now() + 55 * 60000 };
        data.set(k, id);
      }
      current = null;
      setStage(files.length);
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

  const step = (n: number, title: string, hint?: string) => (
    <div className="flex items-start gap-3">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-white">
        {n}
      </span>
      <div>
        <h3 className="text-base font-bold text-ink">{title}</h3>
        {hint && <p className="text-sm font-normal text-zinc-600">{hint}</p>}
      </div>
    </div>
  );
  const msg = (text: string, tone: "red" | "amber" | "green" = "red") => (
    <span
      role={tone === "red" ? "alert" : "status"}
      className={
        "mt-2 block rounded-xl p-3 text-sm font-medium " +
        (tone === "red"
          ? "bg-red-50 text-red-800"
          : tone === "amber"
            ? "bg-amber-50 text-amber-900"
            : "bg-emerald-50 text-emerald-800")
      }
    >
      {text}
    </span>
  );

  function tile(k: Kind) {
    const info = infos[k];
    const isVideo = k === "video";
    const o = odo[k];
    const hint =
      k === "video"
        ? "MP4 or MOV · up to 6 MB · under 60 seconds"
        : k === "label"
          ? "PDF · up to 4 MB"
          : "JPG or PNG · up to 6 MB";
    const tip: Partial<Record<Kind, string>> = {
      baseline: "Show the full odometer display with the digits and “km” clearly visible.",
      odometer: "Show the full odometer display with the digits and “km” clearly visible.",
      part: "Show the affected part and any visible damage or leaks.",
      video: "Show the part and demonstrate the problem. Original camera recording only.",
    };
    return (
      <div key={k}>
        <p className="font-bold">{kinds[k]}</p>
        {tip[k] && <p className="text-sm font-normal text-zinc-600">{tip[k]}</p>}
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(k);
          }}
          onDragLeave={() => setDrag(null)}
          onDrop={(e) => drop(k, e)}
          className={
            "mt-2 flex cursor-pointer flex-col items-center gap-3 rounded-2xl border-2 border-dashed p-4 text-center transition sm:flex-row sm:text-left " +
            (info?.error || failedFile === k
              ? "border-red-400 bg-red-50/50"
              : info
                ? "border-emerald-400 bg-emerald-50/40"
                : drag === k
                  ? "border-brand bg-brand/5"
                  : "border-zinc-300 bg-zinc-50 hover:border-brand")
          }
        >
          {info?.url && !isVideo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={info.url}
              alt={"Preview of " + kinds[k].toLowerCase()}
              className="h-24 w-32 shrink-0 rounded-xl object-cover"
            />
          ) : info?.url && isVideo ? (
            <video
              src={info.url}
              muted
              playsInline
              className="h-24 w-32 shrink-0 rounded-xl bg-black object-cover"
            />
          ) : (
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-white text-2xl shadow-sm">
              {isVideo ? "🎥" : k === "label" ? "📄" : "📷"}
            </span>
          )}
          <span className="min-w-0 flex-1">
            {info ? (
              <>
                <span className="block truncate text-sm font-bold">{info.name}</span>
                <span className="block text-sm font-normal text-zinc-600">
                  {size(info.size)}
                  {info.seconds ? ` · ${info.seconds}s` : ""}
                  {!info.error && " · ready"}
                </span>
                <span className="mt-1 block text-sm font-semibold text-brand underline">
                  Choose a different file
                </span>
              </>
            ) : (
              <>
                <span className="block text-sm font-bold text-brand">
                  Tap to {isVideo ? "choose or record a video" : "take or choose a photo"}
                </span>
                <span className="block text-sm font-normal text-zinc-600">
                  or drag and drop here · {hint}
                </span>
              </>
            )}
          </span>
          <input
            ref={(el) => {
              inputs.current[k] = el;
            }}
            required
            name={k}
            type="file"
            className="sr-only"
            aria-invalid={!!info?.error || failedFile === k}
            aria-describedby={failedFile === k ? errorId : undefined}
            onChange={(e) => pick(k, e.currentTarget.files?.[0])}
            accept={
              k === "label"
                ? "application/pdf"
                : isVideo
                  ? ".mp4,.mov,video/mp4,video/quicktime"
                  : "image/jpeg,image/png"
            }
          />
        </label>
        {info?.error && msg(info.error)}
        {info?.warn && msg(info.warn, "amber")}
        {k === odoKind && info && !info.error && (
          <>
            {o?.state === "checking" && msg("Reading the odometer from your photo…", "amber")}
            {o?.state === "read" &&
              kmNum !== null &&
              (near(kmNum, o.km)
                ? msg(`Photo shows about ${fmt(o.km)} km. That matches what you entered ✓`, "green")
                : msg(mismatch))}
            {o?.state === "read" &&
              kmNum === null &&
              msg(`Photo shows about ${fmt(o.km)} km. Enter the same number above.`, "amber")}
            {o?.state === "unclear" &&
              msg("We couldn’t read the digits automatically. Make sure the photo is sharp and shows the total odometer. You can still continue.", "amber")}
          </>
        )}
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
                <a href="tel:+16044450147" className="font-semibold underline">
                  Call 604-445-0147
                </a>
                .
              </p>
            )}
          </div>
        )}
      </div>
    );
  }

  const blocked = !!dateError || !!kmError || !!mismatch || Object.values(infos).some((i) => i?.error);

  return (
    <form onSubmit={submit} className="mt-5 space-y-6">
      <fieldset
        disabled={!!busy}
        className="min-w-0 space-y-6 text-sm font-semibold"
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
                className={field + " " + ok}
              >
                <option value="">Choose an action</option>
                {Object.entries(options || {}).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {next === "inspection" && (
              <p className="rounded-xl bg-amber-50 p-4 font-normal">
                We’ll create the warranty inspection label (same as returns)
                and email it to the customer with your message. Canuck Motors
                pays the shipping.
              </p>
            )}
            {next === "shipped" && (
              <div className="rounded-xl bg-amber-50 p-4">
                <p className="mb-3 font-normal">
                  Dispatch the replacement by express shipping before recording
                  it here. Canuck Motors pays all shipping costs.
                </p>
                <label>
                  Express carrier and tracking number
                  <input
                    name="tracking"
                    className={field + " " + ok}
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
              <textarea className={field + " " + ok} name="note" maxLength={600} />
            </label>
          </>
        ) : (
          <>
            {!ticket ? (
              <section className="space-y-4">
                {step(1, "Your vehicle", "Tell us where this part is installed.")}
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
                        className={field + " " + ok}
                        required={!["position", "vin"].includes(name)}
                        maxLength={
                          name === "vin" ? 6 : name === "position" ? 80 : 100
                        }
                        inputMode={name === "year" ? "numeric" : undefined}
                        pattern={
                          name === "year"
                            ? "(19[89][0-9]|20[0-9]{2})"
                            : name === "vin"
                              ? "[a-hj-npr-zA-HJ-NPR-Z0-9]{6}"
                              : undefined
                        }
                        title={
                          name === "year"
                            ? "Four-digit year, for example 2021"
                            : name === "vin"
                              ? "Six letters or digits (no I, O or Q)"
                              : undefined
                        }
                        placeholder={example}
                      />
                    </label>
                  ))}
                </div>
              </section>
            ) : (
              <section className="space-y-4">
                {step(1, "What happened", "A few details help us approve your claim faster.")}
                <label className="block">
                  Installation date
                  <input
                    type="date"
                    className={field + " " + (dateError ? bad : installed ? good : ok)}
                    name="installed"
                    min={deliveryDate}
                    max={today}
                    value={installed}
                    aria-invalid={!!dateError}
                    onChange={(e) => setInstalled(e.currentTarget.value)}
                    onBlur={() => setTouched((t) => ({ ...t, installed: true }))}
                    required
                  />
                  {deliveryDate && !dateError && (
                    <span className="mt-1 block text-sm font-normal text-zinc-600">
                      Between your delivery date ({deliveryDate}) and today.
                    </span>
                  )}
                  {dateError && msg(dateError)}
                </label>
                <label className="block">
                  What went wrong?
                  <textarea
                    className={field + " " + ok}
                    name="issue"
                    rows={4}
                    required
                    minLength={10}
                    maxLength={2000}
                    placeholder="Describe the symptoms, when they started and any diagnosis."
                  />
                </label>
              </section>
            )}
            <section className="space-y-4">
              {step(
                2,
                "Odometer",
                ticket
                  ? "Enter your current reading, then add a photo that shows the same number."
                  : "Enter the reading today, then add a photo that shows the same number.",
              )}
              <label className="block">
                {ticket ? "Current odometer (km)" : "Odometer reading (km)"}
                <input
                  type="text"
                  inputMode="numeric"
                  name="km"
                  required
                  value={km}
                  onChange={(e) => setKm(e.currentTarget.value.replace(/[\s,]/g, ""))}
                  onBlur={() => setTouched((t) => ({ ...t, km: true }))}
                  aria-invalid={!!kmError || !!mismatch}
                  className={field + " " + (kmError || mismatch ? bad : km && kmNum !== null ? good : ok)}
                  placeholder="Whole kilometres, e.g. 84500"
                />
                {baseline !== undefined && !kmError && (
                  <span className="mt-1 block text-sm font-normal text-zinc-600">
                    Registered at {fmt(baseline)} km. Today’s reading must be the same or higher.
                  </span>
                )}
                {kmError && msg(kmError)}
              </label>
            </section>
            <section className="space-y-4">
              {step(
                3,
                "Photos and video",
                "Original camera captures only. Keep faces and personal documents out of frame.",
              )}
            </section>
          </>
        )}
        {files.map((k) => tile(k))}
        {!adminStatus && (
          <label className="flex items-start gap-2 rounded-xl bg-zinc-50 p-3 font-normal">
            <input
              name="consent"
              value="yes"
              className="mt-1"
              type="checkbox"
              required
            />
            <span>
              I confirm these are original captures. I consent to Sightengine
              checking them for AI generation and to an AI service reading the
              odometer photo. Only files that pass are saved for review.
            </span>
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
      <div>
        <button
          disabled={!!busy || (!!adminStatus && !next)}
          className={button}
          aria-describedby={blocked ? errorId + "-blocked" : undefined}
        >
          {busy && (
            <span
              aria-hidden="true"
              className="mr-2 inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white align-[-2px]"
            />
          )}
          {busy ||
            (adminStatus
              ? "Save and notify"
              : ticket
                ? "Submit warranty claim"
                : "Register this part")}
        </button>
        {busy && (
          <WarrantyProgress
            stage={stage}
            message={busy}
            steps={[
              ...files.map((k) =>
                (k === "video" ? "Reviewing " : "Inspecting ") + kinds[k].toLowerCase(),
              ),
              adminStatus ? "Saving update and sending emails" : ticket ? "Filing your claim" : "Registering your part",
            ]}
          />
        )}
        {busy && (
          <p className="mt-2 text-sm font-normal text-zinc-600" role="status">
            Please keep this page open. Large videos can take a little while.
          </p>
        )}
        {blocked && !busy && (
          <p id={errorId + "-blocked"} className="mt-2 text-sm font-normal text-red-800">
            Fix the highlighted items above, then submit.
          </p>
        )}
      </div>
    </form>
  );
}
