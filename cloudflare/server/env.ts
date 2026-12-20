export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  /** Used once for first-run setup, and for account recovery. */
  ADMIN_PASSWORD?: string;
  SESSION_SECRET?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  OPENAI_API_KEY?: string;
  OPENAI_MODEL?: string;
  OCR_PROVIDER?: string;
  APP_NAME?: string;
  /** Stripe secret key (sk_live_… or sk_test_…). Billing is off until these three are set. */
  STRIPE_SECRET_KEY?: string;
  /** Signing secret of the Stripe webhook endpoint (whsec_…). */
  STRIPE_WEBHOOK_SECRET?: string;
  /** The Pro price: $4.99 per seat per month (price_…). */
  STRIPE_PRICE_ID?: string;
  /** Tests only: a stand-in for https://api.stripe.com. */
  STRIPE_API_BASE?: string;
}

export type Ctx<P extends string = string> = EventContext<Env, P, Record<string, unknown>>;
