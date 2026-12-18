import { latestRelease } from "./github";
import { robloxApk } from "./play";

export interface Env {
  GITHUB_TOKEN?: string;
  GOOGLE_EMAIL?: string;
  GOOGLE_AAS_TOKEN?: string;
}

class MissingEnv extends Error {}

function need(env: Env, key: keyof Env): string {
  const value = env[key];
  if (!value) throw new MissingEnv(`${key} is not set`);
  return value;
}

const routes: Record<string, (env: Env) => Promise<Response>> = {
  "GET /rosemary/latest": (env) => latestRelease(need(env, "GITHUB_TOKEN")),
  "GET /roblox/apk": async (env) =>
    Response.json(await robloxApk(need(env, "GOOGLE_EMAIL"), need(env, "GOOGLE_AAS_TOKEN"))),
};

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const route = routes[`${req.method} ${new URL(req.url).pathname}`];
    if (!route) return Response.json({ error: "not found" }, { status: 404 });
    try {
      return await route(env);
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      return Response.json({ error }, { status: e instanceof MissingEnv ? 500 : 502 });
    }
  },
};
