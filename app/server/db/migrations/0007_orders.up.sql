-- Módulo 14 (primera parte): pedidos reales en base de datos.
--
-- Antes de esta migración el pedido se guardaba en el localStorage del navegador del comprador,
-- así que el vendedor nunca lo veía. Aquí vive el pedido de verdad, una sola vez, para todos.
--
-- Reglas que la tabla hace cumplir:
--   - El dinero lo calcula el servidor desde `products`. Ninguna cifra llega del navegador.
--   - Sin autorización de datos personales (Ley 1581 de 2012) no se puede crear un pedido.
--   - Los datos del comprador viven solo aquí, nunca en la analítica ni en los agentes de IA.
--   - Los productos quedan copiados en `order_items`: si mañana se borra un producto o cambia su
--     precio, el pedido conserva lo que la persona compró y lo que pagó.

CREATE TABLE orders (
  store_id          uuid        NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
  id                uuid        NOT NULL DEFAULT gen_random_uuid(),
  -- Número visible del pedido, consecutivo por tienda. El panel lo muestra como "#1043".
  reference_number  integer     NOT NULL,
  -- Identificador que genera el navegador. Si la persona pulsa dos veces, el mismo valor llega
  -- dos veces y el pedido no se duplica.
  client_ref        uuid        NOT NULL,
  broadcast         text,

  -- Comprador (datos personales).
  buyer_name        text        NOT NULL,
  buyer_phone       text        NOT NULL,
  buyer_email       text,

  -- Entrega.
  delivery_method   text        NOT NULL DEFAULT 'envio',
  dept              text,
  city              text,
  address           text,
  address_extra     text,
  neighborhood      text,
  notes             text,

  -- Dinero, en pesos enteros. Todo calculado por el servidor.
  subtotal_cop      integer     NOT NULL,
  discount_cop      integer     NOT NULL DEFAULT 0,
  shipping_cop      integer     NOT NULL DEFAULT 0,
  total_cop         integer     NOT NULL,
  coupon_code       text,
  coupon_percent    integer,

  payment_method    text        NOT NULL DEFAULT 'Pendiente de pago',
  payment_status    text        NOT NULL DEFAULT 'Pendiente',
  pickup_status     text        NOT NULL DEFAULT 'Por entregar',
  -- Momento en que el pago quedó aprobado (sirve para las ventas del periodo).
  paid_at           timestamptz,
  -- true cuando ya se descontaron las unidades del inventario. Evita descontar dos veces.
  stock_consumed    boolean     NOT NULL DEFAULT false,

  -- Atribución de la visita. `session_id` enlaza con analytics_events sin guardar datos personales allí.
  utm               text,
  session_id        text,

  -- Autorización de tratamiento de datos (Ley 1581 de 2012). Es la prueba de que la persona aceptó.
  consent_accepted  boolean     NOT NULL,
  consent_version   text        NOT NULL,
  consent_text      text        NOT NULL,
  consent_at        timestamptz NOT NULL,
  consent_ip        text,

  -- Lo decide la tienda, nunca el navegador. Un pedido demo jamás entra en las cifras reales.
  is_demo           boolean     NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),

  PRIMARY KEY (store_id, id),
  CONSTRAINT orders_reference_positive CHECK (reference_number > 0),
  CONSTRAINT orders_buyer_name_not_blank CHECK (length(btrim(buyer_name)) > 0),
  CONSTRAINT orders_buyer_phone_not_blank CHECK (length(btrim(buyer_phone)) > 0),
  CONSTRAINT orders_delivery_valid CHECK (delivery_method IN ('envio', 'recogida')),
  CONSTRAINT orders_payment_status_valid CHECK (payment_status IN ('Pendiente', 'Aprobado', 'Rechazado')),
  CONSTRAINT orders_pickup_status_valid CHECK (pickup_status IN ('Por entregar', 'Entregado', 'Cancelado')),
  CONSTRAINT orders_subtotal_nonneg CHECK (subtotal_cop >= 0),
  CONSTRAINT orders_discount_range CHECK (discount_cop >= 0 AND discount_cop <= subtotal_cop),
  CONSTRAINT orders_shipping_nonneg CHECK (shipping_cop >= 0),
  CONSTRAINT orders_total_matches CHECK (total_cop = subtotal_cop - discount_cop + shipping_cop),
  CONSTRAINT orders_coupon_percent_range CHECK (coupon_percent IS NULL OR (coupon_percent BETWEEN 1 AND 100)),
  -- Un envío necesita a dónde llegar. Recoger en tienda no.
  CONSTRAINT orders_shipping_address_required CHECK (
    delivery_method <> 'envio'
    OR (length(btrim(COALESCE(dept, ''))) > 0 AND length(btrim(COALESCE(city, ''))) > 0 AND length(btrim(COALESCE(address, ''))) > 0)
  ),
  -- Sin autorización no hay pedido: la base de datos no acepta lo contrario.
  CONSTRAINT orders_consent_required CHECK (consent_accepted),
  CONSTRAINT orders_paid_at_matches CHECK ((payment_status = 'Aprobado') = (paid_at IS NOT NULL))
);

-- El número del pedido no se repite dentro de una tienda, aunque dos compras lleguen en el mismo instante.
CREATE UNIQUE INDEX orders_store_reference_key ON orders (store_id, reference_number);
-- Un reintento del navegador no crea un segundo pedido.
CREATE UNIQUE INDEX orders_store_client_ref_key ON orders (store_id, client_ref);
-- Listado del panel: por tienda, separando demo de real, del más reciente al más antiguo.
CREATE INDEX orders_store_created_idx ON orders (store_id, is_demo, created_at DESC);
CREATE INDEX orders_store_payment_status_idx ON orders (store_id, payment_status);

CREATE TRIGGER orders_set_updated_at BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Copia de lo comprado. No apunta a `products` con llave foránea a propósito: un producto se puede
-- borrar del catálogo y el pedido tiene que seguir contando lo que la persona compró y pagó.
CREATE TABLE order_items (
  store_id       uuid    NOT NULL,
  order_id       uuid    NOT NULL,
  position       integer NOT NULL,
  product_id     text,
  sku            text    NOT NULL,
  name           text    NOT NULL,
  size           text    NOT NULL,
  color          text,
  unit_price_cop integer NOT NULL,
  qty            integer NOT NULL,
  line_total_cop integer NOT NULL,
  PRIMARY KEY (store_id, order_id, position),
  CONSTRAINT order_items_order_fk FOREIGN KEY (store_id, order_id) REFERENCES orders (store_id, id) ON DELETE CASCADE,
  CONSTRAINT order_items_qty_positive CHECK (qty > 0 AND qty <= 1000),
  CONSTRAINT order_items_price_nonneg CHECK (unit_price_cop >= 0),
  CONSTRAINT order_items_line_total_matches CHECK (line_total_cop = unit_price_cop * qty),
  CONSTRAINT order_items_sku_not_blank CHECK (length(btrim(sku)) > 0),
  CONSTRAINT order_items_name_not_blank CHECK (length(btrim(name)) > 0),
  CONSTRAINT order_items_size_not_blank CHECK (length(btrim(size)) > 0)
);
CREATE INDEX order_items_product_idx ON order_items (store_id, product_id);
