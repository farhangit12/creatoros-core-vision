// LRU cache with per-entry TTL. O(1) get/set: a Map keeps insertion order, so the
// first key is the least-recently-used; touching a key re-inserts it at the end.
export class LruCache<V> {
  private map = new Map<string, { value: V; expires: number }>();

  constructor(
    private max: number,
    private ttlMs: number,
    private now: () => number = Date.now,
  ) {
    if (max < 1) throw new Error("max must be >= 1");
  }

  get(key: string): V | undefined {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    if (hit.expires <= this.now()) {
      this.map.delete(key);
      return undefined;
    }
    this.map.delete(key);
    this.map.set(key, hit); // mark most-recently-used
    return hit.value;
  }

  set(key: string, value: V): void {
    this.map.delete(key);
    this.map.set(key, { value, expires: this.now() + this.ttlMs });
    if (this.map.size > this.max) {
      const oldest = this.map.keys().next().value as string;
      this.map.delete(oldest);
    }
  }

  delete(key: string): void {
    this.map.delete(key);
  }

  get size(): number {
    return this.map.size;
  }
}
