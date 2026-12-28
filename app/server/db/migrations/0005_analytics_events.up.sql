-- Analítica: eventos de la sala pública (visitas, clics, carrito, checkout y compra), guardados en el servidor.
-- Solo inserción. Son señales de comportamiento enviadas por el navegador del comprador (no son de confianza):
-- el dinero y las ventas reales salen siempre de los pedidos, nunca de estos eventos.
-- No guardan nombre ni teléfono del comprador.
CREATE TABLE analytics_events (
  id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  store_id    uuid        NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
  event_id    uuid        NOT NULL,
  session_id  text        NOT NULL,
  type        text        NOT NULL,
  broadcast   text,
  product_id  text,
  product_sku text,
  utm         text,
  value_cop   bigint,
  items       text,
  order_ref   text,
  outcome     text,
  is_demo     boolean     NOT NULL,
  occurred_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT analytics_events_type_valid CHECK (type IN ('view', 'product_click', 'add_to_cart', 'begin_checkout', 'checkout_data', 'purchase')),
  CONSTRAINT analytics_events_outcome_valid CHECK (outcome IS NULL OR outcome IN ('approved', 'pending', 'declined', 'expired')),
  CONSTRAINT analytics_events_value_not_negative CHECK (value_cop IS NULL OR value_cop >= 0),
  CONSTRAINT analytics_events_session_len CHECK (length(session_id) BETWEEN 8 AND 80)
);
-- Evita duplicados cuando el navegador reintenta el mismo evento.
CREATE UNIQUE INDEX analytics_events_dedupe_key ON analytics_events (store_id, event_id);
-- Consultas por tienda, real o demo, y periodo.
CREATE INDEX analytics_events_store_time_idx ON analytics_events (store_id, is_demo, occurred_at DESC);
