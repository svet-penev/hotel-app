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
    <article className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">{t("terms.title")}</h1>
      <p>{t("terms.payment")}</p>
      <p>{t("terms.cancellation", { days: loaderData.days })}</p>
      <p>{t("terms.howToCancel")}</p>
      <p>{t("terms.checkin")}</p>
    </article>
  );
}
