import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

export type Role = "owner" | "admin" | "operator" | "viewer";

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
}

export interface Membership {
  storeId: string;
  storeSlug: string;
  storeName: string;
  isDemo: boolean;
  role: Role;
}

/** loading: consultando · authenticated: con sesión · anonymous: sin sesión · unavailable: no hay conexión con el servidor */
export type AuthStatus = "loading" | "authenticated" | "anonymous" | "unavailable";

export type LoginResult = { ok: true } | { ok: false; message: string };

interface AuthState {
  status: AuthStatus;
  user: AuthUser | null;
  membership: Membership | null;
  login: (email: string, password: string) => Promise<LoginResult>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  /** Consulta la sesión una sola vez. Las pantallas del panel la llaman al montarse; la sala pública no. */
  ensureLoaded: () => void;
}

interface SessionPayload {
  user: AuthUser;
  memberships: Membership[];
  activeStoreId: string;
}

const AuthContext = createContext<AuthState | null>(null);

const NETWORK_MESSAGE = "No se pudo conectar con el servidor. Revisa que esté encendido e inténtalo de nuevo.";

async function readJson(res: Response): Promise<Record<string, unknown>> {
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [membership, setMembership] = useState<Membership | null>(null);

  const applySession = useCallback((payload: SessionPayload) => {
    setUser(payload.user);
    setMembership(payload.memberships.find((m) => m.storeId === payload.activeStoreId) ?? payload.memberships[0] ?? null);
    setStatus("authenticated");
  }, []);

  const clearSession = useCallback(() => {
    setUser(null);
    setMembership(null);
    setStatus("anonymous");
  }, []);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { credentials: "same-origin" });
      if (res.ok) {
        applySession((await res.json()) as SessionPayload);
      } else if (res.status === 401 || res.status === 403) {
        clearSession();
      } else {
        setStatus("unavailable");
      }
    } catch {
      setStatus("unavailable");
    }
  }, [applySession, clearSession]);

  const started = useRef(false);
  const ensureLoaded = useCallback(() => {
    if (started.current) return;
    started.current = true;
    void refresh();
  }, [refresh]);

  const login = useCallback(
    async (email: string, password: string): Promise<LoginResult> => {
      try {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        const body = await readJson(res);
        if (res.ok) {
          applySession(body as unknown as SessionPayload);
          return { ok: true };
        }
        if (res.status >= 500) {
          return { ok: false, message: typeof body.message === "string" ? body.message : NETWORK_MESSAGE };
        }
        return { ok: false, message: typeof body.message === "string" ? body.message : "No se pudo iniciar sesión." };
      } catch {
        return { ok: false, message: NETWORK_MESSAGE };
      }
    },
    [applySession],
  );

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: "{}" });
    } catch {
      // Sin conexión: se cierra la sesión en pantalla; la cookie vence sola en el servidor.
    }
    clearSession();
  }, [clearSession]);

  const value = useMemo(
    () => ({ status, user, membership, login, logout, refresh, ensureLoaded }),
    [status, user, membership, login, logout, refresh, ensureLoaded],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  return ctx;
}
