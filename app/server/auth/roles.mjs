export const ROLES = ["owner", "admin", "operator", "viewer"];

const RANK = { viewer: 1, operator: 2, admin: 3, owner: 4 };

export const hasRole = (role, minRole) => (RANK[role] ?? 0) >= RANK[minRole];

/**
 * Quién puede gestionar a quién (miembros del equipo):
 * - owner: cualquier rol.
 * - admin: solo operator y viewer.
 * - operator y viewer: nadie.
 * Se evalúa tanto sobre el rol actual del miembro como sobre el rol nuevo.
 */
export function canManageRole(actorRole, targetRole) {
  if (actorRole === "owner") return true;
  if (actorRole === "admin") return targetRole === "operator" || targetRole === "viewer";
  return false;
}
