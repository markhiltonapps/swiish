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
}

export type Ctx<P extends string = string> = EventContext<Env, P, Record<string, unknown>>;
