import { stages, type RecordView } from "@/lib/warranty-model";

const steps = [
  ["Registered", ["registered"]],
  ["Claim sent", ["submitted"]],
  ["Inspection", ["inspection", "received"]],
  ["Approved", ["approved"]],
  ["Shipped", ["shipped"]],
  ["Delivered", ["completed"]],
] as const;

const date = (d: string) =>
  new Date(d).toLocaleDateString("en-CA", {
    dateStyle: "medium",
    timeZone: "America/Vancouver",
  });
const km = (n: number) => n.toLocaleString("en-CA") + " km";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-zinc-50 p-3.5">
      <dt className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
        {label}
      </dt>
      <dd className="mt-1 font-semibold text-ink">{children}</dd>
    </div>
  );
}

export default function WarrantySummary({
  record: r,
  admin = false,
}: {
  record: RecordView;
  admin?: boolean;
}) {
  const [title, description] = stages[r.status];
  const current = steps.findIndex(([, s]) =>
    (s as readonly string[]).includes(r.status),
  );
  const done = r.status === "completed";
  // The claim text is stored as "Installed YYYY-MM-DD\n<problem>".
  const [first = "", ...rest] = (r.issue ?? "").split("\n");
  const installed = first.startsWith("Installed ")
    ? first.slice(10)
    : "";
  const problem = installed ? rest.join("\n") : (r.issue ?? "");
  const vehicle = [
    r.vehicle.year,
    r.vehicle.make,
    r.vehicle.model,
    r.vehicle.trim,
    r.vehicle.engine,
    r.vehicle.position,
  ]
    .filter(Boolean)
    .join(" ");
  const label =
    "/api/warranty?id=" + r.id + "&kind=label" + (admin ? "&admin=1" : "");
  return (
    <div className="mt-5 space-y-5 text-sm">
      {!admin && (
        <>
          <div
            className={`rounded-2xl p-4 ${
              done ? "bg-emerald-50 ring-1 ring-emerald-200" : "bg-brand-tint ring-1 ring-brand/15"
            }`}
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              Current status
            </p>
            <p className={`mt-1 text-lg font-black ${done ? "text-emerald-800" : "text-brand"}`}>
              {title}
            </p>
            <p className="mt-1 leading-6 text-zinc-700">{description}</p>
          </div>
          <ol className="grid grid-cols-6 gap-1.5" aria-label="Warranty progress">
            {steps.map(([name], i) => (
              <li key={name} className="min-w-0 text-center">
                <span
                  aria-hidden="true"
                  className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full text-xs font-black ${
                    i < current || done
                      ? "bg-emerald-500 text-white"
                      : i === current
                        ? "bg-brand text-white ring-4 ring-brand/20"
                        : "bg-zinc-200 text-zinc-500"
                  }`}
                >
                  {i < current || done ? "✓" : i + 1}
                </span>
                <span
                  className={`mt-1.5 block text-[11px] leading-tight ${
                    i === current ? "font-black text-ink" : "text-zinc-500"
                  }`}
                >
                  {name}
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
      <dl className="grid gap-2.5 sm:grid-cols-2">
        <Field label="Vehicle">
          {vehicle}
          {r.vehicle.vin && (
            <span className="block text-xs font-medium text-zinc-500">
              VIN ending {r.vehicle.vin}
            </span>
          )}
        </Field>
        <Field label="Registered">
          {date(r.registered_at)}
          <span className="block text-xs font-medium text-zinc-500">
            Odometer {km(r.baseline_km)}
          </span>
        </Field>
        {r.claim_km != null && r.claimed_at && (
          <Field label="Claim opened">
            {date(r.claimed_at)}
            <span className="block text-xs font-medium text-zinc-500">
              Odometer {km(r.claim_km)} · {km(r.claim_km - r.baseline_km)} since
              registration
            </span>
          </Field>
        )}
        {installed && <Field label="Installed on">{installed}</Field>}
      </dl>
      {problem && (
        <div className="rounded-xl border border-zinc-200 p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
            Problem described
          </p>
          <p className="mt-1 whitespace-pre-line break-words">{problem}</p>
        </div>
      )}
      {r.note && (
        <div className="rounded-xl border-l-4 border-brand bg-brand-tint p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-brand">
            Message from Canuck Motors
          </p>
          <p className="mt-1 whitespace-pre-line break-words">{r.note}</p>
        </div>
      )}
      {(r.inbound || r.outbound) && (
        <dl className="grid gap-2.5 sm:grid-cols-2">
          {r.inbound && (
            <Field
              label={r.inbound.startsWith("WTY-") ? "Claim reference" : "Return tracking"}
            >
              {r.inbound}
            </Field>
          )}
          {r.outbound && <Field label="Replacement tracking">{r.outbound}</Field>}
        </dl>
      )}
      {r.status === "inspection" && (
        <a
          className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-3 font-bold text-white"
          href={label}
        >
          ⬇ Download inspection label (PDF)
        </a>
      )}
    </div>
  );
}
