import type { Apk } from "./play";

const GRAPHQL = "https://graph.oculus.com/graphql";
const DOWNLOAD = "https://securecdn.oculus.com/binaries/download/";
const APP_ID = "5804350719675181";
const RELEASE_CHANNELS = "3828663700542720";
const CHANNEL = "LIVE";
const MAX_HOPS = 5;

export type QuestApk = Pick<Apk, "versionCode" | "base">;

type Binary = { id: string; version_code: number | string };

type ReleaseChannels = {
  data?: { node?: { release_channels?: { nodes: { channel_name: string; latest_supported_binary?: Binary }[] } } };
  error?: { message: string };
  errors?: { message: string }[];
};

async function latestBinary(token: string): Promise<Binary> {
  const res = await fetch(GRAPHQL, {
    method: "POST",
    body: new URLSearchParams({
      access_token: token,
      doc_id: RELEASE_CHANNELS,
      variables: JSON.stringify({ applicationID: APP_ID }),
    }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`release channels ${res.status}: ${text.slice(0, 300)}`);
  const { data, error, errors } = JSON.parse(text) as ReleaseChannels;
  const channel = data?.node?.release_channels?.nodes.find((c) => c.channel_name === CHANNEL);
  const binary = channel?.latest_supported_binary;
  if (!binary?.id || !Number(binary.version_code)) {
    throw new Error(`release channels: no ${CHANNEL} build (${error?.message ?? errors?.[0]?.message ?? "empty response"})`);
  }
  return binary;
}

const carriesToken = (url: URL, token: string) =>
  url.searchParams.has("access_token") || url.href.includes(token) || url.href.includes(encodeURIComponent(token));

// Follows redirects by hand so that the URL returned is one that served the file without the account token.
async function publicUrl(binaryId: string, token: string): Promise<string> {
  let url = new URL(`${DOWNLOAD}?${new URLSearchParams({ id: binaryId, access_token: token })}`);
  for (let hop = 0; hop < MAX_HOPS; hop++) {
    const res = await fetch(url, { redirect: "manual", headers: { Range: "bytes=0-0" } });
    await res.body?.cancel();
    const location = res.headers.get("location");
    if (location) {
      url = new URL(location, url);
      continue;
    }
    if (res.status === 401) throw new Error("download 401: token expired, or the account does not own the app");
    if (!res.ok || res.headers.get("content-type")?.includes("text/html")) {
      throw new Error(`download ${res.status}: ${url.host} did not serve the apk`);
    }
    if (carriesToken(url, token)) throw new Error("download: Meta offers no url that works without the account token");
    return url.href;
  }
  throw new Error("download: too many redirects");
}

export async function robloxQuestApk(token: string): Promise<QuestApk> {
  try {
    const binary = await latestBinary(token);
    return { versionCode: Number(binary.version_code), base: await publicUrl(binary.id, token) };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    throw new Error(message.replaceAll(token, "[token]").replaceAll(encodeURIComponent(token), "[token]"));
  }
}
