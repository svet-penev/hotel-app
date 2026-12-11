import { data, Form } from "react-router";
import { parseInteger } from "~/lib/admin";
import { getSettings, setSetting } from "~/lib/config.server";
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
  await setSetting("free_cancellation_days", String(days));
  await setSetting("owner_email", email);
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

      <button className="btn" type="submit">Запази</button>
    </Form>
  );
}
