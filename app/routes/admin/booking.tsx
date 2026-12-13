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
import { countryOptions, parseGuestDetails } from "~/lib/guestDetails";
import { getDetails, getInvoice, issueInvoice, saveDetails, type IssueError } from "~/lib/guestRecords.server";
import { getSettings } from "~/lib/config.server";
import { today } from "~/lib/dates";
import { formatDate, formatMoney, translator } from "~/lib/i18n";
import type { Quote } from "~/lib/pricing";
import type { Route } from "./+types/booking";

export async function loader({ params }: Route.LoaderArgs) {
  const booking = await getBooking(params.id);
  if (!booking) throw data("Резервацията не е намерена", { status: 404 });

  const [apartments, terms, details, invoice, settings] = await Promise.all([
    listApartments("bg", { includeInactive: true }),
    getCancellationTerms(booking),
    getDetails(booking.id),
    getInvoice(booking.id),
    getSettings(),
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
    details: details ?? null,
    invoiceNumber: invoice?.number ?? null,
    companyReady: Boolean(settings.company_name && settings.company_eik && settings.company_address),
    today: today(),
  };
}

const ISSUE_ERRORS: Record<IssueError, string> = {
  no_company: "Попълнете данните на фирмата си в Настройки, преди да издавате фактури.",
  no_details: "Първо попълнете данните на госта.",
  not_paid: "Фактура се издава само за платена резервация.",
  already_issued: "За тази резервация вече има фактура.",
};

export async function action({ request, params }: Route.ActionArgs) {
  const booking = await getBooking(params.id);
  if (!booking) throw data("Not found", { status: 404 });
  const form = await request.formData();
  const intent = form.get("intent");

  if (intent === "details") {
    const parsed = parseGuestDetails((name) => String(form.get(name) ?? ""), today());
    if (!parsed.ok) {
      return data({ error: translator("bg")(`error.${parsed.error}`), message: null }, { status: 400 });
    }
    await saveDetails(booking.id, parsed.details, String(form.get("ownerNotes") ?? "").trim().slice(0, 2000));
    return { error: null, message: "Данните на госта са запазени." };
  }

  if (intent === "invoice") {
    const apartments = await listApartments("bg", { includeInactive: true });
    const name = apartments.find((a) => a.id === booking.apartmentId)?.name ?? "";
    const result = await issueInvoice(booking, name);
    return result.ok
      ? { error: null, message: `Издадена е фактура № ${result.number}.` }
      : data({ error: ISSUE_ERRORS[result.error], message: null }, { status: 400 });
  }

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
  const { booking, breakdown, apartment, policyRefundCents, guestLink, details, invoiceNumber, companyReady } = loaderData;
  const paid =
    (booking.status === "confirmed" || booking.status === "cancelled") &&
    Boolean(booking.stripePaymentIntentId) &&
    booking.totalCents > booking.refundedCents;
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

      <GuestDetailsCard details={details} today={loaderData.today} />

      <section className="card space-y-3 text-sm">
        <h2 className="font-bold">Фактура</h2>
        {invoiceNumber ? (
          <p>
            Издадена е фактура <span className="font-mono">№ {invoiceNumber}</span>.{" "}
            <Link className="underline" to={`/admin/bookings/${booking.id}/invoice`} target="_blank">Отвори и принтирай</Link>
          </p>
        ) : (
          <>
            <p className="text-stone-600">
              {details?.invoiceWanted
                ? `Гостът иска фактура на фирма „${details.invoiceCompany}“ (ЕИК ${details.invoiceEik}).`
                : "Гостът не е поискал фактура на фирма; ще бъде издадена на негово име."}
            </p>
            {!companyReady && (
              <p className="alert-error">
                Попълнете данните на фирмата си в <Link className="underline" to="/admin/settings">Настройки</Link>.
              </p>
            )}
            <Form method="post">
              <input type="hidden" name="intent" value="invoice" />
              <button className="btn" type="submit" disabled={!paid || !details || !companyReady}>Издай фактура</button>
            </Form>
            {!paid && <p className="text-xs text-stone-500">Фактура се издава след плащане.</p>}
          </>
        )}
      </section>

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

const BG_COUNTRIES = countryOptions("bg-BG");

/** The guest register details, editable, plus private notes for the owner. */
function GuestDetailsCard({ details, today }: { details: import("~/lib/guestRecords.server").StoredDetails | null; today: string }) {
  const d = details;
  const input = (name: string, label: string, value: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input className="input" id={name} name={name} defaultValue={value} {...props} />
    </div>
  );
  return (
    <Form method="post" className="card space-y-4 text-sm">
      <input type="hidden" name="intent" value="details" />
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-bold">Данни на госта</h2>
        {!d && <span className="text-xs text-stone-500">Няма попълнени данни (стара или ръчна резервация).</span>}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {input("firstName", "Име", d?.firstName ?? "", { required: true })}
        {input("middleName", "Презиме", d?.middleName ?? "")}
        {input("lastName", "Фамилия", d?.lastName ?? "", { required: true })}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {input("birthDate", "Дата на раждане", d?.birthDate ?? "", { type: "date", max: today, required: true })}
        <div>
          <label className="label" htmlFor="nationality">Гражданство</label>
          <select className="input" id="nationality" name="nationality" defaultValue={d?.nationality ?? "BG"} required>
            {BG_COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
        </div>
        {input("egn", "ЕГН (за български граждани)", d?.egn ?? "", { inputMode: "numeric", maxLength: 10 })}
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
        {input("idNumber", "Лична карта / паспорт №", d?.idNumber ?? "", { required: true })}
        {input("address", "Постоянен адрес", d?.address ?? "", { required: true })}
      </div>
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        {input("arrivalTime", "Час на пристигане", d?.arrivalTime ?? "", { type: "time" })}
        <div>
          <label className="label" htmlFor="guestNotes">Бележки от госта</label>
          <textarea className="input min-h-16" id="guestNotes" name="guestNotes" defaultValue={d?.guestNotes ?? ""} />
        </div>
      </div>

      <fieldset className="space-y-3 rounded-lg border border-stone-200 p-3">
        <legend className="px-1 font-semibold">Фактура на фирма</legend>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="invoiceWanted" defaultChecked={d?.invoiceWanted ?? false} className="h-4 w-4 accent-brand-600" />
          Гостът иска фактура на фирма
        </label>
        <div className="grid gap-3 sm:grid-cols-3">
          {input("invoiceCompany", "Фирма", d?.invoiceCompany ?? "")}
          {input("invoiceEik", "ЕИК / БУЛСТАТ", d?.invoiceEik ?? "", { inputMode: "numeric" })}
          {input("invoiceVat", "ДДС №", d?.invoiceVat ?? "")}
        </div>
        <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
          {input("invoiceAddress", "Адрес на регистрация", d?.invoiceAddress ?? "")}
          {input("invoiceManager", "МОЛ", d?.invoiceManager ?? "")}
        </div>
      </fieldset>

      <div>
        <label className="label" htmlFor="ownerNotes">Мои бележки (гостът не ги вижда)</label>
        <textarea className="input min-h-20" id="ownerNotes" name="ownerNotes" defaultValue={d?.ownerNotes ?? ""} />
      </div>

      <button className="btn" type="submit">Запази данните</button>
    </Form>
  );
}
