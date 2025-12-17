/**
 * PageCacheService - Client-side LRU cache for page images
 * Implements Requirements 1.1-1.5: Fast page switching with memory management
 */

interface CacheEntry {
  pageNumber: number;
  imageData: HTMLImageElement;
  size: number; // bytes
  lastAccessed: number; // timestamp
  isComposite: boolean; // true if contains inpainted patches
}

interface PageCacheConfig {
  maxSizeBytes: number; // 50MB default
  maxEntries: number; // 20 pages default
}

class PageCacheService {
  private cache: Map<string, CacheEntry>;
  private currentSize: number;
  private config: PageCacheConfig;

  constructor(config?: Partial<PageCacheConfig>) {
    this.cache = new Map();
    this.currentSize = 0;
    this.config = {
      maxSizeBytes: config?.maxSizeBytes || 50 * 1024 * 1024, // 50MB
      maxEntries: config?.maxEntries || 20,
    };
  }

  /**
   * Generate cache key from document ID and page number
   */
  private getCacheKey(documentId: string, pageNumber: number): string {
    return `${documentId}:${pageNumber}`;
  }

  /**
   * Get cached image for a page
   * Updates last accessed timestamp for LRU tracking
   * Requirement 1.2: Load from cache within 100ms
   */
  get(documentId: string, pageNumber: number): HTMLImageElement | null {
    const key = this.getCacheKey(documentId, pageNumber);
    const entry = this.cache.get(key);

    if (!entry) {
      return null;
    }

    // Update last accessed time for LRU
    entry.lastAccessed = Date.now();
    this.cache.set(key, entry);

    return entry.imageData;
  }

  /**
   * Store image in cache
   * Evicts LRU entries if size limit exceeded
   * Requirement 1.1: Store image data in client-side memory cache
   * Requirement 1.3: Evict LRU images when exceeding 50MB
   */
  set(
    documentId: string,
    pageNumber: number,
    image: HTMLImageElement,
    isComposite: boolean = false
  ): void {
    const key = this.getCacheKey(documentId, pageNumber);
    const size = this.calculateImageSize(image);

    // Check if we need to evict entries
    while (
      this.currentSize + size > this.config.maxSizeBytes ||
      this.cache.size >= this.config.maxEntries
    ) {
      this.evictLRU();
    }

    // Remove old entry if exists (to update size)
    const existingEntry = this.cache.get(key);
    if (existingEntry) {
      this.currentSize -= existingEntry.size;
    }

    // Add new entry
    const entry: CacheEntry = {
      pageNumber,
      imageData: image,
      size,
      lastAccessed: Date.now(),
      isComposite,
    };

    this.cache.set(key, entry);
    this.currentSize += size;
  }

  /**
   * Invalidate (remove) a specific page from cache
   * Used when page is modified with inpainting
   */
  invalidate(documentId: string, pageNumber: number): void {
    const key = this.getCacheKey(documentId, pageNumber);
    const entry = this.cache.get(key);

    if (entry) {
      this.currentSize -= entry.size;
      this.cache.delete(key);
    }
  }

  /**
   * Clear all pages for a specific document
   * Requirement 1.5: Clear cache when new document uploaded
   */
  clearDocument(documentId: string): void {
    const keysToDelete: string[] = [];

    for (const [key, entry] of this.cache.entries()) {
      if (key.startsWith(`${documentId}:`)) {
        keysToDelete.push(key);
        this.currentSize -= entry.size;
      }
    }

    keysToDelete.forEach(key => this.cache.delete(key));
  }

  /**
   * Clear entire cache
   */
  clearAll(): void {
    this.cache.clear();
    this.currentSize = 0;
  }

  /**
   * Evict least recently used entry
   * Requirement 1.3: LRU eviction when cache exceeds 50MB
   */
  private evictLRU(): void {
    if (this.cache.size === 0) {
      return;
    }

    let oldestKey: string | null = null;
    let oldestTime = Infinity;

    // Find the least recently used entry
    for (const [key, entry] of this.cache.entries()) {
      if (entry.lastAccessed < oldestTime) {
        oldestTime = entry.lastAccessed;
        oldestKey = key;
      }
    }

    // Remove the oldest entry
    if (oldestKey) {
      const entry = this.cache.get(oldestKey);
      if (entry) {
        this.currentSize -= entry.size;
        this.cache.delete(oldestKey);
      }
    }
  }

  /**
   * Calculate approximate size of an image in bytes
   * Uses width * height * 4 (RGBA) as approximation
   */
  private calculateImageSize(image: HTMLImageElement): number {
    // Approximate size: width * height * 4 bytes per pixel (RGBA)
    return image.width * image.height * 4;
  }

  /**
   * Get current cache statistics (for debugging/monitoring)
   */
  getStats(): {
    entryCount: number;
    totalSizeBytes: number;
    totalSizeMB: number;
    maxSizeMB: number;
  } {
    return {
      entryCount: this.cache.size,
      totalSizeBytes: this.currentSize,
      totalSizeMB: this.currentSize / (1024 * 1024),
      maxSizeMB: this.config.maxSizeBytes / (1024 * 1024),
    };
  }
}

// Export singleton instance
export const pageCacheService = new PageCacheService();
export default pageCacheService;
