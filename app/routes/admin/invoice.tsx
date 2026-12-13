import { data, Link } from "react-router";
import { getInvoice } from "~/lib/guestRecords.server";
import type { InvoiceParty } from "~/lib/invoice";
import { formatMoney } from "~/lib/i18n";
import type { Route } from "./+types/invoice";

export async function loader({ params }: Route.LoaderArgs) {
  const invoice = await getInvoice(params.id);
  if (!invoice) throw data("Няма издадена фактура", { status: 404 });
  return { invoice: invoice.data, bookingId: params.id };
}

export function meta({ loaderData }: Route.MetaArgs) {
  return [{ title: loaderData ? `Фактура ${loaderData.invoice.number}` : "Фактура" }, { name: "robots", content: "noindex" }];
}

const money = (cents: number) => formatMoney(cents, "bg");
const bgDate = (date: string) => date.split("-").reverse().join(".");

/** A printable invoice (Ctrl+P, or "Save as PDF" in the print dialog). */
export default function AdminInvoice({ loaderData }: Route.ComponentProps) {
  const { invoice: inv, bookingId } = loaderData;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between print:hidden">
        <Link to={`/admin/bookings/${bookingId}`} className="text-sm underline">← Към резервацията</Link>
        <button type="button" className="btn" onClick={() => window.print()}>Принтирай / PDF</button>
      </div>

      <article className="bg-white p-8 font-sans text-[13px] leading-relaxed text-stone-900 shadow-soft print:p-0 print:shadow-none">
        <header className="flex items-start justify-between gap-6 border-b-2 border-stone-800 pb-4">
          <div>
            <h1 className="text-2xl font-bold tracking-wide">ФАКТУРА</h1>
            <p className="text-sm font-semibold">ОРИГИНАЛ</p>
          </div>
          <dl className="grid grid-cols-[auto_auto] gap-x-3 text-right">
            <dt className="text-stone-500">Номер:</dt>
            <dd className="font-mono font-semibold">{inv.number}</dd>
            <dt className="text-stone-500">Дата на издаване:</dt>
            <dd>{bgDate(inv.date)}</dd>
            <dt className="text-stone-500">Дата на данъчното събитие:</dt>
            <dd>{bgDate(inv.date)}</dd>
          </dl>
        </header>

        <div className="grid gap-6 py-5 sm:grid-cols-2 print:grid-cols-2">
          <Party title="Получател" party={inv.buyer} />
          <Party title="Доставчик" party={inv.seller} />
        </div>

        <table className="w-full border-collapse">
          <thead>
            <tr className="border-y border-stone-800 text-left">
              <th className="py-2 pr-2">№</th>
              <th className="py-2 pr-2">Наименование</th>
              <th className="py-2 pr-2 text-right">Кол.</th>
              <th className="py-2 pr-2 text-right">Ед. цена</th>
              <th className="py-2 text-right">Стойност</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-stone-300 align-top">
              <td className="py-2 pr-2">1</td>
              <td className="py-2 pr-2">{inv.line.description}</td>
              <td className="py-2 pr-2 text-right">{inv.line.quantity}</td>
              <td className="py-2 pr-2 text-right">{money(inv.baseCents)}</td>
              <td className="py-2 text-right">{money(inv.baseCents)}</td>
            </tr>
          </tbody>
        </table>

        <dl className="ml-auto mt-4 grid max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-1">
          <dt>Данъчна основа:</dt>
          <dd className="text-right">{money(inv.baseCents)}</dd>
          <dt>ДДС {inv.vatRate} %:</dt>
          <dd className="text-right">{money(inv.vatCents)}</dd>
          <dt className="border-t border-stone-800 pt-1 font-bold">Сума за плащане:</dt>
          <dd className="border-t border-stone-800 pt-1 text-right font-bold">{money(inv.totalCents)}</dd>
        </dl>

        <div className="mt-6 space-y-1 text-[12px]">
          {inv.vatNote && <p>{inv.vatNote}</p>}
          <p>Начин на плащане: {inv.payment} (платено)</p>
          <p>Резервация: {inv.bookingRef}</p>
        </div>

        <footer className="mt-12 grid grid-cols-2 gap-10 text-[12px]">
          <p className="border-t border-stone-400 pt-1">Получил: ................................</p>
          <p className="border-t border-stone-400 pt-1">Съставил: {inv.seller.manager || "................................"}</p>
        </footer>
      </article>
    </div>
  );
}

function Party({ title, party }: { title: string; party: InvoiceParty }) {
  return (
    <section>
      <h2 className="mb-1 text-xs font-bold uppercase tracking-wider text-stone-500">{title}</h2>
      <p className="font-semibold">{party.name}</p>
      <p>{party.address}</p>
      {party.id && <p>{party.idLabel}: {party.id}</p>}
      {party.vat && <p>ДДС №: {party.vat}</p>}
      {party.manager && <p>МОЛ: {party.manager}</p>}
    </section>
  );
}
