import { env } from "cloudflare:workers";
import { and, asc, eq, gte, min } from "drizzle-orm";
import { data, Form, Link } from "react-router";
import {
  apartments,
  apartmentTranslations,
  icalFeeds,
  LOCALES,
  longStayDiscounts,
  manualBlocks,
  photos,
  seasons,
} from "~/db/schema";
import { eurosInput, formatTimestamp, parseEuros, parseInteger, SOURCE_LABELS } from "~/lib/admin";
import { photoUrl } from "~/lib/apartments.server";
import { createManualBlock, deleteManualBlock } from "~/lib/availability";
import { config, db } from "~/lib/config.server";
import { isValidDate, today } from "~/lib/dates";
import { syncFeed } from "~/lib/ical/sync.server";
import { formatDate, formatMoney, LOCALE_NAMES } from "~/lib/i18n";
import type { Route } from "./+types/apartment";

const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

async function loadApartment(idParam: string) {
  const id = Number(idParam);
  const [apartment] = Number.isInteger(id)
    ? await db().select().from(apartments).where(eq(apartments.id, id))
    : [];
  if (!apartment) throw data("Апартаментът не е намерен", { status: 404 });
  return apartment;
}

export async function loader({ params }: Route.LoaderArgs) {
  const apartment = await loadApartment(params.id);
  const id = apartment.id;
  const [translations, photoRows, seasonRows, discountRows, blockRows, feedRows] = await Promise.all([
    db().select().from(apartmentTranslations).where(eq(apartmentTranslations.apartmentId, id)),
    db().select().from(photos).where(eq(photos.apartmentId, id)).orderBy(asc(photos.sortOrder), asc(photos.id)),
    db().select().from(seasons).where(eq(seasons.apartmentId, id)).orderBy(asc(seasons.startDate)),
    db().select().from(longStayDiscounts).where(eq(longStayDiscounts.apartmentId, id)).orderBy(asc(longStayDiscounts.minNights)),
    db()
      .select()
      .from(manualBlocks)
      .where(and(eq(manualBlocks.apartmentId, id), gte(manualBlocks.endDate, today())))
      .orderBy(asc(manualBlocks.startDate)),
    db().select().from(icalFeeds).where(eq(icalFeeds.apartmentId, id)).orderBy(asc(icalFeeds.channel)),
  ]);

  return {
    apartment,
    translations: LOCALES.map((locale) => ({
      locale,
      name: "",
      description: "",
      amenities: "",
      ...translations.find((t) => t.locale === locale),
    })),
    photos: photoRows.map((p) => ({ id: p.id, url: photoUrl(p.r2Key) })),
    seasons: seasonRows,
    discounts: discountRows,
    blocks: blockRows,
    feeds: feedRows.map((feed) => ({
      ...feed,
      exportUrl: `${config.siteUrl}/ical/${feed.exportToken}.ics`,
    })),
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  const apartment = await loadApartment(params.id);
  const id = apartment.id;
  const form = await request.formData();
  const intent = String(form.get("intent"));
  const text = (name: string) => String(form.get(name) ?? "").trim();
  const ok = (message: string) => ({ section: intent, message, error: null });
  const fail = (error: string) => data({ section: intent, message: null, error }, { status: 400 });

  switch (intent) {
    case "basics": {
      const maxGuests = parseInteger(form.get("maxGuests"), 1, 50);
      const minNights = parseInteger(form.get("minNights"), 1, 90);
      const basePriceCents = parseEuros(form.get("basePrice"));
      const cleaningFeeCents = parseEuros(form.get("cleaningFee"));
      if (maxGuests === null || minNights === null) return fail("Невалиден брой гости или нощувки.");
      if (!basePriceCents || cleaningFeeCents === null) return fail("Невалидна цена.");
      await db()
        .update(apartments)
        .set({ maxGuests, minNights, basePriceCents, cleaningFeeCents, active: form.get("active") === "on" })
        .where(eq(apartments.id, id));
      return ok("Запазено.");
    }

    case "texts": {
      const rows = LOCALES.map((locale) => ({
        apartmentId: id,
        locale,
        name: text(`name-${locale}`),
        description: text(`description-${locale}`),
        amenities: text(`amenities-${locale}`),
      }));
      if (!rows.some((row) => row.name)) return fail("Въведете име поне на един език.");
      await db().batch([
        db().delete(apartmentTranslations).where(eq(apartmentTranslations.apartmentId, id)),
        db().insert(apartmentTranslations).values(rows),
      ]);
      return ok("Текстовете са запазени.");
    }

    case "photo-upload": {
      const files = form.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
      if (files.length === 0) return fail("Изберете поне една снимка.");
      for (const file of files) {
        if (!IMAGE_TYPES[file.type]) return fail("Разрешени са само JPG, PNG, WebP и AVIF снимки.");
        if (file.size > MAX_PHOTO_BYTES) return fail("Снимката е по-голяма от 10 MB.");
      }
      for (const file of files) {
        const key = `apartments/${id}/${crypto.randomUUID()}.${IMAGE_TYPES[file.type]}`;
        await env.PHOTOS.put(key, file.stream(), { httpMetadata: { contentType: file.type } });
        await db().insert(photos).values({ apartmentId: id, r2Key: key, sortOrder: Math.floor(Date.now() / 1000) });
      }
      return ok("Снимките са качени.");
    }

    case "photo-delete":
    case "photo-cover": {
      const [photo] = await db()
        .select()
        .from(photos)
        .where(and(eq(photos.id, Number(form.get("photoId"))), eq(photos.apartmentId, id)));
      if (!photo) return fail("Снимката не е намерена.");
      if (intent === "photo-delete") {
        await db().delete(photos).where(eq(photos.id, photo.id));
        await env.PHOTOS.delete(photo.r2Key);
        return ok("Снимката е изтрита.");
      }
      const [first] = await db().select({ value: min(photos.sortOrder) }).from(photos).where(eq(photos.apartmentId, id));
      await db().update(photos).set({ sortOrder: (first?.value ?? 0) - 1 }).where(eq(photos.id, photo.id));
      return ok("Основната снимка е сменена.");
    }

    case "season-add": {
      const startDate = text("startDate");
      const endDate = text("endDate");
      const weekdayPriceCents = parseEuros(form.get("weekdayPrice"));
      const weekendPriceCents = parseEuros(form.get("weekendPrice"));
      const minNightsText = text("seasonMinNights");
      const minNights = minNightsText ? parseInteger(minNightsText, 1, 90) : null;
      if (!isValidDate(startDate) || !isValidDate(endDate) || endDate < startDate) {
        return fail("Невалиден период.");
      }
      if (!weekdayPriceCents || !weekendPriceCents) return fail("Въведете цени за делник и уикенд.");
      if (minNightsText && minNights === null) return fail("Невалиден минимален престой.");
      await db().insert(seasons).values({
        apartmentId: id, name: text("seasonName"), startDate, endDate, weekdayPriceCents, weekendPriceCents, minNights,
      });
      return ok("Сезонът е добавен.");
    }
    case "season-delete":
      await db().delete(seasons).where(and(eq(seasons.id, Number(form.get("seasonId"))), eq(seasons.apartmentId, id)));
      return ok("Сезонът е изтрит.");

    case "discount-add": {
      const minNights = parseInteger(form.get("discountNights"), 2, 90);
      const percent = parseInteger(form.get("percent"), 1, 90);
      if (minNights === null || percent === null) return fail("Невалидна отстъпка.");
      await db()
        .insert(longStayDiscounts)
        .values({ apartmentId: id, minNights, percent })
        .onConflictDoUpdate({
          target: [longStayDiscounts.apartmentId, longStayDiscounts.minNights],
          set: { percent },
        });
      return ok("Отстъпката е запазена.");
    }
    case "discount-delete":
      await db()
        .delete(longStayDiscounts)
        .where(and(eq(longStayDiscounts.id, Number(form.get("discountId"))), eq(longStayDiscounts.apartmentId, id)));
      return ok("Отстъпката е изтрита.");

    case "block-add": {
      const startDate = text("blockStart");
      const endDate = text("blockEnd");
      if (!isValidDate(startDate) || !isValidDate(endDate) || endDate <= startDate) {
        return fail("Невалиден период. Крайната дата е денят на освобождаване.");
      }
      const result = await createManualBlock(env.DB, {
        id: crypto.randomUUID(), apartmentId: id, startDate, endDate, note: text("note").slice(0, 200),
      });
      return result.ok ? ok("Датите са блокирани.") : fail("Част от тези дати вече са заети.");
    }
    case "block-delete": {
      const [block] = await db()
        .select()
        .from(manualBlocks)
        .where(and(eq(manualBlocks.id, text("blockId")), eq(manualBlocks.apartmentId, id)));
      if (block) await deleteManualBlock(env.DB, block.id);
      return ok("Блокировката е премахната.");
    }

    case "feeds": {
      const feeds = await db().select().from(icalFeeds).where(eq(icalFeeds.apartmentId, id));
      for (const feed of feeds) {
        const importUrl = text(`importUrl-${feed.id}`);
        if (importUrl && !/^https:\/\/\S+$/.test(importUrl)) {
          return fail("Адресът на календара трябва да започва с https://");
        }
        await db().update(icalFeeds).set({ importUrl }).where(eq(icalFeeds.id, feed.id));
        // No calendar to read any more: drop the nights it was blocking.
        if (!importUrl) {
          await env.DB.prepare(`DELETE FROM occupied_nights WHERE feed_id = ?`).bind(feed.id).run();
        }
      }
      return ok("Връзките са запазени. Първата синхронизация става до 5 минути или с бутона „Синхронизирай сега“.");
    }
    case "feed-sync": {
      const [feed] = await db()
        .select()
        .from(icalFeeds)
        .where(and(eq(icalFeeds.id, Number(form.get("feedId"))), eq(icalFeeds.apartmentId, id)));
      if (!feed?.importUrl) return fail("Първо въведете адрес на календара.");
      const result = await syncFeed(feed);
      if (!result.ok) return fail("Синхронизацията не успя. Вижте грешката по-долу.");
      return result.newConflicts.length > 0
        ? fail(`Синхронизирано, но има ${result.newConflicts.length} нощи с двойна резервация. Вижте „Резервации“.`)
        : ok("Синхронизирано.");
    }
  }
  return fail("Непознато действие.");
}

export default function AdminApartment({ loaderData, actionData }: Route.ComponentProps) {
  const { apartment, translations, seasons, discounts, blocks, feeds } = loaderData;
  const title = translations.find((t) => t.name)?.name ?? apartment.slug;

  const Feedback = ({ sections }: { sections: string[] }) =>
    actionData && sections.includes(actionData.section) ? (
      <p className={actionData.error ? "alert-error" : "alert-ok"}>{actionData.error ?? actionData.message}</p>
    ) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/admin/apartments" className="text-sm underline">← Апартаменти</Link>
          <h1 className="text-xl font-bold">{title}</h1>
        </div>
        <a className="btn-secondary" href={`/bg/apartments/${apartment.slug}`} target="_blank" rel="noreferrer">
          Виж в сайта
        </a>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Basics */}
        <Form method="post" className="card space-y-3">
          <h2 className="font-bold">Основни данни</h2>
          <Feedback sections={["basics"]} />
          <input type="hidden" name="intent" value="basics" />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="basePrice">Базова цена/нощ (€)</label>
              <input className="input" id="basePrice" name="basePrice" inputMode="decimal" defaultValue={eurosInput(apartment.basePriceCents)} required />
            </div>
            <div>
              <label className="label" htmlFor="cleaningFee">Такса почистване (€)</label>
              <input className="input" id="cleaningFee" name="cleaningFee" inputMode="decimal" defaultValue={eurosInput(apartment.cleaningFeeCents)} required />
            </div>
            <div>
              <label className="label" htmlFor="maxGuests">Макс. гости</label>
              <input className="input" type="number" id="maxGuests" name="maxGuests" min={1} max={50} defaultValue={apartment.maxGuests} required />
            </div>
            <div>
              <label className="label" htmlFor="minNights">Мин. нощувки</label>
              <input className="input" type="number" id="minNights" name="minNights" min={1} max={90} defaultValue={apartment.minNights} required />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="active" defaultChecked={apartment.active} />
            Публикуван в сайта
          </label>
          <p className="text-xs text-stone-500">Базовата цена важи за всички нощи извън сезоните по-долу.</p>
          <button className="btn" type="submit">Запази</button>
        </Form>

        {/* Photos */}
        <section className="card space-y-3">
          <h2 className="font-bold">Снимки</h2>
          <Feedback sections={["photo-upload", "photo-delete", "photo-cover"]} />
          {loaderData.photos.length > 0 && (
            <ul className="grid grid-cols-3 gap-2">
              {loaderData.photos.map((photo, i) => (
                <li key={photo.id} className="space-y-1">
                  <img src={photo.url} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" />
                  <div className="flex justify-between text-xs">
                    {i === 0 ? (
                      <span className="font-semibold text-brand-700">Основна</span>
                    ) : (
                      <Form method="post">
                        <input type="hidden" name="intent" value="photo-cover" />
                        <input type="hidden" name="photoId" value={photo.id} />
                        <button className="underline" type="submit">Направи основна</button>
                      </Form>
                    )}
                    <Form method="post">
                      <input type="hidden" name="intent" value="photo-delete" />
                      <input type="hidden" name="photoId" value={photo.id} />
                      <button className="text-red-700 underline" type="submit">Изтрий</button>
                    </Form>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <Form method="post" encType="multipart/form-data" className="flex flex-wrap items-center gap-3">
            <input type="hidden" name="intent" value="photo-upload" />
            <input type="file" name="photos" accept="image/jpeg,image/png,image/webp,image/avif" multiple required className="text-sm" />
            <button className="btn-secondary" type="submit">Качи</button>
          </Form>
        </section>
      </div>

      {/* Texts */}
      <Form method="post" className="card space-y-4">
        <h2 className="font-bold">Текстове</h2>
        <Feedback sections={["texts"]} />
        <input type="hidden" name="intent" value="texts" />
        <div className="grid gap-4 lg:grid-cols-3">
          {translations.map((t) => (
            <fieldset key={t.locale} className="space-y-2">
              <legend className="mb-1 text-sm font-semibold">{LOCALE_NAMES[t.locale]}</legend>
              <input className="input" name={`name-${t.locale}`} placeholder="Име" defaultValue={t.name} />
              <textarea className="input" name={`description-${t.locale}`} placeholder="Описание" rows={6} defaultValue={t.description} />
              <textarea className="input" name={`amenities-${t.locale}`} placeholder="Удобства, по едно на ред" rows={5} defaultValue={t.amenities} />
            </fieldset>
          ))}
        </div>
        <p className="text-xs text-stone-500">Ако даден език е празен, гостите виждат английския текст.</p>
        <button className="btn" type="submit">Запази текстовете</button>
      </Form>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Seasons */}
        <section className="card space-y-3">
          <h2 className="font-bold">Сезони и цени</h2>
          <Feedback sections={["season-add", "season-delete"]} />
          {seasons.length > 0 && (
            <table className="table">
              <thead><tr><th>Период</th><th>Делник</th><th>Пет/Съб</th><th>Мин.</th><th /></tr></thead>
              <tbody>
                {seasons.map((s) => (
                  <tr key={s.id}>
                    <td>{s.name && <span className="block font-medium">{s.name}</span>}{formatDate(s.startDate, "bg")} – {formatDate(s.endDate, "bg")}</td>
                    <td>{formatMoney(s.weekdayPriceCents, "bg")}</td>
                    <td>{formatMoney(s.weekendPriceCents, "bg")}</td>
                    <td>{s.minNights ?? "—"}</td>
                    <td>
                      <Form method="post">
                        <input type="hidden" name="intent" value="season-delete" />
                        <input type="hidden" name="seasonId" value={s.id} />
                        <button className="text-red-700 underline" type="submit">Изтрий</button>
                      </Form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <Form method="post" className="grid grid-cols-2 gap-3 border-t border-stone-200 pt-3">
            <input type="hidden" name="intent" value="season-add" />
            <div className="col-span-2">
              <label className="label" htmlFor="seasonName">Име (по желание)</label>
              <input className="input" id="seasonName" name="seasonName" placeholder="Лято" />
            </div>
            <div>
              <label className="label" htmlFor="startDate">От (вкл.)</label>
              <input className="input" type="date" id="startDate" name="startDate" required />
            </div>
            <div>
              <label className="label" htmlFor="endDate">До (вкл.)</label>
              <input className="input" type="date" id="endDate" name="endDate" required />
            </div>
            <div>
              <label className="label" htmlFor="weekdayPrice">Делник (€)</label>
              <input className="input" id="weekdayPrice" name="weekdayPrice" inputMode="decimal" required />
            </div>
            <div>
              <label className="label" htmlFor="weekendPrice">Петък и събота (€)</label>
              <input className="input" id="weekendPrice" name="weekendPrice" inputMode="decimal" required />
            </div>
            <div>
              <label className="label" htmlFor="seasonMinNights">Мин. нощувки</label>
              <input className="input" type="number" id="seasonMinNights" name="seasonMinNights" min={1} max={90} placeholder="като базовите" />
            </div>
            <button className="btn-secondary self-end" type="submit">Добави сезон</button>
          </Form>
        </section>

        <div className="space-y-6">
          {/* Discounts */}
          <section className="card space-y-3">
            <h2 className="font-bold">Отстъпки за дълъг престой</h2>
            <Feedback sections={["discount-add", "discount-delete"]} />
            <ul className="space-y-1 text-sm">
              {discounts.map((d) => (
                <li key={d.id} className="flex items-center justify-between">
                  <span>От {d.minNights} нощувки: −{d.percent}%</span>
                  <Form method="post">
                    <input type="hidden" name="intent" value="discount-delete" />
                    <input type="hidden" name="discountId" value={d.id} />
                    <button className="text-red-700 underline" type="submit">Изтрий</button>
                  </Form>
                </li>
              ))}
            </ul>
            <Form method="post" className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="intent" value="discount-add" />
              <div className="w-28">
                <label className="label" htmlFor="discountNights">От нощувки</label>
                <input className="input" type="number" id="discountNights" name="discountNights" min={2} max={90} placeholder="7" required />
              </div>
              <div className="w-28">
                <label className="label" htmlFor="percent">Отстъпка %</label>
                <input className="input" type="number" id="percent" name="percent" min={1} max={90} placeholder="10" required />
              </div>
              <button className="btn-secondary" type="submit">Добави</button>
            </Form>
          </section>

          {/* Manual blocks */}
          <section className="card space-y-3">
            <h2 className="font-bold">Ръчни блокировки</h2>
            <Feedback sections={["block-add", "block-delete"]} />
            <ul className="space-y-1 text-sm">
              {blocks.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-3">
                  <span>{formatDate(b.startDate, "bg")} – {formatDate(b.endDate, "bg")}{b.note && ` · ${b.note}`}</span>
                  <Form method="post">
                    <input type="hidden" name="intent" value="block-delete" />
                    <input type="hidden" name="blockId" value={b.id} />
                    <button className="text-red-700 underline" type="submit">Премахни</button>
                  </Form>
                </li>
              ))}
            </ul>
            <Form method="post" className="grid grid-cols-2 gap-3">
              <input type="hidden" name="intent" value="block-add" />
              <div>
                <label className="label" htmlFor="blockStart">От</label>
                <input className="input" type="date" id="blockStart" name="blockStart" required />
              </div>
              <div>
                <label className="label" htmlFor="blockEnd">До (ден на освобождаване)</label>
                <input className="input" type="date" id="blockEnd" name="blockEnd" required />
              </div>
              <input className="input" name="note" placeholder="Бележка (ремонт, лично ползване…)" maxLength={200} />
              <button className="btn-secondary" type="submit">Блокирай датите</button>
            </Form>
          </section>
        </div>
      </div>

      {/* iCal */}
      <section className="card space-y-4">
        <h2 className="font-bold">Синхронизация с Airbnb и Booking.com (iCal)</h2>
        <Feedback sections={["feeds", "feed-sync"]} />
        <p className="text-sm text-stone-600">
          За всяка платформа има две стъпки: (1) копирайте „Нашият календар“ и го добавете в
          платформата като импортиран календар; (2) копирайте експортния iCal адрес от платформата
          и го поставете тук.
        </p>
        <Form method="post" className="space-y-4" id="feeds-form">
          <input type="hidden" name="intent" value="feeds" />
          {feeds.map((feed) => (
            <div key={feed.id} className="space-y-2 rounded-xl border border-stone-200 p-4">
              <h3 className="font-semibold">{SOURCE_LABELS[feed.channel]}</h3>
              <div>
                <span className="label">Нашият календар (поставете го в {SOURCE_LABELS[feed.channel]})</span>
                <input className="input font-mono text-xs" readOnly value={feed.exportUrl} onFocus={(e) => e.currentTarget.select()} />
              </div>
              <div>
                <label className="label" htmlFor={`importUrl-${feed.id}`}>Календар на {SOURCE_LABELS[feed.channel]} (iCal адрес)</label>
                <input className="input font-mono text-xs" type="url" id={`importUrl-${feed.id}`} name={`importUrl-${feed.id}`} defaultValue={feed.importUrl} placeholder="https://…" />
              </div>
              <p className="text-xs text-stone-500">
                Последна успешна синхронизация: {formatTimestamp(feed.lastSuccessAt)}
                {feed.lastError && (
                  <span className="mt-1 block text-red-700">
                    Последен опит ({formatTimestamp(feed.lastAttemptAt)}) с грешка: {feed.lastError}. Старите блокировки са запазени.
                  </span>
                )}
              </p>
            </div>
          ))}
          <button className="btn" type="submit">Запази връзките</button>
        </Form>
        <div className="flex flex-wrap gap-3">
          {feeds.filter((feed) => feed.importUrl).map((feed) => (
            <Form method="post" key={feed.id}>
              <input type="hidden" name="intent" value="feed-sync" />
              <input type="hidden" name="feedId" value={feed.id} />
              <button className="btn-secondary" type="submit">Синхронизирай сега: {SOURCE_LABELS[feed.channel]}</button>
            </Form>
          ))}
        </div>
      </section>
    </div>
  );
}
