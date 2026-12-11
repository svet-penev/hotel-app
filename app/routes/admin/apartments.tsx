import { eq } from "drizzle-orm";
import { data, Form, Link, redirect } from "react-router";
import { apartments, apartmentTranslations, CHANNELS, icalFeeds } from "~/db/schema";
import { parseEuros, parseInteger } from "~/lib/admin";
import { listApartments } from "~/lib/apartments.server";
import { db } from "~/lib/config.server";
import { formatMoney } from "~/lib/i18n";
import type { Route } from "./+types/apartments";

export async function loader() {
  return { apartments: await listApartments("bg", { includeInactive: true }) };
}

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const name = String(form.get("name") ?? "").trim();
  const slug = String(form.get("slug") ?? "").trim().toLowerCase();
  const maxGuests = parseInteger(form.get("maxGuests"), 1, 50);
  const basePriceCents = parseEuros(form.get("basePrice"));
  const fail = (error: string) => data({ error }, { status: 400 });

  if (!name) return fail("Въведете име.");
  if (!SLUG_RE.test(slug)) return fail("Адресът може да съдържа само малки латински букви, цифри и тирета.");
  if (maxGuests === null) return fail("Невалиден брой гости.");
  if (basePriceCents === null || basePriceCents === 0) return fail("Невалидна цена.");

  const [existing] = await db().select().from(apartments).where(eq(apartments.slug, slug));
  if (existing) return fail("Вече има апартамент с този адрес.");

  const [created] = await db()
    .insert(apartments)
    .values({ slug, maxGuests, basePriceCents, active: false })
    .returning({ id: apartments.id });

  await db().batch([
    db().insert(apartmentTranslations).values({ apartmentId: created.id, locale: "bg", name }),
    // One calendar link per channel, each with its own secret export address
    db()
      .insert(icalFeeds)
      .values(
        CHANNELS.map((channel) => ({
          apartmentId: created.id,
          channel,
          exportToken: crypto.randomUUID().replaceAll("-", ""),
        })),
      ),
  ]);
  return redirect(`/admin/apartments/${created.id}`);
}

export default function AdminApartments({ loaderData, actionData }: Route.ComponentProps) {
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <section className="card">
        <h1 className="mb-4 text-xl font-bold">Апартаменти</h1>
        {loaderData.apartments.length === 0 ? (
          <p className="text-sm text-stone-500">Още няма апартаменти. Добавете първия от формата.</p>
        ) : (
          <table className="table">
            <thead>
              <tr><th>Име</th><th>Гости</th><th>Базова цена</th><th>Статус</th></tr>
            </thead>
            <tbody>
              {loaderData.apartments.map((a) => (
                <tr key={a.id}>
                  <td><Link className="font-medium underline" to={`/admin/apartments/${a.id}`}>{a.name}</Link></td>
                  <td>{a.maxGuests}</td>
                  <td>{formatMoney(a.basePriceCents, "bg")}</td>
                  <td>{a.active ? "Публикуван" : "Скрит"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <Form method="post" className="card space-y-3 self-start">
        <h2 className="font-bold">Нов апартамент</h2>
        {actionData?.error && <p className="alert-error">{actionData.error}</p>}
        <div>
          <label className="label" htmlFor="name">Име (на български)</label>
          <input className="input" id="name" name="name" required />
        </div>
        <div>
          <label className="label" htmlFor="slug">Адрес в сайта</label>
          <input className="input" id="slug" name="slug" placeholder="sea-view-studio" pattern="[a-z0-9]+(-[a-z0-9]+)*" required />
          <p className="mt-1 text-xs text-stone-500">Латиница, напр. /apartments/sea-view-studio</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="maxGuests">Макс. гости</label>
            <input className="input" type="number" id="maxGuests" name="maxGuests" min={1} max={50} defaultValue={2} required />
          </div>
          <div>
            <label className="label" htmlFor="basePrice">Цена/нощ (€)</label>
            <input className="input" id="basePrice" name="basePrice" inputMode="decimal" required />
          </div>
        </div>
        <button className="btn w-full" type="submit">Създай</button>
        <p className="text-xs text-stone-500">Апартаментът се създава скрит. Публикувайте го, след като добавите снимки и текстове.</p>
      </Form>
    </div>
  );
}
