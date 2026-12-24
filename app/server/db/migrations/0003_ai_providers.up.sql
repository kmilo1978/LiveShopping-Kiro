-- Agentes IA: conexiones a proveedores de modelos (OpenRouter, NVIDIA, ChatGPT, Claude, Gemini, Meta).
-- La clave se guarda CIFRADA (AES-256-GCM, ver server/ai/vault.mjs). Nunca se guarda en texto plano ni se devuelve al navegador.
CREATE TABLE store_ai_providers (
  store_id       uuid        NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
  provider       text        NOT NULL,
  key_ciphertext text        NOT NULL,
  key_hint       text        NOT NULL,
  model          text        NOT NULL,
  is_active      boolean     NOT NULL DEFAULT false,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (store_id, provider),
  CONSTRAINT store_ai_providers_provider_valid CHECK (provider IN ('openrouter', 'nvidia', 'openai', 'anthropic', 'gemini', 'meta')),
  CONSTRAINT store_ai_providers_model_not_blank CHECK (length(btrim(model)) > 0),
  CONSTRAINT store_ai_providers_hint_len CHECK (length(key_hint) <= 8)
);
-- Solo un proveedor activo por tienda.
CREATE UNIQUE INDEX store_ai_providers_one_active_key ON store_ai_providers (store_id) WHERE is_active;
CREATE TRIGGER store_ai_providers_set_updated_at BEFORE UPDATE ON store_ai_providers
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
