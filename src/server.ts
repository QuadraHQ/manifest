import worker, { type Env } from "./index";

Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  fetch: (req) => worker.fetch(req, process.env as Env),
});
