import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLocation,
} from "react-router";

import type { Route } from "./+types/root";
import "./app.css";
import { localeFromPath, localePath, translator } from "./lib/i18n";

export const links: Route.LinksFunction = () => [
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,400..600;1,400..500&family=Marck+Script&family=Old+Standard+TT:ital,wght@0,400;0,700;1,400&family=Playfair+Display:ital,wght@0,400..800;1,400..700&family=Inter:opsz,wght@14..32,400..700&display=swap",
  },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const lang = pathname.startsWith("/admin") ? "bg" : localeFromPath(pathname);
  return (
    <html lang={lang}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const { pathname } = useLocation();
  const admin = pathname.startsWith("/admin");
  const locale = admin ? "bg" : localeFromPath(pathname);
  const t = translator(locale);

  let message = t("errorPage.title");
  let details = t("errorPage.text");
  let stack: string | undefined;

  if (isRouteErrorResponse(error)) {
    if (error.status === 404) {
      message = t("notFound.title");
      // Some pages send a translated reason; the bare "Not found" is not one
      details =
        typeof error.data === "string" && error.data && error.data !== "Not found"
          ? error.data
          : t("notFound.text");
    }
  } else if (import.meta.env.DEV && error && error instanceof Error) {
    details = error.message;
    stack = error.stack;
  }

  return (
    <main className="mx-auto max-w-2xl px-5 pb-16 pt-24 text-center">
      <p className="eyebrow">{isRouteErrorResponse(error) ? error.status : t("site.name")}</p>
      <h1 className="heading mt-3 text-4xl">{message}</h1>
      <p className="mt-4 text-lg text-stone-600">{details}</p>
      <p className="mt-8">
        <a className="btn" href={admin ? "/admin" : localePath(locale, "/")}>
          {t("nav.home")}
        </a>
      </p>
      {stack && (
        <pre className="mt-6 w-full overflow-x-auto rounded-lg bg-stone-100 p-4 text-left text-xs">
          <code>{stack}</code>
        </pre>
      )}
    </main>
  );
}
