/**
 * Limitador de intentos fallidos en memoria (ventana fija).
 * Se reinicia si se reinicia el servidor. Para varios servidores habría que moverlo a la base de datos o a Redis.
 */
export function createRateLimiter({ max, windowMs, now = Date.now, maxKeys = 10_000 }) {
  /** @type {Map<string, { count: number, resetAt: number }>} */
  const hits = new Map();

  function current(key) {
    const entry = hits.get(key);
    if (entry && entry.resetAt <= now()) {
      hits.delete(key);
      return null;
    }
    return entry ?? null;
  }

  return {
    /** Devuelve { blocked, retryAfterSeconds }. No cuenta el intento. */
    check(key) {
      const entry = current(key);
      if (entry && entry.count >= max) {
        return { blocked: true, retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now()) / 1000)) };
      }
      return { blocked: false, retryAfterSeconds: 0 };
    },
    /** Registra un intento fallido. */
    fail(key) {
      const entry = current(key);
      if (entry) {
        entry.count += 1;
        return;
      }
      if (hits.size >= maxKeys) {
        // Evita crecer sin límite: descarta lo vencido y, si sigue lleno, la entrada más antigua.
        for (const [k, v] of hits) if (v.resetAt <= now()) hits.delete(k);
        if (hits.size >= maxKeys) hits.delete(hits.keys().next().value);
      }
      hits.set(key, { count: 1, resetAt: now() + windowMs });
    },
    /** Olvida los intentos de una clave (después de un login correcto). */
    reset(key) {
      hits.delete(key);
    },
  };
}
