import { data, Form } from "react-router";
import { parseInteger } from "~/lib/admin";
import { getSettings, setSetting } from "~/lib/config.server";
import { isValidEik } from "~/lib/guestDetails";
import type { Route } from "./+types/settings";

export async function loader() {
  return { settings: await getSettings() };
}

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const days = parseInteger(form.get("free_cancellation_days"), 0, 365);
  const email = String(form.get("owner_email") ?? "").trim();

  if (days === null) return data({ ok: false, error: "Дните трябва да са число между 0 и 365." }, { status: 400 });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return data({ ok: false, error: "Невалиден имейл адрес." }, { status: 400 });
  }
  const company = (name: string, max = 300) => String(form.get(name) ?? "").trim().replace(/\s+/g, " ").slice(0, max);
  const eik = company("company_eik", 13).replace(/\s/g, "");
  if (eik && !isValidEik(eik)) return data({ ok: false, error: "Невалиден ЕИК / БУЛСТАТ." }, { status: 400 });
  const vatRate = parseInteger(form.get("vat_rate"), 0, 30);
  if (vatRate === null) return data({ ok: false, error: "ДДС ставката трябва да е между 0 и 30 %." }, { status: 400 });
  const firstNumber = parseInteger(form.get("invoice_first_number"), 1, 9_999_999_999);
  if (firstNumber === null) return data({ ok: false, error: "Началният номер на фактура трябва да е цяло число." }, { status: 400 });

  await setSetting("free_cancellation_days", String(days));
  await setSetting("owner_email", email);
  await setSetting("company_name", company("company_name"));
  await setSetting("company_eik", eik);
  await setSetting("company_vat", company("company_vat", 15).replace(/\s/g, "").toUpperCase());
  await setSetting("company_address", company("company_address"));
  await setSetting("company_manager", company("company_manager", 120));
  await setSetting("vat_rate", String(vatRate));
  await setSetting("invoice_first_number", String(firstNumber));
  return { ok: true, error: null };
}

export default function AdminSettings({ loaderData, actionData }: Route.ComponentProps) {
  const { settings } = loaderData;
  return (
    <Form method="post" className="card mx-auto max-w-xl space-y-4">
      <h1 className="text-xl font-bold">Настройки</h1>
      {actionData?.ok && <p className="alert-ok">Настройките са запазени.</p>}
      {actionData?.error && <p className="alert-error">{actionData.error}</p>}

      <div>
        <label className="label" htmlFor="owner_email">Имейл за известия</label>
        <input className="input" type="email" id="owner_email" name="owner_email" defaultValue={settings.owner_email} />
        <p className="mt-1 text-xs text-stone-500">
          Тук пристигат известията за нови резервации, откази и двойни резервации между платформите.
        </p>
      </div>

      <div>
        <label className="label" htmlFor="free_cancellation_days">Безплатен отказ до (дни преди настаняване)</label>
        <input className="input max-w-32" type="number" min={0} max={365} id="free_cancellation_days" name="free_cancellation_days" defaultValue={settings.free_cancellation_days} required />
        <p className="mt-1 text-xs text-stone-500">
          До толкова дни преди настаняване гостът получава цялата сума обратно. След това отказът е без възстановяване.
        </p>
      </div>

      <fieldset className="space-y-3 border-t border-stone-200 pt-4">
        <legend className="font-bold">Фирма (за фактурите)</legend>
        <div>
          <label className="label" htmlFor="company_name">Име на фирмата</label>
          <input className="input" id="company_name" name="company_name" defaultValue={settings.company_name} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="company_eik">ЕИК / БУЛСТАТ</label>
            <input className="input" id="company_eik" name="company_eik" inputMode="numeric" defaultValue={settings.company_eik} />
          </div>
          <div>
            <label className="label" htmlFor="company_vat">ДДС № (ако сте регистрирани)</label>
            <input className="input" id="company_vat" name="company_vat" defaultValue={settings.company_vat} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="company_address">Адрес на регистрация</label>
          <input className="input" id="company_address" name="company_address" defaultValue={settings.company_address} />
        </div>
        <div>
          <label className="label" htmlFor="company_manager">МОЛ</label>
          <input className="input" id="company_manager" name="company_manager" defaultValue={settings.company_manager} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="vat_rate">ДДС ставка (%)</label>
            <input className="input" type="number" min={0} max={30} id="vat_rate" name="vat_rate" defaultValue={settings.vat_rate} required />
            <p className="mt-1 text-xs text-stone-500">0, ако фирмата не е регистрирана по ДДС. Цените на сайта се смятат с включено ДДС.</p>
          </div>
          <div>
            <label className="label" htmlFor="invoice_first_number">Първи номер на фактура</label>
            <input className="input" type="number" min={1} id="invoice_first_number" name="invoice_first_number" defaultValue={settings.invoice_first_number} required />
            <p className="mt-1 text-xs text-stone-500">Ако вече издавате фактури, сложете следващия свободен номер.</p>
          </div>
        </div>
      </fieldset>

      <button className="btn" type="submit">Запази</button>
    </Form>
  );
}
