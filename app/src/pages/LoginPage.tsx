import { useEffect, useId, useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { AlertCircle, Eye, EyeOff } from "lucide-react";
import { useAuth } from "../data/AuthContext";
import { useStore } from "../data/StoreContext";

export function LoginPage() {
  const { status, login, ensureLoaded } = useAuth();
  const { storeInfo } = useStore();
  const navigate = useNavigate();
  const location = useLocation();
  const emailId = useId();
  const passwordId = useId();
  const errorId = useId();

  useEffect(() => ensureLoaded(), [ensureLoaded]);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Solo se vuelve a rutas internas del panel (evita redirecciones a otros sitios).
  const rawFrom = (location.state as { from?: string } | null)?.from;
  const destination = rawFrom && rawFrom.startsWith("/") && !rawFrom.startsWith("//") && rawFrom !== "/login" ? rawFrom : "/";

  if (status === "authenticated") return <Navigate to={destination} replace />;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    const result = await login(email.trim(), password);
    setSubmitting(false);
    if (result.ok) {
      setPassword("");
      navigate(destination, { replace: true });
    } else {
      setError(result.message);
    }
  }

  const inputClass =
    "w-full min-h-[44px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[15px] text-[#141414] placeholder:text-[#8A8A8A] focus:outline-none focus:border-[#141414] focus:ring-2 focus:ring-[#141414]/15";

  return (
    <div className="min-h-screen bg-[#F6F6F6] flex items-center justify-center px-4 py-10">
      <main className="w-full max-w-[400px]">
        <div className="flex items-center justify-center gap-2.5 mb-6">
          {storeInfo.logo ? (
            <img src={storeInfo.logo} alt="" className="w-9 h-9 rounded-[9px] object-cover border border-[#E3E3E3]" />
          ) : (
            <span aria-hidden="true" className="w-9 h-9 rounded-[9px] bg-[#141414] text-white text-[16px] font-bold inline-flex items-center justify-center">
              {(storeInfo.name || "M").charAt(0).toUpperCase()}
            </span>
          )}
          <span className="text-[17px] font-semibold text-[#141414]">{storeInfo.name}</span>
        </div>

        <form onSubmit={onSubmit} noValidate className="bg-white border border-[#E3E3E3] rounded-[12px] p-6">
          <h1 className="text-[20px] font-semibold text-[#141414]">Iniciar sesión</h1>
          <p className="mt-1 text-[14px] text-[#565656]">Entra al panel para administrar tu tienda.</p>

          <div className="mt-5">
            <label htmlFor={emailId} className="block text-[13px] font-medium text-[#141414] mb-1.5">
              Correo
            </label>
            <input
              id={emailId}
              type="email"
              name="email"
              autoComplete="username"
              inputMode="email"
              autoFocus
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              className={inputClass}
            />
          </div>

          <div className="mt-4">
            <label htmlFor={passwordId} className="block text-[13px] font-medium text-[#141414] mb-1.5">
              Contraseña
            </label>
            <div className="relative">
              <input
                id={passwordId}
                type={showPassword ? "text" : "password"}
                name="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                className={`${inputClass} pr-12`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                aria-pressed={showPassword}
                className="absolute right-0 top-0 h-full w-[44px] inline-flex items-center justify-center text-[#565656] hover:text-[#141414]"
              >
                {showPassword ? <EyeOff className="w-[18px] h-[18px]" aria-hidden="true" /> : <Eye className="w-[18px] h-[18px]" aria-hidden="true" />}
              </button>
            </div>
          </div>

          <div id={errorId} role="alert" aria-live="polite">
            {error && (
              <p className="mt-4 flex items-start gap-2 rounded-[8px] border border-[#141414] bg-[#F6F6F6] px-3 py-2.5 text-[13.5px] text-[#141414]">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || !email.trim() || !password}
            className="mt-5 w-full min-h-[46px] rounded-[8px] bg-[#141414] text-white text-[15px] font-semibold hover:bg-[#2A2A2A] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting ? "Entrando…" : "Entrar"}
          </button>
        </form>

        <p className="mt-4 text-center text-[12.5px] text-[#565656]">
          ¿Olvidaste tu contraseña? Pide al dueño de la tienda que la restablezca.
        </p>
      </main>
    </div>
  );
}
