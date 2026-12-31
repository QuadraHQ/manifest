import { cached, refreshAll, type Source, type Store } from "./cache";
import { latestRelease } from "./github";
import { robloxQuestBuild } from "./meta";
import { ARCHES, robloxApk, type Arch } from "./play";

export interface Env {
  GITHUB_TOKEN?: string;
  GOOGLE_EMAIL?: string;
  GOOGLE_AAS_TOKEN?: string;
  META_ACCESS_TOKEN?: string;
}

type WorkerEnv = Env & { CACHE: Store };

type Handler = (req: Request) => Promise<Response>;

class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

function need(env: Env, key: keyof Env): string {
  const value = env[key];
  if (!value) throw new HttpError(500, `${key} is not set`);
  return value;
}

function arch(req: Request): Arch {
  const value = new URL(req.url).searchParams.get("arch") ?? "x86_64";
  if (!Object.hasOwn(ARCHES, value)) throw new HttpError(400, `arch must be one of ${Object.keys(ARCHES).join(", ")}`);
  return value as Arch;
}

function robloxKey(req: Request): string {
  const params = new URL(req.url).searchParams;
  const store = params.get("store") ?? "play";
  if (store === "play") return `roblox:${arch(req)}`;
  if (store !== "meta") throw new HttpError(400, "store must be one of play, meta");
  if ((params.get("arch") ?? "arm64") !== "arm64") throw new HttpError(400, "arch must be arm64 when store is meta");
  return "roblox:meta";
}

function guard(handler: Handler): Handler {
  return async (req) => {
    try {
      return await handler(req);
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      return Response.json({ error }, { status: e instanceof HttpError ? e.status : 502 });
    }
  };
}

const MINUTE = 60 * 1000;

// Each cron must also be listed in wrangler.jsonc triggers.crons.
export const SCHEDULES = {
  rosemary: { cron: "0 */4 * * *", ms: 240 * MINUTE },
  // shortcut: 30 min is the longest token age proven valid so far, raise it once the full lifetime is measured.
  roblox: { cron: "*/30 * * * *", ms: 30 * MINUTE },
} as const;

type Group = keyof typeof SCHEDULES;

export function sources(env: Env): Record<Group, Record<string, Source>> {
  const roblox = (arch: Arch): Source => async () =>
    JSON.stringify(await robloxApk(arch, need(env, "GOOGLE_EMAIL"), need(env, "GOOGLE_AAS_TOKEN")));
  return {
    rosemary: { rosemary: () => latestRelease(env.GITHUB_TOKEN) },
    roblox: {
      ...Object.fromEntries(Object.keys(ARCHES).map((a) => [`roblox:${a}`, roblox(a as Arch)])),
      "roblox:meta": async () => JSON.stringify(await robloxQuestBuild(need(env, "META_ACCESS_TOKEN"))),
    },
  };
}

const json = (body: string) => new Response(body, { headers: { "Content-Type": "application/json" } });

export const notFound = () => Response.json({ error: "not found" }, { status: 404 });

export function routes(env: Env, store: Store): Record<string, { GET: Handler }> {
  const source = Object.assign({}, ...Object.values(sources(env))) as Record<string, Source>;
  const serve = (key: string) => cached(store, key, source[key]!).then(json);
  return {
    "/rosemary/latest": { GET: guard(() => serve("rosemary")) },
    "/roblox/apk": { GET: guard(async (req) => serve(robloxKey(req))) },
  };
}

export default {
  fetch(req: Request, env: WorkerEnv): Promise<Response> | Response {
    const route = routes(env, env.CACHE)[new URL(req.url).pathname];
    const handler = route?.[req.method as keyof typeof route];
    return handler ? handler(req) : notFound();
  },
  scheduled(controller: { cron: string }, env: WorkerEnv, ctx: { waitUntil(promise: Promise<unknown>): void }): void {
    const group = (Object.keys(SCHEDULES) as Group[]).find((g) => SCHEDULES[g].cron === controller.cron);
    if (group) ctx.waitUntil(refreshAll(env.CACHE, sources(env)[group]));
  },
};
