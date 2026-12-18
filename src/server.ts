import { memoryStore, REFRESH_MS, refreshAll } from "./cache";
import { notFound, routes, sources, type Env } from "./index";

const env = process.env as Env;
const store = memoryStore();

Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  routes: routes(env, store),
  fetch: notFound,
});

setInterval(() => refreshAll(store, sources(env)), REFRESH_MS);
