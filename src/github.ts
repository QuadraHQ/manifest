export async function latestRelease(token?: string): Promise<string> {
  const res = await fetch("https://api.github.com/repos/QuadraHQ/rosemary-fork/releases/latest", {
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      Accept: "application/vnd.github+json",
      "User-Agent": "quadra-manifest",
    },
  });
  if (!res.ok) throw new Error(`GitHub ${res.status}: ${await res.text()}`);
  return res.text();
}
