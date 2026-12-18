import { latestRelease } from "./github";
import { robloxApk } from "./play";

export interface Env {
  GITHUB_TOKEN?: string;
  GOOGLE_EMAIL?: string;
  GOOGLE_AAS_TOKEN?: string;
}

type Handler = () => Promise<Response>;

class MissingEnv extends Error {}

function need(env: Env, key: keyof Env): string {
  const value = env[key];
  if (!value) throw new MissingEnv(`${key} is not set`);
  return value;
}

function guard(handler: Handler): Handler {
  return async () => {
    try {
      return await handler();
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      return Response.json({ error }, { status: e instanceof MissingEnv ? 500 : 502 });
    }
  };
}

export const notFound = () => Response.json({ error: "not found" }, { status: 404 });

export function routes(env: Env): Record<string, { GET: Handler }> {
  return {
    "/rosemary/latest": { GET: guard(() => latestRelease(need(env, "GITHUB_TOKEN"))) },
    "/roblox/apk": {
      GET: guard(async () => Response.json(await robloxApk(need(env, "GOOGLE_EMAIL"), need(env, "GOOGLE_AAS_TOKEN")))),
    },
  };
}

export default {
  fetch(req: Request, env: Env): Promise<Response> | Response {
    const route = routes(env)[new URL(req.url).pathname];
    const handler = route?.[req.method as keyof typeof route];
    return handler ? handler() : notFound();
  },
};
