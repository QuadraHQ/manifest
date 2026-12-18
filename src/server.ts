import { memoryStore, refreshAll } from "./cache";
import { notFound, routes, SCHEDULES, sources, type Env } from "./index";

const env = process.env as Env;
const store = memoryStore();

Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  routes: routes(env, store),
  fetch: notFound,
});

for (const [group, { ms }] of Object.entries(SCHEDULES)) {
  setInterval(() => refreshAll(store, sources(env)[group as keyof typeof SCHEDULES]), ms);
}
