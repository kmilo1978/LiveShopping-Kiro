import { z } from "zod";
import { audit } from "./audit.mjs";
import { HttpError } from "./http.mjs";
import { hashPassword, passwordPolicyError } from "./passwords.mjs";
import { ROLES, canManageRole } from "./roles.mjs";

const uuid = z.string().uuid();

const createSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  fullName: z.string().trim().min(1).max(120),
  role: z.enum(ROLES),
  // Solo se usa si el correo todavía no tiene cuenta.
  password: z.string().max(1000).optional(),
});
const updateSchema = z.object({ role: z.enum(ROLES) });

function parse(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) {
    const detail = result.error.issues.map((i) => `${i.path.join(".") || "valor"}: ${i.message}`).join("; ");
    throw new HttpError(400, "VALIDATION_ERROR", `Datos inválidos (${detail}).`);
  }
  return result.data;
}

const toMember = (row) => ({
  userId: row.user_id,
  email: row.email,
  fullName: row.full_name,
  role: row.role,
  isActive: row.is_active,
  createdAt: row.created_at,
});

const MEMBER_SELECT = `
  SELECT m.user_id, u.email, u.full_name, u.is_active, m.role, m.created_at
    FROM store_members m JOIN users u ON u.id = m.user_id`;

async function inTransaction(pool, fn) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Bloquea las filas de los dueños para que dos peticiones no puedan dejar la tienda sin dueño. */
async function lockOwners(client, storeId) {
  const { rows } = await client.query("SELECT user_id FROM store_members WHERE store_id = $1 AND role = 'owner' FOR UPDATE", [storeId]);
  return rows.length;
}

/**
 * Rol que tiene HOY quien hace la petición (se relee dentro de la transacción: pudo cambiar
 * desde que se leyó la sesión). Devuelve null si ya no pertenece a la tienda.
 */
async function currentActorRole(client, ctx) {
  const { rows } = await client.query("SELECT role FROM store_members WHERE store_id = $1 AND user_id = $2", [ctx.storeId, ctx.user.id]);
  return rows[0]?.role ?? null;
}
export async function listMembers(pool, ctx) {
  const { rows } = await pool.query(`${MEMBER_SELECT} WHERE m.store_id = $1 ORDER BY m.created_at, u.email`, [ctx.storeId]);
  return rows.map(toMember);
}

export async function addMember(pool, ctx, body) {
  const input = parse(createSchema, body);
  if (!canManageRole(ctx.role, input.role)) {
    throw new HttpError(403, "FORBIDDEN_ROLE", "Tu rol no permite asignar ese rol.");
  }
  const existing = await pool.query("SELECT id FROM users WHERE lower(email) = $1", [input.email]);
  let passwordHash = null;
  if (!existing.rowCount) {
    const problem = passwordPolicyError(input.password);
    if (problem) throw new HttpError(400, "WEAK_PASSWORD", problem);
    passwordHash = await hashPassword(input.password);
  }

  const member = await inTransaction(pool, async (client) => {
    // Se vuelve a comprobar con el rol de hoy: pudo cambiar desde que se leyó la sesión.
    if (!canManageRole(await currentActorRole(client, ctx), input.role)) {
      throw new HttpError(403, "FORBIDDEN_ROLE", "Tu rol no permite asignar ese rol.");
    }
    let userId = existing.rows[0]?.id;
    if (!userId) {
      const created = await client.query(
        "INSERT INTO users (email, password_hash, full_name) VALUES ($1, $2, $3) RETURNING id",
        [input.email, passwordHash, input.fullName],
      );
      userId = created.rows[0].id;
    }
    try {
      await client.query("INSERT INTO store_members (store_id, user_id, role) VALUES ($1, $2, $3)", [ctx.storeId, userId, input.role]);
    } catch (err) {
      if (err.code === "23505") throw new HttpError(409, "ALREADY_MEMBER", "Esa persona ya es parte del equipo de la tienda.");
      throw err;
    }
    const { rows } = await client.query(`${MEMBER_SELECT} WHERE m.store_id = $1 AND m.user_id = $2`, [ctx.storeId, userId]);
    return rows[0];
  });

  await audit(pool, {
    storeId: ctx.storeId,
    userId: ctx.user.id,
    action: "member.added",
    entityType: "user",
    entityId: member.user_id,
    payload: { email: member.email, role: member.role, newAccount: !existing.rowCount },
    ip: ctx.ip,
  });
  return toMember(member);
}

