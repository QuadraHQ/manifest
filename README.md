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

`GET /roblox/apk` returns the version code and download URLs of the Roblox APK.

| Parameter | Values | Default |
| --- | --- | --- |
| `store` | `play` for Google Play, `meta` for the Quest build | `play` |
| `arch` | `x86_64`, `arm64` (the Quest build is `arm64` only) | `x86_64`, or `arm64` when `store=meta` |

The Quest build is a single APK, so `store=meta` returns `versionCode` and `base` without `config`.

The server never returns a URL that contains the Meta token. If Meta offers no other URL for the file, `store=meta` answers 502.

### Meta access token

1. Get Roblox from the [Meta store](https://www.meta.com/experiences/roblox/5804350719675181/) with the account you want to use. It is free.
2. Log in to [secure.oculus.com](https://secure.oculus.com) with the same account.
3. In the browser's developer tools, copy the value of the `oc_ac_at` cookie for `oculus.com`.
4. Set it as `META_ACCESS_TOKEN` in `.env`.

Anyone who has this token can act as your account. The server cannot renew it, so replace it when `store=meta` starts to answer that the token expired.

## License

MIT.
