import "server-only";

const store = new Map<string, { at: number; value: unknown }>();

/** Small in-process TTL cache for upstream lookups (explorers, mempool) so pages stay fast. */
export async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;
  try {
    const value = await fn();
    store.set(key, { at: Date.now(), value });
    return value;
  } catch (e) {
    if (hit) return hit.value as T;
    throw e;
  }
}
