# Quadra's manifest server

This is an HTTP server that serves as a manifest for certain components of Quadra, encapsulating:

- Fetching the latest Rosemary with higher rate limits
- Fetching the URLs for the Android APK

## Setup

You need:

- Google AAS token
- Meta access token, only for the Quest build (see [Meta access token](#meta-access-token))

Then clone the repository:

```sh
git clone https://github.com/QuadraHQ/manifest quadra-manifest && cd quadra-manifest
```

Add the AAS key you've gotten previously into the .env file, copying it from .env.example beforehand:

```sh
cp .env.example .env
```

Run the server:

```sh
bun run dev
```

## Android APK

`GET /roblox/apk` returns the version code of the Roblox APK and what a client needs to download it.

| Parameter | Values | Default |
| --- | --- | --- |
| `store` | `play` for Google Play, `meta` for the Quest build | `play` |
| `arch` | `x86_64`, `arm64` (the Quest build is `arm64` only) | `x86_64`, or `arm64` when `store=meta` |

### Quest build

`store=meta` returns the build id instead of URLs:

```json
{ "versionCode": 27600, "binaryId": "30072048175812097" }
```

Meta has no download URL that works without an account token, so each client downloads the APK with its user's own token:

```
GET https://securecdn.oculus.com/binaries/download/?id=<binaryId>
Authorization: Bearer <the user's Meta access token>
```

The user's account needs to have Roblox from the [Meta store](https://www.meta.com/experiences/roblox/5804350719675181/), which is free. Keep the user's token on their device. This server does not need it.

### Meta access token

The server uses its own token, only to look up the latest build.

1. Log in to [secure.oculus.com](https://secure.oculus.com).
2. In the browser's developer tools, copy the value of the `oc_ac_at` cookie for `oculus.com`.
3. Set it as `META_ACCESS_TOKEN` in `.env`.

Anyone who has this token can act as your account. The server cannot renew it, so replace it when `store=meta` starts to answer that the token expired.

## License

MIT.
