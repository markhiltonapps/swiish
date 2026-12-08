export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  ADMIN_PASSWORD?: string;
  SCAN_PIN?: string;
  SESSION_SECRET?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  OPENAI_API_KEY?: string;
  OPENAI_MODEL?: string;
  OCR_PROVIDER?: string;
  APP_NAME?: string;
}

export type Ctx<P extends string = string> = EventContext<Env, P, Record<string, unknown>>;
