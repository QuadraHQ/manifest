# Quadra's manifest server

This is an HTTP server that serves as a manifest for certain components of Quadra, encapsulating:

- Fetching the latest Rosemary with higher rate limits
- Fetching the URLs for the Android APK

## Setup

You need two things:

- GitHub API key
- Google AAS token

Then clone the repository:

```sh
git clone https://github.com/QuadraHQ/manifest quadra-manifest && cd quadra-manifest
```

Add the two keys you've gotten previously into the .env file, copying it from .env.example beforehand:

```sh
cp .env.example .env
```

Run the server:

```sh
bun run dev
```

## License

MIT.
