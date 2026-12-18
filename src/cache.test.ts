import { expect, test } from "bun:test";
import { cached, memoryStore, refreshAll, type Store } from "./cache";

function counting(store: Store) {
  const puts: string[] = [];
  return { puts, store: { get: store.get, put: (k: string, v: string) => (puts.push(k), store.put(k, v)) } };
}

test("cached fetches once on a miss, then serves the stored value", async () => {
  let calls = 0;
  const store = memoryStore();
  const source = async () => `v${++calls}`;
  expect(await cached(store, "k", source)).toBe("v1");
  expect(await cached(store, "k", source)).toBe("v1");
  expect(calls).toBe(1);
});

test("refreshAll writes only entries whose content changed", async () => {
  const { puts, store } = counting(memoryStore());
  await store.put("same", "a");
  await store.put("changed", "old");
  puts.length = 0;
  await refreshAll(store, { same: async () => "a", changed: async () => "new" });
  expect(puts).toEqual(["changed"]);
  expect(await cached(store, "changed", async () => "unused")).toBe("new");
});

test("refreshAll keeps the old value when a refetch fails", async () => {
  const store = memoryStore();
  await store.put("k", "old");
  await refreshAll(store, {
    k: async () => {
      throw new Error("upstream down");
    },
  });
  expect(await store.get("k")).toBe("old");
});
