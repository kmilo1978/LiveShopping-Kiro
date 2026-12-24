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
  };
}
