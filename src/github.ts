export async function latestRelease(token: string): Promise<Response> {
  const res = await fetch("https://api.github.com/repos/QuadraHQ/rosemary-fork/releases/latest", {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "quadra-update-server",
    },
  });
  if (!res.ok) throw new Error(`GitHub ${res.status}: ${await res.text()}`);
  return new Response(res.body, { headers: { "Content-Type": "application/json" } });
}
