# Digital Business Cards on Cloudflare Pages

A mobile-first digital business card app (Blinq-style) that runs entirely on Cloudflare's free tier:
**Cloudflare Pages** (static React app) + **Pages Functions** (API) + **D1** (SQLite).

## Features

| Route | What it does |
| --- | --- |
| `/c/:slug` | Public card: photo, name, title, company, bio, phone, email, website, booking link, address, social links, per-card colour + light/dark theme. Server-rendered with Open Graph tags so links unfurl nicely. |
| **Save to Contacts** | `GET /api/vcard/:slug` returns a vCard 3.0 `.vcf` (with photo) that iOS and Android open in the native "add contact" sheet. |
| **Share My QR** | QR code for the card URL, with a toggle to encode the direct `.vcf` download instead. Copy link / native share / PNG download. |
| **Share Your Info** | Visitors send their name, phone, email, company and notes back. Saved to D1 and POSTed to the card's CRM webhook (e.g. GoHighLevel). Honeypot + per-IP rate limit. |
| `/scan` | Paper card scanner (any signed-in person; the lead is theirs). Snap a photo → AI vision OCR (Gemini by default, OpenAI optional) → editable review form → **Download .vcf to Phone** or **Save to Leads & Send to CRM Webhook**. |
| **Hologram card** | Optional card style: the person's photo, cut out and cropped to head and shoulders, glowing on a projector disc, floating social buttons, and a **Hear my pitch** button that plays their recorded elevator pitch with live captions. See [Hologram card](#hologram-card). |
| `/signup` | Self-serve sign-up for a free account. Pro ($4.99 per person per month, 7-day trial) is bought through Stripe from `/admin/billing`. See [Plans and billing](#plans-and-billing). |
| `/admin` | Dashboard (email + password login): create/edit/delete cards with live preview and banner colour or image, team and roles, analytics (views, QR scans, contact saves, leads – lifetime and daily), leads list with search/filters, CSV export, webhook settings + test button. |

Analytics: a view is counted once per browser session (by the browser, so link-preview bots don't inflate it). QR codes carry `?src=qr`, so QR scans are counted separately. Every `.vcf` download is counted as a contact save.

## Project layout

```
cloudflare/
├── functions/            Cloudflare Pages Functions (file-based routes)
│   ├── api/              /api/* endpoints (public, auth, scan, admin)
│   └── c/[slug].ts       server-renders /c/:slug with OG tags + inlined card data
├── server/               backend helpers (auth, D1 queries, validation, OCR, webhooks)
├── shared/               code shared by browser + server (types, vCard builder)
├── src/                  React + Tailwind frontend (Vite)
├── public/               static files (_headers, favicon, robots.txt)
├── migrations/           D1 schema, applied in order by `wrangler d1 migrations apply`
├── tests/                end-to-end isolation test (see below)
├── wrangler.toml         Pages + D1 configuration
└── .dev.vars.example     local secrets template
```

## Prerequisites

- Node.js 20+ and npm
- A Cloudflare account (free plan is fine). Wrangler is installed locally as a dev dependency — use `npx wrangler`.
- A Gemini API key for the scanner (free tier available at <https://aistudio.google.com/apikey>). Optional: an OpenAI key instead.

## 1. Install

```bash
cd cloudflare
npm install
```

## 2. Run locally

```bash
cp .dev.vars.example .dev.vars        # then edit ADMIN_PASSWORD, OPENAI_API_KEY or GEMINI_API_KEY
npm run db:local                      # = npx wrangler d1 migrations apply DB --local
npm run preview                       # builds, then serves app + functions + local D1 on http://localhost:8788
```

Open <http://localhost:8788/app>. The first visit shows a one-time setup form: enter `ADMIN_PASSWORD`, your company,
name, email and a password. Then create a card and open `/c/<slug>`.

For frontend work with hot reload run `npm run build` once, then `npm run dev`: Vite serves the UI on
<http://localhost:5173> and proxies `/api` to `wrangler pages dev` on :8788.

To test on your phone, use the LAN address of your computer, or a tunnel such as `npx cloudflared tunnel --url http://localhost:8788`
(the camera picker and contact import work best over HTTPS).

## 3. Deploy to Cloudflare

```bash
npx wrangler login
```

Create the D1 database and copy the printed `database_id` into `wrangler.toml` (replacing the zeros):

```bash
npx wrangler d1 create digital-cards-db
```

Create the tables in the remote database:

```bash
npx wrangler d1 migrations apply DB --remote
```

Create the Pages project (the name must match `name` in `wrangler.toml`):

```bash
npx wrangler pages project create digital-cards --production-branch main
```

Set the secrets (each command prompts for the value):

```bash
npx wrangler pages secret put ADMIN_PASSWORD --project-name digital-cards
```

```bash
npx wrangler pages secret put GEMINI_API_KEY --project-name digital-cards
```

Optional secrets: `OPENAI_API_KEY` (plus `OCR_PROVIDER=openai` to prefer it when both keys are set), `SESSION_SECRET`.

Build and deploy to production:

```bash
npm run deploy                        # = npm run build && npx wrangler pages deploy --branch main
```

Your app is live at `https://digital-cards.pages.dev` (custom domains: Pages project → Custom domains in the dashboard).
Bindings (`DB`) and `[vars]` come from `wrangler.toml` on every deploy. Secrets apply to new deployments, so deploy again after changing one.

> `--branch main` matters: without it, Wrangler uses your current git branch name and creates a *preview*
> deployment, which does not get the production secrets.

### Deploying from Git instead

In the Cloudflare dashboard you can connect the repository to the Pages project instead: set the root directory to
`cloudflare`, build command `npm run build`, output directory `dist`. Keep the `database_id` in `wrangler.toml`.

## Configuration reference

| Name | Kind | Purpose |
| --- | --- | --- |
| `ADMIN_PASSWORD` | secret, **required** | The app owner's master password. Used only for first-run setup and the *App owner reset* link; people sign in with their own email and password. |
| `GEMINI_API_KEY` | secret | Enables scanner OCR via Gemini (default provider). |
| `OPENAI_API_KEY` | secret | Alternative OCR provider. |
| `SESSION_SECRET` | secret | Signs login cookies. Defaults to a value derived from `ADMIN_PASSWORD`, so changing it signs everyone out. |
| `OCR_PROVIDER` | var | `gemini` or `openai`; only needed when both keys are set. |
| `GEMINI_MODEL` | var | Default `gemini-3.8-flash`. `gemini-3.5-flash-lite` is cheaper/faster. |
| `OPENAI_MODEL` | var | Default `gpt-6.1-terra`. |
| `APP_NAME` | var | Name shown in the admin and scanner. |
| `STRIPE_SECRET_KEY` | secret | Stripe secret key (`sk_live_…`, or `sk_test_…` while testing). See *Plans and billing*. |
| `STRIPE_PRICE_ID` | secret | The Pro price in Stripe (`price_…`): $4.99 per month, per unit. |
| `STRIPE_WEBHOOK_SECRET` | secret | Signing secret of the Stripe webhook endpoint (`whsec_…`). |

Logins are throttled to 10 failed attempts per IP per 15 minutes. Sessions last 30 days (HttpOnly, SameSite=Strict cookie). Passwords are stored as PBKDF2-SHA256 hashes.

## CRM webhooks (GoHighLevel, Zapier, Make…)

Each company has a webhook URL in **Settings**, and each card can override it with its own.
New leads are POSTed as JSON (the full shape is shown on the Settings page):

```json
{ "event": "lead.created", "source": "exchange", "full_name": "Ada Lovelace", "first_name": "Ada",
  "last_name": "Lovelace", "email": "ada@example.com", "phone": "+44 20 7946 0000", "company_name": "…",
  "title": "…", "website": "…", "address": "…", "notes": "…", "tags": ["digital-card", "card-exchange"],
  "card": { "slug": "jane", "name": "Jane Doe", "url": "https://…/c/jane" }, "created_at": "…" }
```

For GoHighLevel: create a Workflow with the **Inbound Webhook** trigger, paste its URL into the card, click **Test**, then map
the fields to a *Create/Update Contact* action. Delivery status per lead is shown in the Leads list and the CSV export.

## Useful commands

| Command | Description |
| --- | --- |
| `npm run typecheck` | TypeScript check for the frontend and the Functions |
| `npm run build` | Typecheck + production build into `dist/` |
| `npm run preview` | Build and run locally with Functions + local D1 |
| `npm run db:remote` | Apply any new migrations to the remote D1 (safe to re-run) |
| `npm run test:isolation` | Account/role isolation test against a local server (see *Accounts and people*) |
| `npm run test:billing` | Free/Pro, sign-up and Stripe billing test against a local server and a fake Stripe (see *Plans and billing*) |
| `npx wrangler d1 execute digital-cards-db --remote --command "SELECT slug, view_count FROM cards"` | Ad-hoc SQL |
| `npx wrangler pages deployment tail --project-name digital-cards` | Live production logs |

## Phone app (installable, no app store)

Open `https://<your-site>/app` on your phone and sign in with your email and password.

- **Android (Chrome):** tap **Install** on the banner, or ⋮ → *Add to Home screen*.
- **iPhone (Safari):** Share → *Add to Home Screen*. The installed app keeps its own login, separate from Safari, so you sign in once more inside it.

The app home has **Show my QR code** (full screen, keeps the screen awake), **Scan a business card**, and **Dashboard**.
Long-press the icon on Android for the *Show my QR* and *Scan a card* shortcuts. Public card pages (`/c/...`) never offer the install prompt.

## Accounts and people

Data is organised as **companies → people → cards → leads**.

| Role | Sees | Can |
| --- | --- | --- |
| Member | Their own cards, leads and analytics | Edit their cards, scan cards, change their password |
| Admin | Everything in their company | Everything a member can, plus add people, reset passwords, deactivate people, pick a card's owner, change the company webhook |
| Owner | Everything in their company | Everything an admin can; nobody else can change or deactivate the owner |

The person who completes first-run setup is also the **app owner**: their dashboard has an **Accounts** page that lists every
company (totals only, never contacts) and creates new companies with an owner login.

- Leads from a card's *Share Your Info* form belong to the card's owner. Scanned cards belong to whoever scanned them.
- New people get a temporary password and must choose their own the first time they sign in.
- Changing a password, role or active status signs that person out on every device.
- Forgot a password? An owner or admin resets it on **Team**. The app owner can also use *App owner reset* on the sign-in
  screen with `ADMIN_PASSWORD`.

**Upgrading from the single-password version:** run `npm run db:remote`, deploy, open `/app`, and complete setup with your
current `ADMIN_PASSWORD`. Every existing card and lead moves into your company, and the old default webhook becomes the
company webhook. `SCAN_PIN` is no longer used; delete it in Cloudflare if you set it.

To check isolation locally, start from an empty local DB (`rm -rf .wrangler/state`, then `npm run db:local`), run
`npm run preview`, and in a second terminal run `npm run test:isolation`.

## Plans and billing

There are two plans, set in `shared/plans.ts` (keep the price there in step with Stripe):

- **Free**: the card, QR code, Save to Contacts, Share Your Info lead capture, the leads list and CSV export.
- **Pro**, $4.99 per person per month with a 7-day free trial: booking, the hologram card and voice pitch, the card scanner,
  sending leads to a CRM webhook, and analytics.

Anyone can sign up for a free account at **/signup** (the website's *Start free* buttons go there). An owner or admin
starts Pro from **Settings → Plan & billing** (`/admin/billing`), which opens Stripe Checkout; they add a card but aren't
charged until the trial ends. Each company gets one trial. Billing is per active person: adding someone, or switching
someone off on the Team page, changes the number of seats on the Stripe subscription (prorated). **Manage billing**
opens Stripe's own portal to change the card, see invoices or cancel.

On Free, the public card shows the classic style without the booking button or voice pitch, the Pro screens show a
"Try Pro free" card instead, and leads are saved but not sent to the CRM. Nothing is deleted: turning Pro on brings
everything back. A failed payment keeps Pro while Stripe retries the card; once the subscription is canceled or unpaid
the company is back on Free.

Every company that existed before billing was added keeps Pro free ("comped"), and the app owner's own company always
has it.

### Customers page (app owner)

Sign in, then tap **Customers & billing** on the home screen, or open **Dashboard → Customers**
(`/admin/accounts`). It shows monthly revenue, paying companies, trials and sign-ups, and lists every company with
badges for **New** (signed up in the last two weeks), **Payment failed**, **Card expired / expires soon** and
**Blocked**. The filters pick out new sign-ups, payment problems, trials and so on.

Click a company to support it:

- **Payment problem**: what failed, how much, when Stripe retries, and a **Copy payment link** button for the unpaid
  invoice. **Refresh from Stripe** re-reads its subscription and card.
- **Monthly price**: give the company its own price per person. The app makes a matching Stripe price on the Pro
  product; a running subscription switches to it from the next bill, with no proration. **Back to standard** undoes it.
- **Free Pro**: every Pro feature at no charge (doesn't cancel a Stripe subscription).
- **Block this company**: everyone is signed out, nobody can sign in ("This account is paused") and its cards stop
  showing. Stripe billing carries on until you cancel it in Stripe.
- **People**: **Reset password** sets a temporary password (they choose their own at next sign-in) and gives you a
  message to send them; **Block** / **Unblock** one person.
- **Support notes** that only you see.

### Setting up Stripe (once)

1. In the Stripe dashboard, create a product **Pro** with a recurring price of **$4.99 per month**, charged per unit
   (people). Copy the price ID (`price_…`).
2. **Developers → Webhooks → Add endpoint**: `https://bizcard.neatoventures.com/api/stripe/webhook`, with the events
   `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`,
   `customer.subscription.deleted`, `invoice.payment_failed` and `invoice.paid` (the last two show failed payments
   on the Customers page). Copy its signing secret (`whsec_…`).
3. **Settings → Billing → Customer portal**: turn it on and allow customers to update payment methods, see invoices and
   cancel.
4. Add the three secrets to the Pages project, one at a time (each asks for the value):

   ```bash
   npx wrangler pages secret put STRIPE_SECRET_KEY --project-name digital-cards
   npx wrangler pages secret put STRIPE_PRICE_ID --project-name digital-cards
   npx wrangler pages secret put STRIPE_WEBHOOK_SECRET --project-name digital-cards
   ```

   or add them in the Cloudflare dashboard under the project's **Settings → Variables and Secrets**. Then deploy again.

The Stripe account can be shared with other apps. Stripe sends every subscription event to every webhook, so this
app only acts on subscriptions it made: ones tagged with `bizcard_account_id` in their metadata, or on the Pro price.
A restricted key (`rk_live_…`) works in place of the secret key if it can write Customers, Checkout Sessions,
Subscriptions, Customer portal and Prices (for custom prices), and read Products and Payment Methods (for the card on
file).

Until all three are set, the Billing page says online payments aren't switched on yet, and everything else works.
Try it end to end with test-mode keys (`sk_test_…`, card `4242 4242 4242 4242`) before switching to live keys; the live
webhook needs its own endpoint and secret.

To test billing locally without Stripe, run the isolation test first, then restart the server pointed at the fake Stripe
that `tests/billing.test.mjs` starts (the exact command is at the top of that file) and run `npm run test:billing`.

## Marketing site

`/` is the public website for the product (`src/pages/Home.tsx`); `functions/index.ts` adds its search and link-preview
tags. The product name, site address and "Book a demo" link live in `shared/brand.ts`. Every card ends with a
"Powered by" link to the site. The site's **Start free** buttons go to `/signup`, and its **Pricing** section shows Free and Pro. The **Get started** form (`/api/contact`), for teams, saves each inquiry as a lead for the app
owner, tagged `website`, and sends it to that company's CRM webhook.

The **Hologram** section runs the real hologram card on an AI-generated portrait of a made-up person
(`public/brand/sample-portrait.webp`, background removed, so no real person's face is used) with a moment of silence as its pitch so the button shows. The **Booking** section's
calendar is an illustration, not a screenshot of any booking service.

## Card banner

**Edit card → Banner** sets the strip behind the profile photo: *Match theme* (the default), any colour, or an uploaded image.
Images are cropped to 3:1 and resized to 1200 px wide in the browser before upload.

## Hologram card

**Edit card → Card style → Hologram** switches a card to the hologram design. Classic stays the default.

- **Photo**: the profile photo has its background removed in the browser with MediaPipe's selfie segmenter
  (Apache 2.0). Its Wasm engine is copied to `dist/mediapipe/` at build time (see `vite.config.ts`) and the model
  is in `public/models/`. Nothing is sent to a server; if no person is found, the photo is shown with soft edges.
- **Glow colour**: matches the theme colour, or pick one.
- **Elevator pitch**: a rough draft becomes three short spoken versions with **Polish with AI** (15, 30 or 45
  seconds), using the same Gemini or OpenAI key as the card scanner. The text is also shown as captions.
- **Voice**: record with the built-in teleprompter or upload a voice memo. Either way the browser turns it into a
  16 kHz mono WAV (up to 55 seconds, under 2 MB) stored in D1 (`card_media`), so no extra storage service or
  `wrangler.toml` change is needed. It plays from `/api/pitch/:slug` with range requests for Safari.
- **Analytics**: pitch plays and listens heard to the end show on the Analytics page and on the card tile.

The portrait is drawn on a 2D canvas (no WebGL): the photo in natural colour, cropped to head and shoulders,
with a glow in the card's colour (dark colours are lightened so they show on black) that swells while the
pitch plays. It rises out of the disc when the card opens and turns when dragged. Cards without a photo show a
glowing particle outline instead. Drawing stops when off-screen, and the phone's reduced-motion setting gets
a still image.

## Booking meetings

**Edit card → Meetings** adds a **Book a meeting** button. The app has no calendar of its
own: it shows the owner's existing booking page, which already connects to their Gmail or Outlook calendar and
sends the invites and reminders. There is nothing to connect per user and no extra service to pay for.

- Pages that allow it open in a sheet over the card, so visitors never leave it: Neato Ventures (Votel)
  bookables, Cal.com, Calendly, Google Calendar appointment schedules, TidyCal, SavvyCal, Zcal and HubSpot.
  The sheet always has a **New tab** link in case a page refuses to load inside it.
- Anything else, including Microsoft Bookings (which refuses to be embedded), opens in a new tab.
- **Edit card → Meetings** has a **Paste** button (it pulls the link out of whatever was copied, such as
  "Book with me: https://cal.com/you/30min."), says which of the two will happen, and has **See what visitors see**
  and an inline **Save card**.
- People without a booking page get a 4-step guide and a **Get my free booking link** button that opens Cal.com's
  sign-up in a new tab. The calendar step (connect Google or Outlook) is flagged **Don't skip this one**, since
  that's what blocks out busy times. When they come back to the editor tab, it asks whether they connected it
  (with a link to Cal.com's calendar settings) and points them at **Paste**; a new link shows a last calendar check
  until it's saved.
- Until a card has a booking link, the phone app's home screen shows **Let people book a meeting**, which jumps
  straight to that section (it can be dismissed).
- Each open counts as a **Booking open** on the Analytics page and the card tile (`migrations/0006_booking.sql`).
  The owner's own look from the app isn't counted.

The rules live in `src/lib/booking.ts`.

## Custom domain

In the Cloudflare dashboard open **Workers & Pages → digital-cards → Custom domains → Set up a custom domain** and enter,
for example, `bizcard.example.com`. If the domain's DNS is on Cloudflare, the record is added for you; otherwise add the
CNAME it shows (`bizcard` → `digital-cards-xxx.pages.dev`) at your DNS provider. Card links and QR codes use whichever
address the page was opened from, so open the dashboard on the new domain before printing QR codes.

Pages also keeps serving the site at `<project>.pages.dev`. A small script at the top of every page sends visitors from
there to the address in `url` in `shared/brand.ts` (same path, so older links and QR codes keep working); set that to
your custom domain. Preview addresses (`<id>.<project>.pages.dev`) and localhost are not redirected.
