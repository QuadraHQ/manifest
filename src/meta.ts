const GRAPHQL = "https://graph.oculus.com/graphql";
const APP_ID = "5804350719675181";
const RELEASE_CHANNELS = "3828663700542720";
const CHANNEL = "LIVE";

export type QuestBuild = { versionCode: number; binaryId: string };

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

// Meta serves the apk only to a request that carries an account token, so clients get the build id and download with their own.
export async function robloxQuestBuild(token: string): Promise<QuestBuild> {
  try {
    const binary = await latestBinary(token);
    return { versionCode: Number(binary.version_code), binaryId: binary.id };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    throw new Error(message.replaceAll(token, "[token]").replaceAll(encodeURIComponent(token), "[token]"));
  }
}
