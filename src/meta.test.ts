import { afterEach, expect, spyOn, test } from "bun:test";
import { memoryStore, refreshAll } from "./cache";
import { routes, sources } from "./index";

const TOKEN = "FRLtestToken123";
const SIGNED = "https://securecdn-abc1-1.oculus.com/file.apk?sig=xyz";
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
const redirect = (location: string) => new Response(null, { status: 302, headers: { location } });
const file = () => new Response("P", { status: 206, headers: { "content-type": "application/vnd.android.package-archive" } });

function meta(graphql: () => Response, download: (url: URL) => Response) {
  const downloads: URL[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.host === "graph.oculus.com") return graphql();
    downloads.push(url);
    return download(url);
  }) as typeof fetch;
  return downloads;
}

const get = (query: string, env = { META_ACCESS_TOKEN: TOKEN }, cache = memoryStore()) =>
  routes(env, cache)["/roblox/apk"]!.GET(new Request(`http://localhost/roblox/apk${query}`));

test("store=meta returns the live build at a url that works without the token", async () => {
  const downloads = meta(live, (url) => (url.href === SIGNED ? file() : redirect(SIGNED)));
  const cache = memoryStore();
  const res = await get("?store=meta", undefined, cache);
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ versionCode: 42, base: SIGNED });
  expect(downloads[0]!.searchParams.get("id")).toBe("222");
  expect(await cache.get("roblox:meta")).not.toContain(TOKEN);
});

const refused: [string, () => Response, (url: URL) => Response][] = [
  ["the token url serves the file itself", live, file],
  [
    "the redirect still carries the token",
    live,
    (url) => (url.host === "regional.oculus.com" ? file() : redirect(`https://regional.oculus.com/f?t=${TOKEN}`)),
  ],
  [
    "the redirect ends at a login page",
    live,
    (url) =>
      url.host === "auth.oculus.com"
        ? new Response("<html>", { headers: { "content-type": "text/html" } })
        : redirect("https://auth.oculus.com/login"),
  ],
  ["the download is unauthorized", live, () => new Response(null, { status: 401 })],
  ["graphql echoes the token", () => new Response(`bad token ${TOKEN}`, { status: 400 }), file],
  ["graphql answers 200 with errors", () => Response.json({ errors: [{ message: `denied ${TOKEN}` }] }), file],
  ["there is no live build", () => channels(channel("BETA", "111", 99)), file],
];

for (const [name, graphql, download] of refused) {
  test(`store=meta answers 502 without the token when ${name}`, async () => {
    meta(graphql, download);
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
  meta(() => new Response(`bad token ${TOKEN}`, { status: 400 }), file);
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
