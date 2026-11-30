export interface CacheStats { cachedVideos: number; totalBytes: number; downloadsCompleted: number; downloadsFailed: number; cacheHits: number }
type Entry = { objectUrl: string; bytes: number };
export class VideoCacheManager {
  private cache = new Map<string, Entry>();
  private pending = new Map<string, Promise<string>>();
  private controllers = new Set<AbortController>();
  private generation = 0;
  private stats: CacheStats = { cachedVideos: 0, totalBytes: 0, downloadsCompleted: 0, downloadsFailed: 0, cacheHits: 0 };
  constructor(private onChange: () => void = () => {}) {}
  has(url: string) { return this.cache.has(url); }
  getStats() { return { ...this.stats }; }
  async get(url: string): Promise<string> {
    const cached = this.cache.get(url);
    if (cached) { this.stats.cacheHits++; this.onChange(); return cached.objectUrl; }
    const existing = this.pending.get(url);
    if (existing) return existing;
    const generation = this.generation;
    const controller = new AbortController();
    this.controllers.add(controller);
    let task!: Promise<string>;
    task = (async () => {
      try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const blob = await response.blob();
        if (generation !== this.generation) throw new DOMException('Cancelled', 'AbortError');
        if (!blob.size) throw new Error('The video download was empty');
        const objectUrl = URL.createObjectURL(blob);
        this.cache.set(url, { objectUrl, bytes: blob.size });
        this.stats.cachedVideos++; this.stats.totalBytes += blob.size; this.stats.downloadsCompleted++;
        this.onChange();
        return objectUrl;
      } catch (error) {
        if (!(error instanceof DOMException && error.name === 'AbortError')) { this.stats.downloadsFailed++; this.onChange(); }
        throw error;
      } finally { this.controllers.delete(controller); if (this.pending.get(url) === task) this.pending.delete(url); }
    })();
    this.pending.set(url, task);
    return task;
  }
  async preload(urls: string[]) { for (const url of urls) await this.get(url); }
  cancel() { this.generation++; this.controllers.forEach(controller => controller.abort()); this.controllers.clear(); this.pending.clear(); }
  clear() { this.cancel(); this.cache.forEach(entry => URL.revokeObjectURL(entry.objectUrl)); this.cache.clear(); this.stats = { cachedVideos: 0, totalBytes: 0, downloadsCompleted: 0, downloadsFailed: 0, cacheHits: 0 }; this.onChange(); }
}
