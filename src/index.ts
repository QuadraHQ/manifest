import { cached, refreshAll, type Source, type Store } from "./cache";
import { latestRelease } from "./github";
import { ARCHES, robloxApk, type Arch } from "./play";

export interface Env {
  GITHUB_TOKEN?: string;
  GOOGLE_EMAIL?: string;
  GOOGLE_AAS_TOKEN?: string;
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

export function sources(env: Env): Record<string, Source> {
  const roblox = (arch: Arch): Source => async () =>
    JSON.stringify(await robloxApk(arch, need(env, "GOOGLE_EMAIL"), need(env, "GOOGLE_AAS_TOKEN")));
  return {
    rosemary: () => latestRelease(need(env, "GITHUB_TOKEN")),
    ...Object.fromEntries(Object.keys(ARCHES).map((a) => [`roblox:${a}`, roblox(a as Arch)])),
  };
}

const json = (body: string) => new Response(body, { headers: { "Content-Type": "application/json" } });

export const notFound = () => Response.json({ error: "not found" }, { status: 404 });

export function routes(env: Env, store: Store): Record<string, { GET: Handler }> {
  const source = sources(env);
  const serve = (key: string) => cached(store, key, source[key]!).then(json);
  return {
    "/rosemary/latest": { GET: guard(() => serve("rosemary")) },
    "/roblox/apk": { GET: guard(async (req) => serve(`roblox:${arch(req)}`)) },
  };
}

export default {
  fetch(req: Request, env: WorkerEnv): Promise<Response> | Response {
    const route = routes(env, env.CACHE)[new URL(req.url).pathname];
    const handler = route?.[req.method as keyof typeof route];
    return handler ? handler(req) : notFound();
  },
  scheduled(_controller: unknown, env: WorkerEnv, ctx: { waitUntil(promise: Promise<unknown>): void }): void {
    ctx.waitUntil(refreshAll(env.CACHE, sources(env)));
  },
};
