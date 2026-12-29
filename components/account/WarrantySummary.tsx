import { stages, type RecordView } from "@/lib/warranty-model";
export default function WarrantySummary({
  record: r,
  admin = false,
}: {
  record: RecordView;
  admin?: boolean;
}) {
  const [title, description] = stages[r.status];
  return (
    <div className="mt-4 space-y-3 text-sm">
      <div className="rounded-xl bg-zinc-50 p-4">
        <p className="font-bold text-ink">{title}</p>
        {!admin && <p className="mt-1 text-zinc-600">{description}</p>}
        <p className="mt-3 font-semibold">
          {[
            r.vehicle.year,
            r.vehicle.make,
            r.vehicle.model,
            r.vehicle.trim,
            r.vehicle.engine,
            r.vehicle.position,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {r.vehicle.vin && <p>VIN ending in {r.vehicle.vin}</p>}
        <p>
          Registered {new Date(r.registered_at).toLocaleDateString("en-CA")} ·{" "}
          {r.baseline_km.toLocaleString("en-CA")} km
        </p>
        {r.claim_km != null && (
          <p>
            Claimed {new Date(r.claimed_at!).toLocaleDateString("en-CA")} ·{" "}
            {r.claim_km.toLocaleString("en-CA")} km ·{" "}
            {(r.claim_km - r.baseline_km).toLocaleString("en-CA")} km since
            registration
          </p>
        )}
      </div>
      {r.issue && <p className="whitespace-pre-line break-words">{r.issue}</p>}
      {r.note && <p>Team update · {r.note}</p>}
      {r.inbound && <p>
          {r.inbound.startsWith("WTY-") ? "Claim reference" : "Return tracking"} ·{" "}
          {r.inbound}
        </p>}
      {r.status === "inspection" && (
        <a
          className="inline-block font-bold text-brand underline"
          href={
            "/api/warranty?id=" +
            r.id +
            "&kind=label" +
            (admin ? "&admin=1" : "")
          }
        >
          Download inspection label (PDF)
        </a>
      )}
      {r.outbound && <p>Replacement tracking · {r.outbound}</p>}
    </div>
  );
}
