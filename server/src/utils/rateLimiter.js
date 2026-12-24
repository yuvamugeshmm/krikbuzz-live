/**
 * In-memory per-user rolling window rate limiter.
 *
 * NOTE: This implementation lives in server process memory.
 * Limits reset on server restart and apply per server instance.
 * (Use Redis if scaling across multiple backend instances in future phases.)
 */
function createRollingRateLimiter({ maxRequests = 5, windowMs = 10000 } = {}) {
  const hitsByKey = new Map();

  function prune(key, now) {
    const cutoff = now - windowMs;
    const timestamps = hitsByKey.get(key) || [];
    const active = timestamps.filter((ts) => ts > cutoff);
    if (active.length > 0) {
      hitsByKey.set(key, active);
    } else {
      hitsByKey.delete(key);
    }
    return active;
  }

  function checkLimit(key, now = Date.now()) {
    const active = prune(String(key), now);
    const allowed = active.length < maxRequests;
    const retryAfterMs = allowed
      ? 0
      : Math.max(0, windowMs - (now - active[0]));

    return {
      allowed,
      remaining: Math.max(0, maxRequests - active.length),
      retryAfterMs,
    };
  }

  function recordSuccess(key, now = Date.now()) {
    const active = prune(String(key), now);
    active.push(now);
    hitsByKey.set(String(key), active);
  }

  function reset() {
    hitsByKey.clear();
  }

  return { checkLimit, recordSuccess, reset, maxRequests, windowMs };
}

module.exports = { createRollingRateLimiter };
