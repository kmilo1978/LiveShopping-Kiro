-- Agentes IA: configuración por agente (modelo, interruptor y límites) y registro de consumo.
-- Una fila en store_ai_agents solo existe si la tienda cambió algo; sin fila, el agente usa el proveedor activo, sin límites.
-- ai_usage_log no guarda textos, prompts ni respuestas: solo quién, qué agente, cuántos tokens y cuánto tardó.
CREATE TABLE store_ai_agents (
  store_id            uuid        NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
  agent               text        NOT NULL,
  enabled             boolean     NOT NULL DEFAULT true,
  provider            text,
  model               text,
  daily_token_limit   integer,
  monthly_token_limit integer,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (store_id, agent),
  CONSTRAINT store_ai_agents_agent_valid CHECK (agent IN ('productor', 'vendedor', 'optimizacion', 'editor', 'analista', 'seguimiento')),
  CONSTRAINT store_ai_agents_provider_valid CHECK (provider IS NULL OR provider IN ('openrouter', 'nvidia', 'openai', 'anthropic', 'gemini', 'meta')),
  CONSTRAINT store_ai_agents_model_needs_provider CHECK (model IS NULL OR provider IS NOT NULL),
  CONSTRAINT store_ai_agents_model_not_blank CHECK (model IS NULL OR length(btrim(model)) > 0),
  CONSTRAINT store_ai_agents_daily_range CHECK (daily_token_limit IS NULL OR daily_token_limit BETWEEN 1 AND 1000000000),
  CONSTRAINT store_ai_agents_monthly_range CHECK (monthly_token_limit IS NULL OR monthly_token_limit BETWEEN 1 AND 1000000000),
  CONSTRAINT store_ai_agents_daily_le_monthly CHECK (daily_token_limit IS NULL OR monthly_token_limit IS NULL OR daily_token_limit <= monthly_token_limit)
);
CREATE TRIGGER store_ai_agents_set_updated_at BEFORE UPDATE ON store_ai_agents
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE ai_usage_log (
  id               bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  store_id         uuid        NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
  agent            text        NOT NULL,
  kind             text        NOT NULL,
  provider         text,
  model            text,
  status           text        NOT NULL,
  input_tokens     integer     NOT NULL DEFAULT 0,
  output_tokens    integer     NOT NULL DEFAULT 0,
  total_tokens     integer     NOT NULL DEFAULT 0,
  tokens_estimated boolean     NOT NULL DEFAULT false,
  duration_ms      integer,
  error            text,
  user_id          uuid        REFERENCES users (id) ON DELETE SET NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ai_usage_log_agent_valid CHECK (agent IN ('productor', 'vendedor', 'optimizacion', 'editor', 'analista', 'seguimiento')),
  CONSTRAINT ai_usage_log_status_valid CHECK (status IN ('ok', 'error', 'limit', 'disabled')),
  CONSTRAINT ai_usage_log_tokens_not_negative CHECK (input_tokens >= 0 AND output_tokens >= 0 AND total_tokens >= 0),
  CONSTRAINT ai_usage_log_error_len CHECK (error IS NULL OR length(error) <= 300)
);
CREATE INDEX ai_usage_log_store_agent_time_idx ON ai_usage_log (store_id, agent, created_at DESC);
CREATE INDEX ai_usage_log_store_time_idx ON ai_usage_log (store_id, created_at DESC);
