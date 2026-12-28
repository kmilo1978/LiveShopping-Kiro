// Acceso a base de datos de las conexiones de IA. Todas las consultas filtran por store_id (aislamiento entre tiendas).
export function dbStore(getDb) {
  const db = () => (typeof getDb === "function" ? getDb() : getDb);
  return {
    async list(storeId) {
      const { rows } = await db().query(
        "SELECT provider, model, key_hint, is_active, updated_at FROM store_ai_providers WHERE store_id = $1 ORDER BY provider",
        [storeId],
      );
      return rows;
    },
    async get(storeId, provider) {
      const { rows } = await db().query(
        "SELECT provider, model, key_hint, key_ciphertext, is_active FROM store_ai_providers WHERE store_id = $1 AND provider = $2",
        [storeId, provider],
      );
      return rows[0] ?? null;
    },
    async getActive(storeId) {
      const { rows } = await db().query(
        "SELECT provider, model, key_ciphertext FROM store_ai_providers WHERE store_id = $1 AND is_active",
        [storeId],
      );
      return rows[0] ?? null;
    },
    async save(storeId, provider, { ciphertext, hint, model }) {
      await db().query(
        `INSERT INTO store_ai_providers (store_id, provider, key_ciphertext, key_hint, model)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (store_id, provider) DO UPDATE
           SET key_ciphertext = EXCLUDED.key_ciphertext, key_hint = EXCLUDED.key_hint, model = EXCLUDED.model`,
        [storeId, provider, ciphertext, hint, model],
      );
    },
    async updateModel(storeId, provider, model) {
      await db().query("UPDATE store_ai_providers SET model = $3 WHERE store_id = $1 AND provider = $2", [storeId, provider, model]);
    },
    async remove(storeId, provider) {
      await db().query("DELETE FROM store_ai_providers WHERE store_id = $1 AND provider = $2", [storeId, provider]);
    },
    /** Deja activo solo este proveedor. Transacción: nunca quedan dos activos ni ninguno por error. */
    async activate(storeId, provider) {
      const client = await db().connect();
      try {
        await client.query("BEGIN");
        await client.query("UPDATE store_ai_providers SET is_active = false WHERE store_id = $1 AND is_active", [storeId]);
        const { rowCount } = await client.query("UPDATE store_ai_providers SET is_active = true WHERE store_id = $1 AND provider = $2", [storeId, provider]);
        if (rowCount !== 1) throw new Error("PROVIDER_NOT_CONFIGURED");
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },
    async deactivateAll(storeId) {
      await db().query("UPDATE store_ai_providers SET is_active = false WHERE store_id = $1", [storeId]);
    },
    // --- Agentes: configuración por agente ---
    async listAgents(storeId) {
      const { rows } = await db().query(
        "SELECT agent, enabled, provider, model, daily_token_limit, monthly_token_limit, updated_at FROM store_ai_agents WHERE store_id = $1",
        [storeId],
      );
      return rows;
    },
    async getAgent(storeId, agent) {
      const { rows } = await db().query(
        "SELECT agent, enabled, provider, model, daily_token_limit, monthly_token_limit FROM store_ai_agents WHERE store_id = $1 AND agent = $2",
        [storeId, agent],
      );
      return rows[0] ?? null;
    },
    /** Guarda la configuración completa del agente (ya combinada y validada). */
    async saveAgent(storeId, agent, cfg) {
      await db().query(
        `INSERT INTO store_ai_agents (store_id, agent, enabled, provider, model, daily_token_limit, monthly_token_limit)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (store_id, agent) DO UPDATE
           SET enabled = EXCLUDED.enabled, provider = EXCLUDED.provider, model = EXCLUDED.model,
               daily_token_limit = EXCLUDED.daily_token_limit, monthly_token_limit = EXCLUDED.monthly_token_limit`,
        [storeId, agent, cfg.enabled, cfg.provider, cfg.model, cfg.dailyTokenLimit, cfg.monthlyTokenLimit],
      );
    },
    // --- Consumo ---
    /** Tokens y llamadas de hoy y del mes por agente, con el día y el mes de la zona horaria de la tienda. */
    async usageTotals(storeId) {
      const { rows } = await db().query(
        `WITH b AS (
           SELECT (date_trunc('day', now() AT TIME ZONE s.timezone) AT TIME ZONE s.timezone) AS day_start,
                  (date_trunc('month', now() AT TIME ZONE s.timezone) AT TIME ZONE s.timezone) AS month_start
           FROM stores s WHERE s.id = $1
         )
         SELECT l.agent,
                COALESCE(SUM(l.total_tokens) FILTER (WHERE l.status = 'ok' AND l.created_at >= b.day_start), 0) AS day_tokens,
                COUNT(*) FILTER (WHERE l.status = 'ok' AND l.created_at >= b.day_start) AS day_calls,
                COALESCE(SUM(l.total_tokens) FILTER (WHERE l.status = 'ok'), 0) AS month_tokens,
                COUNT(*) FILTER (WHERE l.status = 'ok') AS month_calls,
                COUNT(*) FILTER (WHERE l.status = 'error') AS month_errors,
                COUNT(*) FILTER (WHERE l.status IN ('limit', 'disabled')) AS month_blocked
         FROM ai_usage_log l CROSS JOIN b
         WHERE l.store_id = $1 AND l.created_at >= b.month_start
         GROUP BY l.agent`,
        [storeId],
      );
      return rows.map((r) => ({
        agent: r.agent,
        dayTokens: Number(r.day_tokens),
        dayCalls: Number(r.day_calls),
        monthTokens: Number(r.month_tokens),
        monthCalls: Number(r.month_calls),
        monthErrors: Number(r.month_errors),
        monthBlocked: Number(r.month_blocked),
      }));
    },
    async logUsage(storeId, e) {
      await db().query(
        `INSERT INTO ai_usage_log (store_id, agent, kind, provider, model, status, input_tokens, output_tokens, total_tokens, tokens_estimated, duration_ms, error, user_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
        [
          storeId, e.agent, e.kind, e.provider ?? null, e.model ?? null, e.status,
          e.inputTokens ?? 0, e.outputTokens ?? 0, (e.inputTokens ?? 0) + (e.outputTokens ?? 0), Boolean(e.tokensEstimated),
          e.durationMs ?? null, e.error ? String(e.error).slice(0, 300) : null, e.userId ?? null,
        ],
      );
    },
    /** Consumo por día y agente de los últimos `days` días, y las 20 últimas llamadas. */
    async usageReport(storeId, days) {
      const daily = await db().query(
        `SELECT to_char(l.created_at AT TIME ZONE s.timezone, 'YYYY-MM-DD') AS day, l.agent,
                COUNT(*) FILTER (WHERE l.status = 'ok') AS calls,
                COALESCE(SUM(l.total_tokens) FILTER (WHERE l.status = 'ok'), 0) AS tokens,
                COUNT(*) FILTER (WHERE l.status = 'error') AS errors,
                COUNT(*) FILTER (WHERE l.status IN ('limit', 'disabled')) AS blocked
         FROM ai_usage_log l JOIN stores s ON s.id = l.store_id
         WHERE l.store_id = $1 AND l.created_at >= now() - make_interval(days => $2::int)
         GROUP BY 1, 2 ORDER BY 1 DESC, 2`,
        [storeId, days],
      );
      const recent = await db().query(
        `SELECT l.agent, l.kind, l.provider, l.model, l.status, l.total_tokens, l.tokens_estimated, l.duration_ms, l.error, l.created_at,
                COALESCE(u.full_name, u.email) AS user_name
         FROM ai_usage_log l LEFT JOIN users u ON u.id = l.user_id
         WHERE l.store_id = $1 ORDER BY l.id DESC LIMIT 20`,
        [storeId],
      );
      return {
        daily: daily.rows.map((r) => ({ day: r.day, agent: r.agent, calls: Number(r.calls), tokens: Number(r.tokens), errors: Number(r.errors), blocked: Number(r.blocked) })),
        recent: recent.rows.map((r) => ({
          agent: r.agent, kind: r.kind, provider: r.provider, model: r.model, status: r.status,
          tokens: r.total_tokens, estimated: r.tokens_estimated, durationMs: r.duration_ms, error: r.error, at: r.created_at, user: r.user_name,
        })),
      };
    },
  };
}
