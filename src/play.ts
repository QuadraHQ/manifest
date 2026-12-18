import { device as d } from "./device";
import { all, encode, int, str, type Field } from "./proto";

const BASE = "https://android.clients.google.com";
const PACKAGE = "com.roblox.client";
const SIGNATURE = "38918a453d07199354f8b19af05ec6562ced5788";
export const ARCHES = {
  x86_64: { abis: ["x86_64", "x86"], split: "config.x86_64" },
  arm64: { abis: ["arm64-v8a", "armeabi-v7a", "armeabi"], split: "config.arm64_v8a" },
} as const;

export type Arch = keyof typeof ARCHES;

const AUTH_UA = `GoogleAuth/1.4 (${d["Build.DEVICE"]} ${d["Build.ID"]})`;
const finskyUa = (arch: Arch) => `Android-Finsky/${d["Vending.versionString"]} (${[
  "api=3",
  `versionCode=${d["Vending.version"]}`,
  `sdk=${d["Build.VERSION.SDK_INT"]}`,
  `device=${d["Build.DEVICE"]}`,
  `hardware=${d["Build.HARDWARE"]}`,
  `product=${d["Build.PRODUCT"]}`,
  `platformVersionRelease=${d["Build.VERSION.RELEASE"]}`,
  `model=${d["Build.MODEL"]}`,
  `buildId=${d["Build.ID"]}`,
  "isWideScreen=0",
  `supportedAbis=${ARCHES[arch].abis.join(";")}`,
].join(",")})`;

const DELIVERY_STATUS: Record<string, string> = {
  "2": "app not supported on this device",
  "3": "app not purchased",
  "7": "app removed",
  "9": "app not supported on this device",
};

const deviceConfig = (arch: Arch): Field[] => [
  [1, Number(d.TouchScreen)],
  [2, Number(d.Keyboard)],
  [3, Number(d.Navigation)],
  [4, Number(d.ScreenLayout)],
  [5, d.HasHardKeyboard],
  [6, d.HasFiveWayNavigation],
  [7, Number(d["Screen.Density"])],
  [8, Number(d["GL.Version"])],
  ...d.SharedLibraries.map((v): Field => [9, v]),
  ...d.Features.map((v): Field => [10, v]),
  ...ARCHES[arch].abis.map((v): Field => [11, v]),
  [12, Number(d["Screen.Width"])],
  [13, Number(d["Screen.Height"])],
  ...d.Locales.map((v): Field => [14, v]),
  ...d["GL.Extensions"].map((v): Field => [15, v]),
  [16, 0],
  [19, 0],
  [20, 8589935000],
  [21, 8],
  ...d.Features.map((v): Field => [26, [[1, v], [2, 0]]]),
];

type Session = { arch: Arch; gsfId: string; checkinToken: string; deviceConfigToken: string; authToken: string };

export type Apk = { versionCode: number; base: string; config: { name: string; url: string } };

class Unauthorized extends Error {}

async function call(url: string, init: RequestInit): Promise<Uint8Array> {
  const res = await fetch(url, init);
  const body = new Uint8Array(await res.arrayBuffer());
  if (res.ok) return body;
  const message = `${new URL(url).pathname} ${res.status}: ${new TextDecoder().decode(body).slice(0, 300)}`;
  throw res.status === 401 ? new Unauthorized(message) : new Error(message);
}

function fdfe(s: Session, path: string, init: RequestInit = {}): Promise<Uint8Array> {
  return call(`${BASE}/fdfe/${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${s.authToken}`,
      "User-Agent": finskyUa(s.arch),
      "X-DFE-Device-Id": s.gsfId,
      "Accept-Language": "en-US",
      "X-DFE-Client-Id": "am-android-google",
      "X-DFE-Network-Type": "4",
      "X-DFE-Content-Filters": "",
      "X-Limit-Ad-Tracking-Enabled": "false",
      "X-Ad-Id": "",
      "X-DFE-UserLanguages": "en_US",
      "X-DFE-Request-Params": "timeoutMs=4000",
      ...(s.checkinToken ? { "X-DFE-Device-Checkin-Consistency-Token": s.checkinToken } : {}),
      ...(s.deviceConfigToken ? { "X-DFE-Device-Config-Token": s.deviceConfigToken } : {}),
      "X-DFE-MCCMNC": d.SimOperator,
      ...(init.body ? { "Content-Type": "application/x-protobuf" } : {}),
    },
  });
}

async function checkin(arch: Arch): Promise<Pick<Session, "gsfId" | "checkinToken">> {
  const res = await call(`${BASE}/checkin`, {
    method: "POST",
    headers: { app: "com.google.android.gms", "User-Agent": AUTH_UA, "Content-Type": "application/x-protobuffer" },
    body: encode([
      [2, 0],
      [4, [
        [1, [
          [1, d["Build.FINGERPRINT"]],
          [2, d["Build.HARDWARE"]],
          [3, d["Build.BRAND"]],
          [4, d["Build.RADIO"]],
          [5, d["Build.BOOTLOADER"]],
          [6, d.Client],
          [7, Math.floor(Date.now() / 1000)],
          [8, Number(d["GSF.version"])],
          [9, d["Build.DEVICE"]],
          [10, Number(d["Build.VERSION.SDK_INT"])],
          [11, d["Build.MODEL"]],
          [12, d["Build.MANUFACTURER"]],
          [13, d["Build.PRODUCT"]],
          [14, false],
        ]],
        [2, 0],
        [6, d.CellOperator],
        [7, d.SimOperator],
        [8, d.Roaming],
        [9, 0],
      ]],
      [6, "en_US"],
      [12, d.TimeZone],
      [14, 3],
      [18, deviceConfig(arch)],
      [20, 0],
    ]),
  });
  const androidId = int(res, 7);
  if (!androidId) throw new Error("checkin: no android id");
  return { gsfId: androidId.toString(16), checkinToken: str(res, 12) ?? "" };
}

