/**
 * Registra una acción en audit_logs. Nunca guardes contraseñas, tokens ni hashes en `payload`.
 * Si falla el registro se avisa por consola pero no se interrumpe la operación del usuario.
 */
export async function audit(db, { storeId = null, userId = null, action, entityType = null, entityId = null, payload = {}, ip = null }) {
  try {
    await db.query(
      `INSERT INTO audit_logs (store_id, user_id, action, entity_type, entity_id, payload_json, ip)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
      [storeId, userId, action, entityType, entityId, JSON.stringify(payload), ip],
    );
  } catch (err) {
    console.error(`[audit] no se pudo registrar "${action}": ${err.message}`);
  }
}