export async function updateMember(pool, ctx, targetId, body) {
  if (!uuid.safeParse(targetId).success) throw new HttpError(400, "VALIDATION_ERROR", "Identificador de miembro inválido.");
  const { role: newRole } = parse(updateSchema, body);
  if (targetId === ctx.user.id) throw new HttpError(400, "CANNOT_CHANGE_SELF", "No puedes cambiar tu propio rol.");

  const updated = await inTransaction(pool, async (client) => {
    const owners = await lockOwners(client, ctx.storeId);
    const actorRole = await currentActorRole(client, ctx);
    const current = await client.query("SELECT role FROM store_members WHERE store_id = $1 AND user_id = $2 FOR UPDATE", [ctx.storeId, targetId]);
    if (!current.rowCount) throw new HttpError(404, "MEMBER_NOT_FOUND", "Ese miembro no existe en esta tienda.");
    const oldRole = current.rows[0].role;
    if (!canManageRole(actorRole, oldRole) || !canManageRole(actorRole, newRole)) {
      throw new HttpError(403, "FORBIDDEN_ROLE", "Tu rol no permite hacer este cambio.");
    }
    if (oldRole === "owner" && newRole !== "owner" && owners <= 1) {
      throw new HttpError(409, "LAST_OWNER", "La tienda debe tener al menos un dueño.");
    }
    await client.query("UPDATE store_members SET role = $3 WHERE store_id = $1 AND user_id = $2", [ctx.storeId, targetId, newRole]);
    const { rows } = await client.query(`${MEMBER_SELECT} WHERE m.store_id = $1 AND m.user_id = $2`, [ctx.storeId, targetId]);
    return { member: rows[0], oldRole };
  });

  await audit(pool, {
    storeId: ctx.storeId,
    userId: ctx.user.id,
    action: "member.role_changed",
    entityType: "user",
    entityId: targetId,
    payload: { from: updated.oldRole, to: newRole },
    ip: ctx.ip,
  });
  return toMember(updated.member);
}

export async function removeMember(pool, ctx, targetId) {
  if (!uuid.safeParse(targetId).success) throw new HttpError(400, "VALIDATION_ERROR", "Identificador de miembro inválido.");
  if (targetId === ctx.user.id) throw new HttpError(400, "CANNOT_REMOVE_SELF", "No puedes quitarte a ti mismo del equipo.");

  const removed = await inTransaction(pool, async (client) => {
    const owners = await lockOwners(client, ctx.storeId);
    const actorRole = await currentActorRole(client, ctx);
    const current = await client.query("SELECT role FROM store_members WHERE store_id = $1 AND user_id = $2 FOR UPDATE", [ctx.storeId, targetId]);
    if (!current.rowCount) throw new HttpError(404, "MEMBER_NOT_FOUND", "Ese miembro no existe en esta tienda.");
    const role = current.rows[0].role;
    if (!canManageRole(actorRole, role)) throw new HttpError(403, "FORBIDDEN_ROLE", "Tu rol no permite quitar a este miembro.");
    if (role === "owner" && owners <= 1) throw new HttpError(409, "LAST_OWNER", "La tienda debe tener al menos un dueño.");
    await client.query("DELETE FROM store_members WHERE store_id = $1 AND user_id = $2", [ctx.storeId, targetId]);
    return role;
  });

  // El acceso se corta en el acto: los permisos se leen de store_members en cada petición.
  await audit(pool, {
    storeId: ctx.storeId,
    userId: ctx.user.id,
    action: "member.removed",
    entityType: "user",
    entityId: targetId,
    payload: { role: removed },
    ip: ctx.ip,
  });
}