async function uploadDeviceConfig(s: Session): Promise<string> {
  const res = await fdfe(s, "uploadDeviceConfig", { method: "POST", body: encode([[1, deviceConfig(s.arch)]]) });
  const token = str(res, 1, 28, 1);
  if (!token) throw new Error("uploadDeviceConfig: no token");
  return token;
}

async function oauthToken(email: string, aasToken: string, gsfId: string): Promise<string> {
  const params = new URLSearchParams({
    androidId: gsfId,
    sdk_version: d["Build.VERSION.SDK_INT"],
    Email: email,
    google_play_services_version: d["GSF.version"],
    device_country: "us",
    lang: "en",
    callerSig: SIGNATURE,
    app: "com.android.vending",
    client_sig: SIGNATURE,
    callerPkg: "com.google.android.gms",
    Token: aasToken,
    oauth2_foreground: "1",
    token_request_options: "CAA4AVAB",
    check_email: "1",
    system_partition: "1",
    droidguard_results: "null",
    service: "oauth2:https://www.googleapis.com/auth/googleplay",
  });
  const res = await call(`${BASE}/auth?${params}`, {
    method: "POST",
    headers: { app: "com.google.android.gms", "User-Agent": AUTH_UA, device: gsfId },
  });
  const auth = new TextDecoder().decode(res).match(/^Auth=(.*)$/m)?.[1];
  if (!auth) throw new Error("auth: no Auth token in response");
  return auth;
}

async function login(arch: Arch, email: string, aasToken: string): Promise<Session> {
  const s = { arch, ...(await checkin(arch)), deviceConfigToken: "", authToken: "" };
  s.deviceConfigToken = await uploadDeviceConfig(s);
  s.authToken = await oauthToken(email, aasToken, s.gsfId);
  return s;
}

async function apk(s: Session): Promise<Apk> {
  const versionCode = int(await fdfe(s, `details?doc=${PACKAGE}`), 1, 2, 4, 13, 1, 3);
  if (!versionCode) throw new Error(`details: no versionCode for ${PACKAGE}`);

  // Registers the free app on the account so delivery does not answer "not purchased"; failures are not fatal.
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(256))))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  await fdfe(s, "acquire", {
    method: "POST",
    body: encode([
      [1, [[1, [[1, PACKAGE], [2, 1], [3, 3]]], [2, 1]]],
      [12, [[1, versionCode], [3, 0]]],
      [13, 1],
      [15, 0],
      [22, `nonce=${nonce}`],
      [25, 2],
      [30, [[1, 2], [2, 0]]],
    ]),
  }).catch(() => {});

  const query = `ot=1&doc=${PACKAGE}&vc=${versionCode}`;
  const deliveryToken = await fdfe(s, `purchase?${query}`, { method: "POST" })
    .then((res) => str(res, 1, 4, 55))
    .catch((e) => {
      if (e instanceof Unauthorized) throw e;
      return undefined;
    });
  const res = await fdfe(s, `delivery?${query}${deliveryToken ? `&dtok=${encodeURIComponent(deliveryToken)}` : ""}`);

  const status = int(res, 1, 21, 1) ?? 1n;
  if (status !== 1n) throw new Error(`delivery: status ${status} (${DELIVERY_STATUS[`${status}`] ?? "unknown"})`);
  const base = str(res, 1, 21, 2, 3);
  if (!base) throw new Error("delivery: no download url");
  const splits = all(res, 1, 21, 2, 15).map((split) => ({ name: str(split, 1) ?? "", url: str(split, 5) ?? "" }));
  const config = splits.find((split) => split.name === ARCHES[s.arch].split);
  if (!config) throw new Error(`delivery: no ${ARCHES[s.arch].split} split in [${splits.map((split) => split.name)}]`);
  return { versionCode: Number(versionCode), base, config };
}

const sessions: Partial<Record<Arch, Promise<Session>>> = {};

function currentSession(arch: Arch, email: string, aasToken: string): Promise<Session> {
  return (sessions[arch] ??= login(arch, email, aasToken).catch((e) => {
    delete sessions[arch];
    throw e;
  }));
}

export async function robloxApk(arch: Arch, email: string, aasToken: string): Promise<Apk> {
  try {
    return await apk(await currentSession(arch, email, aasToken));
  } catch (e) {
    if (!(e instanceof Unauthorized)) throw e;
    delete sessions[arch];
    return apk(await currentSession(arch, email, aasToken));
  }
}
