import { latestRelease } from "./github";
import { ARCHES, robloxApk, type Arch } from "./play";

export interface Env {
  GITHUB_TOKEN?: string;
  GOOGLE_EMAIL?: string;
  GOOGLE_AAS_TOKEN?: string;
}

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

export const notFound = () => Response.json({ error: "not found" }, { status: 404 });

export function routes(env: Env): Record<string, { GET: Handler }> {
  return {
    "/rosemary/latest": { GET: guard(() => latestRelease(need(env, "GITHUB_TOKEN"))) },
    "/roblox/apk": {
      GET: guard(async (req) =>
        Response.json(await robloxApk(arch(req), need(env, "GOOGLE_EMAIL"), need(env, "GOOGLE_AAS_TOKEN"))),
      ),
    },
  };
}

export default {
  fetch(req: Request, env: Env): Promise<Response> | Response {
    const route = routes(env)[new URL(req.url).pathname];
    const handler = route?.[req.method as keyof typeof route];
    return handler ? handler(req) : notFound();
  },
};
