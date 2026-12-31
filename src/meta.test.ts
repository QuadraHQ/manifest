import { afterEach, expect, spyOn, test } from "bun:test";
import { memoryStore, refreshAll } from "./cache";
import { routes, sources } from "./index";

const TOKEN = "FRLtestToken123";
const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

const channels = (...nodes: object[]) => Response.json({ data: { node: { release_channels: { nodes } } } });
const channel = (channel_name: string, id: string, version_code: number) => ({
  channel_name,
  latest_supported_binary: { id, version_code },
});
const live = () => channels(channel("BETA", "111", 99), channel("LIVE", "222", 42));

function meta(graphql: () => Response) {
  const hosts: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    hosts.push(new URL(input instanceof Request ? input.url : input).host);
    return graphql();
  }) as typeof fetch;
  return hosts;
}

const get = (query: string, env = { META_ACCESS_TOKEN: TOKEN }, cache = memoryStore()) =>
  routes(env, cache)["/roblox/apk"]!.GET(new Request(`http://localhost/roblox/apk${query}`));

test("store=meta returns the live build id without downloading it", async () => {
  const hosts = meta(live);
  const cache = memoryStore();
  const res = await get("?store=meta", undefined, cache);
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ versionCode: 42, binaryId: "222" });
  expect(hosts).toEqual(["graph.oculus.com"]);
  expect(await cache.get("roblox:meta")).not.toContain(TOKEN);
});

const refused: [string, () => Response][] = [
  ["graphql echoes the token", () => new Response(`bad token ${TOKEN}`, { status: 400 })],
  ["graphql answers 200 with errors", () => Response.json({ errors: [{ message: `denied ${TOKEN}` }] })],
  ["there is no live build", () => channels(channel("BETA", "111", 99))],
];

for (const [name, graphql] of refused) {
  test(`store=meta answers 502 without the token when ${name}`, async () => {
    meta(graphql);
    const cache = memoryStore();
    const res = await get("?store=meta", undefined, cache);
    const body = await res.text();
    expect(res.status).toBe(502);
    expect(JSON.parse(body).error).toBeString();
    expect(body).not.toContain(TOKEN);
    expect(await cache.get("roblox:meta")).toBeNull();
  });
}

test("a failed refresh logs no token", async () => {
  meta(() => new Response(`bad token ${TOKEN}`, { status: 400 }));
  const log = spyOn(console, "error").mockImplementation(() => {});
  try {
    await refreshAll(memoryStore(), { "roblox:meta": sources({ META_ACCESS_TOKEN: TOKEN }).roblox["roblox:meta"]! });
    expect(log).toHaveBeenCalled();
    expect(JSON.stringify(log.mock.calls)).not.toContain(TOKEN);
  } finally {
    log.mockRestore();
  }
});

test("bad selectors are rejected", async () => {
  expect((await get("?store=steam")).status).toBe(400);
  expect((await get("?store=meta&arch=x86_64")).status).toBe(400);
  expect((await get("?arch=mips")).status).toBe(400);
});

test("a missing meta token only affects store=meta", async () => {
  const cache = memoryStore();
  await cache.put("roblox:x86_64", '{"versionCode":1}');
  const env = {} as { META_ACCESS_TOKEN: string };
  const res = await get("?store=meta", env, cache);
  expect(res.status).toBe(500);
  expect(await res.json()).toEqual({ error: "META_ACCESS_TOKEN is not set" });
  for (const query of ["", "?store=play", "?arch=x86_64"]) {
    expect(await (await get(query, env, cache)).json()).toEqual({ versionCode: 1 });
  }
});
