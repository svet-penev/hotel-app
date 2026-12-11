import { freeCancellationDays } from "~/lib/config.server";
import { localeFromPath, translator } from "~/lib/i18n";
import { alternateLinks } from "~/lib/seo";
import type { Route } from "./+types/terms";

export async function loader({ request }: Route.LoaderArgs) {
  return {
    locale: localeFromPath(new URL(request.url).pathname),
    days: await freeCancellationDays(),
  };
}

export function meta({ loaderData, location }: Route.MetaArgs) {
  const t = translator(loaderData?.locale ?? "en");
  return [{ title: `${t("terms.title")} · ${t("site.name")}` }, ...alternateLinks(location.pathname)];
}

export default function Terms({ loaderData }: Route.ComponentProps) {
  const t = translator(loaderData.locale);
  return (
    <article className="mx-auto max-w-2xl">
      <h1 className="heading text-4xl leading-tight">{t("terms.title")}</h1>
      <div className="card mt-8 space-y-4 text-[17px] leading-relaxed text-stone-700">
        <p>{t("terms.payment")}</p>
        <p>{t("terms.cancellation", { days: loaderData.days })}</p>
        <p>{t("terms.howToCancel")}</p>
        <p>{t("terms.checkin")}</p>
      </div>
    </article>
  );
}
