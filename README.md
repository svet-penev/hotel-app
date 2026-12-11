# hotel-app

Сайт за директни резервации на апартаменти: онлайн плащане със Stripe, защита от двойни
резервации и двупосочна iCal синхронизация с Airbnb и Booking.com.

React Router (SSR) върху Cloudflare Workers, база D1, снимки в R2, cron на всеки 5 минути.

## Локална работа

```sh
npm install
cp .dev.vars.example .dev.vars     # попълнете тестовите Stripe ключове
npm run db:migrate                 # създава локалната база
npm run dev                        # http://localhost:5173
```

- Админ панел: <http://localhost:5173/admin> (локално е без вход).
- Stripe webhook локално: `stripe listen --forward-to localhost:5173/webhooks/stripe` и поставете
  изписания `whsec_…` в `.dev.vars`. Тестова карта: `4242 4242 4242 4242`.
- Без `RESEND_API_KEY` имейлите се отпечатват в конзолата.
- Ръчно пускане на cron задачата: `curl http://localhost:5173/cdn-cgi/handler/scheduled`.

```sh
npm test            # тестове (цени, iCal, защита от двойни резервации, отказ)
npm run typecheck
```

## Как работи защитата от двойни резервации

Всяка заета нощ е един ред в `occupied_nights` с първичен ключ (апартамент, нощ). Резервация,
ръчна блокировка и импорт от платформа записват нощите си в една транзакция; ако някоя нощ вече
е заета, нищо не се записва. Логиката е в `app/lib/availability.ts`.

Поток на резервацията: избор на дати → задържане за 40 минути → Stripe Checkout (изтича след 31) →
webhook потвърждава. Неплатените задържания се освобождават от cron задачата. Плащане, пристигнало
след като датите са заети от друг, се връща автоматично.

### Ограничение на iCal

Сайтът чете календарите на Airbnb/Booking на всеки 5 минути, но те четат нашия по свой график
(до няколко часа). В този интервал е възможна двойна резервация между платформите. Сайтът я
засича при следващата синхронизация, показва я в админ панела и праща имейл на собственика.

## Пускане в продукция

1. `npx wrangler login`
2. Създайте ресурсите и приложете миграциите:
   ```sh
   npx wrangler d1 create hotel-app            # добавете database_id в wrangler.jsonc, ако се поиска
   npx wrangler r2 bucket create hotel-app-photos
   npx wrangler d1 migrations apply DB --remote
   ```
3. В `wrangler.jsonc` задайте `SITE_URL` (напр. `https://вашият-домейн.com`) и `EMAIL_FROM`.
4. Тайни:
   ```sh
   npx wrangler secret put STRIPE_SECRET_KEY
   npx wrangler secret put STRIPE_WEBHOOK_SECRET
   npx wrangler secret put RESEND_API_KEY
   ```
5. В Stripe добавете webhook към `https://вашият-домейн.com/webhooks/stripe` със събития
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`.
6. Защитете `/admin` с Cloudflare Access (Zero Trust → Access → Applications → Self-hosted, път
   `/admin`), после попълнете `ACCESS_TEAM_DOMAIN` (напр. `вашият-екип.cloudflareaccess.com`) и
   `ACCESS_AUD` в `wrangler.jsonc`. Без тях админ панелът в продукция отказва достъп.
7. `npm run deploy`
8. В админ панела: добавете апартаментите, имейл за известия (Настройки) и iCal връзките на всеки
   апартамент (нашият адрес → в Airbnb/Booking; техният адрес → при нас).

## Структура

| Път | Какво има |
|---|---|
| `app/db/schema.ts`, `migrations/` | Схема на базата (Drizzle) |
| `app/lib/availability.ts` | Заемане/освобождаване на нощи, импорт от платформи, конфликти |
| `app/lib/pricing.ts` | Цени: сезони, делник/уикенд, отстъпки, почистване |
| `app/lib/cancellation.ts` | Правило за отказ и възстановяване |
| `app/lib/bookings.server.ts` | Stripe Checkout, webhook, отказ, имейли |
| `app/lib/ical/` | iCal парсер, генератор и синхронизация |
| `app/routes/site/` | Публичен сайт (en, `/bg`, `/ro`) |
| `app/routes/admin/` | Админ панел (на български) |
| `app/locales/` | Преводи |
| `workers/app.ts` | Входна точка на Worker-а и cron задачата |
