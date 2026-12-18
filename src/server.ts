import { notFound, routes, type Env } from "./index";

Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  routes: routes(process.env as Env),
  fetch: notFound,
});
