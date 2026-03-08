const NodeCache = require('node-cache');

/**
 * Cache Manager (Redis Emulation)
 * Uses node-cache to provide a high-performance in-memory key-value store with TTL.
 */
class CacheManager {
    constructor() {
        this.cache = new NodeCache({
            stdTTL: 600, // 10 minutes default
            checkperiod: 120,
            useClones: false
        });
        console.log('[Redis Emulation] In-memory cache initialized');
    }

    /**
     * Get value for key
     */
    async get(key) {
        return this.cache.get(key);
    }

    /**
     * Set value for key with optional TTL
     */
    async set(key, value, ttl = 600) {
        return this.cache.set(key, value, ttl);
    }

    /**
     * Delete key
     */
    async del(key) {
        return this.cache.del(key);
    }

    /**
     * Flush all data
     */
    async flush() {
        this.cache.flushAll();
    }

    /**
     * Emulates Redis MGET
     */
    async mget(keys) {
        return this.cache.mget(keys);
    }

    /**
     * Stats
     */
    getStats() {
        return this.cache.getStats();
    }
}

module.exports = new CacheManager();
