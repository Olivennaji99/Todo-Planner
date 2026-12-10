// Server only. Where accounts, log-in sessions and saved planners live.
//
// On Vercel: an Upstash Redis database (free). Connect it in Vercel → your project → Storage →
// Create Database → "Upstash for Redis"; Vercel adds the KV_REST_API_URL / KV_REST_API_TOKEN settings itself.
// On your computer (npm run dev) with no database set: a file at .data/db.json, so you can try accounts locally.
import { promises as fs } from "fs";
import path from "path";

type SetOptions = { nx?: boolean; ex?: number };

export interface Store {
  get(key: string): Promise<string | null>;
  /** returns false when nx is set and the key already exists */
  set(key: string, value: string, opts?: SetOptions): Promise<boolean>;
  del(key: string): Promise<void>;
  /** adds 1 and returns the new value; the key expires after ex seconds (set on first use) */
  incr(key: string, ex: number): Promise<number>;
}

/** Finds the database setting even if Vercel added a custom prefix when connecting it (e.g. STORAGE_KV_REST_API_URL) */
function envEnding(...endings: string[]): string {
  for (const end of endings) if (process.env[end]) return process.env[end]!;
  const name = Object.keys(process.env).find(
    (k) => endings.some((end) => k.endsWith(`_${end}`)) && !k.includes("READ_ONLY"),
  );
  return name ? process.env[name]! : "";
}

const URL_ = envEnding("KV_REST_API_URL", "UPSTASH_REDIS_REST_URL");
const TOKEN = envEnding("KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_TOKEN");

/* ---------------- Upstash Redis (REST API, no extra package) ---------------- */

async function redis<T>(...command: (string | number)[]): Promise<T> {
  const res = await fetch(URL_, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  const body = (await res.json()) as { result?: T; error?: string };
  if (!res.ok || body.error) throw new Error(`Database error: ${body.error ?? res.status}`);
  return body.result as T;
}

const redisStore: Store = {
  get: (key) => redis<string | null>("GET", key),
  async set(key, value, opts = {}) {
    const cmd: (string | number)[] = ["SET", key, value];
    if (opts.ex) cmd.push("EX", opts.ex);
    if (opts.nx) cmd.push("NX");
    return (await redis<string | null>(...cmd)) === "OK";
  },
  del: async (key) => void (await redis("DEL", key)),
  async incr(key, ex) {
    const n = await redis<number>("INCR", key);
    if (n === 1) await redis("EXPIRE", key, ex);
    return n;
  },
};

/* ---------------- Local file (development only) ---------------- */

type FileRow = { v: string; exp?: number };
const FILE = path.join(process.cwd(), ".data", "db.json");
let queue: Promise<unknown> = Promise.resolve();

async function load(): Promise<Record<string, FileRow>> {
  try {
    const rows = JSON.parse(await fs.readFile(FILE, "utf8")) as Record<string, FileRow>;
    const now = Date.now();
    for (const k of Object.keys(rows)) if (rows[k].exp && rows[k].exp! < now) delete rows[k];
    return rows;
  } catch {
    return {};
  }
}

/** one change at a time, so two requests can't overwrite each other's edits */
function locked<T>(fn: (rows: Record<string, FileRow>) => T | Promise<T>, save: boolean): Promise<T> {
  const run = queue.then(async () => {
    const rows = await load();
    const out = await fn(rows);
    if (save) {
      await fs.mkdir(path.dirname(FILE), { recursive: true });
      await fs.writeFile(FILE, JSON.stringify(rows));
    }
    return out;
  });
  queue = run.catch(() => {});
  return run;
}

const fileStore: Store = {
  get: (key) => locked((r) => r[key]?.v ?? null, false),
  set: (key, value, opts = {}) =>
    locked((r) => {
      if (opts.nx && r[key]) return false;
      r[key] = { v: value, exp: opts.ex ? Date.now() + opts.ex * 1000 : undefined };
      return true;
    }, true),
  del: (key) => locked((r) => void delete r[key], true),
  incr: (key, ex) =>
    locked((r) => {
      const n = Number(r[key]?.v ?? 0) + 1;
      r[key] = { v: String(n), exp: r[key]?.exp ?? Date.now() + ex * 1000 };
      return n;
    }, true),
};

/** null = accounts can't work here yet (a live site with no database connected) */
export function getStore(): Store | null {
  if (URL_ && TOKEN) return redisStore;
  if (process.env.NODE_ENV !== "production" || process.env.SKYPLAN_FILE_DB === "1") return fileStore;
  return null;
}
