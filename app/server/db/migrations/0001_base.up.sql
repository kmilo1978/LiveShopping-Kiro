-- Módulo 1 — Base de datos y arquitectura: tablas base (tiendas, usuarios, sesiones, auditoría).
-- Compatible con PostgreSQL 13+ y Supabase (usa gen_random_uuid(), sin extensiones).

-- Mantiene updated_at al día en cada UPDATE.
CREATE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------- stores
CREATE TABLE stores (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  slug         text        NOT NULL,
  name         text        NOT NULL,
  is_demo      boolean     NOT NULL DEFAULT false,
  currency     char(3)     NOT NULL DEFAULT 'COP',
  default_lang text        NOT NULL DEFAULT 'es',
  timezone     text        NOT NULL DEFAULT 'America/Bogota',
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT stores_slug_format CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  CONSTRAINT stores_name_not_blank CHECK (length(btrim(name)) > 0),
  CONSTRAINT stores_currency_format CHECK (currency ~ '^[A-Z]{3}$'),
  CONSTRAINT stores_default_lang_valid CHECK (default_lang IN ('es', 'en', 'pt'))
);
CREATE UNIQUE INDEX stores_slug_key ON stores (slug);
CREATE INDEX stores_is_demo_idx ON stores (is_demo) WHERE is_demo;
CREATE TRIGGER stores_set_updated_at BEFORE UPDATE ON stores
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -------------------------------------------------------- store_settings
CREATE TABLE store_settings (
  store_id        uuid        PRIMARY KEY REFERENCES stores (id) ON DELETE CASCADE,
  branding_json   jsonb       NOT NULL DEFAULT '{}'::jsonb,
  contact_json    jsonb       NOT NULL DEFAULT '{}'::jsonb,
  socials_json    jsonb       NOT NULL DEFAULT '{}'::jsonb,
  tax_info_json   jsonb       NOT NULL DEFAULT '{}'::jsonb,
  commercial_json jsonb       NOT NULL DEFAULT '{}'::jsonb,
  switches_json   jsonb       NOT NULL DEFAULT '{}'::jsonb,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_settings_json_objects CHECK (
    jsonb_typeof(branding_json) = 'object' AND jsonb_typeof(contact_json) = 'object'
    AND jsonb_typeof(socials_json) = 'object' AND jsonb_typeof(tax_info_json) = 'object'
    AND jsonb_typeof(commercial_json) = 'object' AND jsonb_typeof(switches_json) = 'object'
  )
);
CREATE TRIGGER store_settings_set_updated_at BEFORE UPDATE ON store_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- --------------------------------------------------------- store_domains
CREATE TABLE store_domains (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id   uuid        NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
  domain     text        NOT NULL,
  type       text        NOT NULL,
  verified   boolean     NOT NULL DEFAULT false,
  ssl_status text        NOT NULL DEFAULT 'none',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_domains_domain_lowercase CHECK (domain = lower(domain) AND length(domain) BETWEEN 3 AND 253),
  CONSTRAINT store_domains_type_valid CHECK (type IN ('subdomain', 'custom')),
  CONSTRAINT store_domains_ssl_valid CHECK (ssl_status IN ('none', 'pending', 'active', 'failed'))
);
CREATE UNIQUE INDEX store_domains_domain_key ON store_domains (domain);
CREATE INDEX store_domains_store_id_idx ON store_domains (store_id);
CREATE TRIGGER store_domains_set_updated_at BEFORE UPDATE ON store_domains
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -------------------------------------------------------- store_policies
CREATE TABLE store_policies (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id   uuid        NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
  type       text        NOT NULL,
  content_md text        NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_policies_type_valid CHECK (type IN ('terms', 'privacy', 'returns', 'shipping', 'warranty'))
);
CREATE UNIQUE INDEX store_policies_store_type_key ON store_policies (store_id, type);
CREATE TRIGGER store_policies_set_updated_at BEFORE UPDATE ON store_policies
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------- users
CREATE TABLE users (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text        NOT NULL,
  password_hash text        NOT NULL,
  full_name     text        NOT NULL,
  is_active     boolean     NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_email_format CHECK (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  CONSTRAINT users_full_name_not_blank CHECK (length(btrim(full_name)) > 0)
);
-- El correo es único sin distinguir mayúsculas.
CREATE UNIQUE INDEX users_email_key ON users (lower(email));
CREATE TRIGGER users_set_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- --------------------------------------------------------- store_members
CREATE TABLE store_members (
  store_id   uuid        NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
  user_id    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  role       text        NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (store_id, user_id),
  CONSTRAINT store_members_role_valid CHECK (role IN ('owner', 'admin', 'operator', 'viewer'))
);
CREATE INDEX store_members_user_id_idx ON store_members (user_id);

-- -------------------------------------------------------------- sessions
CREATE TABLE sessions (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash text        NOT NULL,
  expires_at timestamptz NOT NULL,
  user_agent text,
  ip         text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX sessions_token_hash_key ON sessions (token_hash);
CREATE INDEX sessions_user_id_idx ON sessions (user_id);
CREATE INDEX sessions_expires_at_idx ON sessions (expires_at);

-- ------------------------------------------------------------ audit_logs
-- Los registros de auditoría sobreviven si se borra la tienda o el usuario (SET NULL).
CREATE TABLE audit_logs (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id     uuid        REFERENCES stores (id) ON DELETE SET NULL,
  user_id      uuid        REFERENCES users (id) ON DELETE SET NULL,
  action       text        NOT NULL,
  entity_type  text,
  entity_id    text,
  payload_json jsonb       NOT NULL DEFAULT '{}'::jsonb,
  ip           text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT audit_logs_action_not_blank CHECK (length(btrim(action)) > 0)
);
CREATE INDEX audit_logs_store_created_idx ON audit_logs (store_id, created_at DESC);
CREATE INDEX audit_logs_user_id_idx ON audit_logs (user_id);
