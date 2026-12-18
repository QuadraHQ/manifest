export interface Store {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

export type Source = () => Promise<string>;

export const REFRESH_MS = 4 * 60 * 60 * 1000;

export function memoryStore(): Store {
  const map = new Map<string, string>();
  return {
    get: async (key) => map.get(key) ?? null,
    put: async (key, value) => void map.set(key, value),
  };
}

export async function refresh(store: Store, key: string, source: Source): Promise<string> {
  const fresh = await source();
  if ((await store.get(key)) !== fresh) await store.put(key, fresh);
  return fresh;
}

export async function cached(store: Store, key: string, source: Source): Promise<string> {
  return (await store.get(key)) ?? refresh(store, key, source);
}

export async function refreshAll(store: Store, sources: Record<string, Source>): Promise<void> {
  await Promise.all(
    Object.entries(sources).map(([key, source]) =>
      refresh(store, key, source).catch((e) => console.error(`refresh ${key}:`, e instanceof Error ? e.message : e)),
    ),
  );
}
