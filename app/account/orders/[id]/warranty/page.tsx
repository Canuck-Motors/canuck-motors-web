import WarrantyWindow from "@/components/account/WarrantyWindow";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import {
  actor,
  claimTicket,
  enabled,
  localWarrantyPreview,
  warrantySetupIssues,
  orderInfo,
  validTicket,
} from "@/lib/warranty";
import { deliveryDay, week } from "@/lib/warranty-model";
import WarrantyForm from "@/components/account/WarrantyForm";
import WarrantySummary from "@/components/account/WarrantySummary";
export const instant = false;
export const metadata = {
  title: "Product warranty",
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ claim?: string; ticket?: string }>;
}) {
  await connection();
  const { id } = await params;
  const { claim, ticket } = await searchParams;
  const path = "/account/orders/" + id + "/warranty";
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const user = await actor();
  if (!user) redirect("/login?next=" + encodeURIComponent(path));
  const state = await orderInfo(id, user);
  if (!state) notFound();
  const preview = localWarrantyPreview && !enabled();
  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-9 text-ink">
      <div className="mx-auto max-w-3xl">
        <Link href={"/account/orders/" + id} className="text-sm font-semibold">
          ← Order {state.number}
        </Link>
        <h1 className="mt-4 text-3xl font-black tracking-tight">
          Product warranty
        </h1>
        <p className="mt-2 text-sm text-zinc-600">
          {!enabled() && !preview
            ? "New online submissions are currently unavailable. Contact us for warranty support."
            : state.invite
              ? "Register each unit by " +
                new Date(state.delivered + week).toUTCString() +
                "."
              : !state.delivered
                ? "Registration opens at delivery."
                : state.units.some((u) => u.record)
                  ? "Your registered parts are listed below. Open a claim if a part fails."
                  : "The seven-day registration window has closed."}{" "}
          Coverage varies by part.
        </p>
        {preview && (
          <aside className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
            <strong>Local preview · uploads and submission disabled</strong>
            <p className="mt-1">Update .env.local, then restart npm run dev.</p>
            <ul className="mt-2 list-disc pl-5">
              {warrantySetupIssues().map(issue => <li key={issue}>{issue}</li>)}
            </ul>
          </aside>
        )}
        {state.units.map(({ item, unit, record: r }) => (
          <section
            key={item.id + "-" + unit}
            className="mt-6 overflow-hidden rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-7"
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              {item.sku} · Unit {unit} of {item.quantity}
            </p>
            <h2 className="mt-1 text-xl font-bold">{item.product_name}</h2>
            {r && <WarrantySummary record={r} />}
            {!r && (enabled() || preview) && state.open && (
              <WarrantyWindow deadline={state.delivered + week}>
                <details className="mt-4" open={state.units.length === 1}>
                  <summary className="cursor-pointer font-bold text-brand">
                    Register warranty
                  </summary>
                  <fieldset className="min-w-0" disabled={preview}>
                    <WarrantyForm order={id} item={item.id} unit={unit} />
                  </fieldset>
                </details>
              </WarrantyWindow>
            )}
            {r?.status === "registered" &&
              state.eligible &&
              enabled() &&
              (claim === r.id &&
              typeof ticket === "string" &&
              validTicket(ticket, user, r.id) ? (
                <WarrantyForm
                  order={id}
                  item={item.id}
                  unit={unit}
                  baseline={r.baseline_km}
                  deliveryDate={deliveryDay(state.delivered)}
                  ticket={ticket}
                />
              ) : (
                <div className="mt-5">
                  {claim === r.id && (
                    <p className="mb-2 text-sm text-brand">
                      This claim link has expired. Open a fresh one below.
                    </p>
                  )}
                  <Link
                    prefetch={false}
                    className="inline-block rounded-full bg-ink px-5 py-3 text-sm font-bold text-white"
                    href={
                      path +
                      "?claim=" +
                      r.id +
                      "&ticket=" +
                      claimTicket(user, r.id)
                    }
                  >
                    Start a warranty claim
                  </Link>
                  <p className="mt-2 text-xs text-zinc-500">
                    Claim links last seven days. Return to your order for a
                    fresh one.
                  </p>
                </div>
              ))}
          </section>
        ))}
        <p className="mt-6 text-sm">
          Need help or unable to submit evidence? Call{" "}
          <a className="underline" href="tel:+16044450147">
            604-445-0147
          </a>{" "}
          with order {state.number}.
        </p>
      </div>
    </main>
  );
}
