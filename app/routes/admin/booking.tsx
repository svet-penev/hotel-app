import { data, Form, Link } from "react-router";
import { eurosInput, formatTimestamp, parseEuros, STATUS_LABELS, STATUS_STYLES } from "~/lib/admin";
import { listApartments } from "~/lib/apartments.server";
import {
  cancelBooking,
  getBooking,
  getCancellationTerms,
  manageUrl,
  refund,
} from "~/lib/bookings.server";
import { formatDate, formatMoney } from "~/lib/i18n";
import type { Quote } from "~/lib/pricing";
import type { Route } from "./+types/booking";

export async function loader({ params }: Route.LoaderArgs) {
  const booking = await getBooking(params.id);
  if (!booking) throw data("Резервацията не е намерена", { status: 404 });

  const [apartments, terms] = await Promise.all([
    listApartments("bg", { includeInactive: true }),
    getCancellationTerms(booking),
  ]);
  let breakdown: Quote | null = null;
  try {
    breakdown = JSON.parse(booking.priceBreakdown) as Quote;
  } catch {
    // Older or hand-made rows may have no breakdown
  }

  return {
    booking,
    breakdown: breakdown?.nights ? breakdown : null,
    apartment: apartments.find((a) => a.id === booking.apartmentId)?.name ?? "",
    policyRefundCents: terms.refundCents,
    guestLink: manageUrl(booking),
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  const booking = await getBooking(params.id);
  if (!booking) throw data("Not found", { status: 404 });
  const form = await request.formData();
  const intent = form.get("intent");

  const amount = parseEuros(form.get("amount"));
  const remaining = booking.totalCents - booking.refundedCents;
  if (amount === null || amount > remaining) {
    return data(
      { error: `Сумата трябва да е между 0 и ${eurosInput(remaining)} €.`, message: null },
      { status: 400 },
    );
  }

  if (intent === "cancel") {
    const result = await cancelBooking(booking, amount);
    if (!result.ok) {
      return data({ error: "Резервацията вече не е активна.", message: null }, { status: 400 });
    }
    return result.refundedCents < amount
      ? { error: "Резервацията е отказана, но възстановяването през Stripe не успя. Опитайте отново по-долу.", message: null }
      : { error: null, message: "Резервацията е отказана и датите са освободени." };
  }

  if (intent === "refund") {
    const refunded = await refund(booking, amount);
    return refunded > 0
      ? { error: null, message: `Възстановени са ${formatMoney(refunded, "bg")}.` }
      : { error: "Възстановяването през Stripe не успя.", message: null };
  }
  return null;
}

export default function AdminBooking({ loaderData, actionData }: Route.ComponentProps) {
  const { booking, breakdown, apartment, policyRefundCents, guestLink } = loaderData;
  const remaining = booking.totalCents - booking.refundedCents;
  const active = booking.status === "confirmed" || booking.status === "pending";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link to="/admin" className="text-sm underline">← Всички резервации</Link>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">
          {apartment}: {formatDate(booking.checkIn, "bg")} – {formatDate(booking.checkOut, "bg")}
        </h1>
        <span className={`rounded-full px-3 py-1 text-sm font-semibold ${STATUS_STYLES[booking.status]}`}>
          {STATUS_LABELS[booking.status]}
        </span>
      </div>

      {actionData?.message && <p className="alert-ok">{actionData.message}</p>}
      {actionData?.error && <p className="alert-error">{actionData.error}</p>}

      <dl className="card grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        <dt className="text-stone-500">Номер</dt>
        <dd className="font-mono">{booking.id.slice(0, 8).toUpperCase()}</dd>
        <dt className="text-stone-500">Гост</dt>
        <dd>{booking.guestName} · {booking.guests} гости · език: {booking.locale}</dd>
        <dt className="text-stone-500">Имейл</dt>
        <dd><a className="underline" href={`mailto:${booking.guestEmail}`}>{booking.guestEmail}</a></dd>
        <dt className="text-stone-500">Телефон</dt>
        <dd>{booking.guestPhone || "—"}</dd>
        <dt className="text-stone-500">Създадена</dt>
        <dd>{formatTimestamp(booking.createdAt)}</dd>
        <dt className="text-stone-500">Платена сума</dt>
        <dd className="font-semibold">{formatMoney(booking.totalCents, "bg")}</dd>
        <dt className="text-stone-500">Възстановени</dt>
        <dd>{formatMoney(booking.refundedCents, "bg")}</dd>
        <dt className="text-stone-500">Stripe</dt>
        <dd className="break-all font-mono text-xs">{booking.stripePaymentIntentId ?? "няма плащане"}</dd>
        <dt className="text-stone-500">Линк за госта</dt>
        <dd className="break-all text-xs"><a className="underline" href={guestLink}>{guestLink}</a></dd>
      </dl>

      {breakdown && (
        <details className="card text-sm">
          <summary className="cursor-pointer font-semibold">Ценова разбивка</summary>
          <ul className="mt-3 space-y-1">
            {breakdown.nights.map((n) => (
              <li key={n.date} className="flex justify-between">
                <span>{formatDate(n.date, "bg")}</span><span>{formatMoney(n.priceCents, "bg")}</span>
              </li>
            ))}
            {breakdown.discountCents > 0 && (
              <li className="flex justify-between text-emerald-700">
                <span>Отстъпка {breakdown.discountPercent}%</span><span>−{formatMoney(breakdown.discountCents, "bg")}</span>
              </li>
            )}
            <li className="flex justify-between"><span>Почистване</span><span>{formatMoney(breakdown.cleaningFeeCents, "bg")}</span></li>
          </ul>
        </details>
      )}

      {active && (
        <Form method="post" className="card space-y-3">
          <h2 className="font-bold">Отказ на резервацията</h2>
          <p className="text-sm text-stone-600">
            Датите се освобождават веднага и гостът получава имейл. Според правилата за отказ в
            момента се дължат {formatMoney(policyRefundCents, "bg")}; може да върнете и друга сума.
          </p>
          <input type="hidden" name="intent" value="cancel" />
          <div className="max-w-48">
            <label className="label" htmlFor="amount">Сума за връщане (€)</label>
            <input className="input" id="amount" name="amount" inputMode="decimal" defaultValue={eurosInput(booking.status === "confirmed" ? policyRefundCents : 0)} required />
          </div>
          <button className="btn-danger" type="submit">Откажи резервацията</button>
        </Form>
      )}

      {!active && remaining > 0 && booking.stripePaymentIntentId && (
        <Form method="post" className="card space-y-3">
          <h2 className="font-bold">Възстановяване на сума</h2>
          <p className="text-sm text-stone-600">Остават {formatMoney(remaining, "bg")} невърнати.</p>
          <input type="hidden" name="intent" value="refund" />
          <div className="max-w-48">
            <label className="label" htmlFor="amount">Сума (€)</label>
            <input className="input" id="amount" name="amount" inputMode="decimal" defaultValue={eurosInput(remaining)} required />
          </div>
          <button className="btn" type="submit">Върни сумата</button>
        </Form>
      )}
    </div>
  );
}
