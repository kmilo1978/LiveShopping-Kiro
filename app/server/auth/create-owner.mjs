// Crea (o restablece) el dueño de una tienda desde la terminal. La contraseña nunca se escribe en archivos.
//   pnpm auth:create-owner
//   pnpm auth:create-owner -- --email ana@correo.com --name "Ana Pérez" --store essentials-store
//   pnpm auth:create-owner -- --email ana@correo.com --reset-password
// Sin terminal interactiva, la contraseña puede venir de la variable de entorno OWNER_PASSWORD.
import { fileURLToPath } from "node:url";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { z } from "zod";
import { closePool, getPool } from "../db/pool.mjs";
import { audit } from "./audit.mjs";
import { hashPassword, passwordPolicyError } from "./passwords.mjs";
import { deleteUserSessions } from "./sessions.mjs";

const emailSchema = z.string().trim().toLowerCase().email().max(254);

/** Crea la cuenta y la deja como `owner` de la tienda. Si la cuenta existe, exige resetPassword = true. */
export async function createOwner(pool, { email, fullName, password, storeSlug = "essentials-store", resetPassword = false }) {
  const parsedEmail = emailSchema.safeParse(email);
  if (!parsedEmail.success) throw new Error("El correo no es válido.");
  const problem = passwordPolicyError(password);
  if (problem) throw new Error(problem);
  const cleanEmail = parsedEmail.data;
  const passwordHash = await hashPassword(password);

  const client = await pool.connect();
  let result;
  try {
    await client.query("BEGIN");
    const store = await client.query("SELECT id FROM stores WHERE slug = $1", [storeSlug]);
    if (!store.rowCount) throw new Error(`No existe la tienda "${storeSlug}". Ejecuta primero pnpm db:seed.`);
    const storeId = store.rows[0].id;

    const existing = await client.query("SELECT id FROM users WHERE lower(email) = $1 FOR UPDATE", [cleanEmail]);
    let userId;
    let created = false;
    if (existing.rowCount) {
      if (!resetPassword) {
        throw new Error("Ya existe una cuenta con ese correo. Usa --reset-password para cambiar su contraseña.");
      }
      userId = existing.rows[0].id;
      await client.query("UPDATE users SET password_hash = $2, is_active = true WHERE id = $1", [userId, passwordHash]);
      await deleteUserSessions(client, userId); // Las sesiones abiertas dejan de servir.
    } else {
      if (!fullName?.trim()) throw new Error("El nombre es obligatorio para una cuenta nueva.");
      const insert = await client.query(
        "INSERT INTO users (email, password_hash, full_name) VALUES ($1, $2, $3) RETURNING id",
        [cleanEmail, passwordHash, fullName.trim()],
      );
      userId = insert.rows[0].id;
      created = true;
    }
    await client.query(
      `INSERT INTO store_members (store_id, user_id, role) VALUES ($1, $2, 'owner')
       ON CONFLICT (store_id, user_id) DO UPDATE SET role = 'owner'`,
      [storeId, userId],
    );
    await client.query("COMMIT");
    result = { userId, storeId, created };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  await audit(pool, {
    storeId: result.storeId,
    userId: result.userId,
    action: result.created ? "auth.owner_created" : "auth.password_reset",
    entityType: "user",
    entityId: result.userId,
    payload: { via: "cli" },
  });
  return result;
}

// ------------------------------------------------------------------ CLI
function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--reset-password") out.resetPassword = true;
    else if (a === "--email") out.email = argv[++i];
    else if (a === "--name") out.name = argv[++i];
    else if (a === "--store") out.store = argv[++i];
    else if (a !== "--") throw new Error(`Argumento desconocido: ${a}`);
  }
  return out;
}

function readHidden(question) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      reject(new Error("No hay terminal interactiva. Define la variable de entorno OWNER_PASSWORD."));
      return;
    }
    process.stdout.write(question);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding("utf8");
    let value = "";
    const cleanup = () => {
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdin.off("data", onData);
    };
    const onData = (chunk) => {
      for (const c of chunk) {
        if (c === "\r" || c === "\n") {
          cleanup();
          process.stdout.write("\n");
          resolve(value);
          return;
        }
        if (c === "\u0003") {
          cleanup();
          reject(new Error("Cancelado."));
          return;
        }
        if (c === "\u007f" || c === "\b") value = value.slice(0, -1);
        else value += c;
      }
    };
    process.stdin.on("data", onData);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = parseArgs(process.argv.slice(2));
    let { email, name } = args;
    if (!email || (!name && !args.resetPassword)) {
      if (!process.stdin.isTTY) throw new Error("Faltan --email y --name (no hay terminal interactiva para preguntarlos).");
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      email ??= await rl.question("Correo del dueño: ");
      if (!name && !args.resetPassword) name = await rl.question("Nombre completo: ");
      rl.close();
    }
    let password = process.env.OWNER_PASSWORD;
    if (!password) {
      password = await readHidden("Contraseña (mínimo 10 caracteres, no se muestra): ");
      const again = await readHidden("Repite la contraseña: ");
      if (password !== again) throw new Error("Las contraseñas no coinciden.");
    }
    const result = await createOwner(getPool(), {
      email,
      fullName: name,
      password,
      storeSlug: args.store,
      resetPassword: args.resetPassword,
    });
    console.log(result.created ? "Dueño creado. Ya puedes iniciar sesión." : "Contraseña restablecida. Las sesiones anteriores se cerraron.");
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}
