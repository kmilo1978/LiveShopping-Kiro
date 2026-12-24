-- Módulo 4: productos, variantes (tallas con unidades), galería e reservas de inventario.
-- Cada tabla filtra por store_id. El SKU es único por tienda sin distinguir mayúsculas.

CREATE TABLE products (
  store_id           uuid        NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
  id                 text        NOT NULL,
  sku                text        NOT NULL,
  name               text        NOT NULL,
  category           text,
  product_type       text        NOT NULL DEFAULT 'Físico',
  status             text        NOT NULL DEFAULT 'Activo',
  price_cop          integer     NOT NULL,
  compare_at_cop     integer,
  cost_cop           integer,
  description        text        NOT NULL DEFAULT '',
  image_url          text        NOT NULL DEFAULT '',
  cta_url            text        NOT NULL DEFAULT '',
  colors             jsonb       NOT NULL DEFAULT '[]'::jsonb,
  color_images       jsonb       NOT NULL DEFAULT '{}'::jsonb,
  carousel_interval_sec integer  NOT NULL DEFAULT 3,
  cue_start_sec      integer     NOT NULL DEFAULT 0,
  cue_end_sec        integer     NOT NULL DEFAULT 0,
  track_inventory    boolean     NOT NULL DEFAULT true,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (store_id, id),
  CONSTRAINT products_name_not_blank CHECK (length(btrim(name)) > 0),
  CONSTRAINT products_sku_not_blank CHECK (length(btrim(sku)) > 0),
  CONSTRAINT products_price_nonneg CHECK (price_cop >= 0),
  CONSTRAINT products_compare_nonneg CHECK (compare_at_cop IS NULL OR compare_at_cop >= 0),
  CONSTRAINT products_cost_nonneg CHECK (cost_cop IS NULL OR cost_cop >= 0),
  CONSTRAINT products_category_valid CHECK (category IS NULL OR category IN ('Hombre', 'Mujer', 'Niño', 'Niña', 'Unisex')),
  CONSTRAINT products_type_valid CHECK (product_type IN ('Físico', 'Digital', 'Servicio', 'Curso')),
  CONSTRAINT products_status_valid CHECK (status IN ('Activo', 'Borrador', 'Archivado')),
  CONSTRAINT products_carousel_range CHECK (carousel_interval_sec BETWEEN 1 AND 30),
  CONSTRAINT products_colors_array CHECK (jsonb_typeof(colors) = 'array'),
  CONSTRAINT products_color_images_object CHECK (jsonb_typeof(color_images) = 'object')
);
CREATE UNIQUE INDEX products_store_sku_key ON products (store_id, lower(sku));
CREATE INDEX products_store_status_idx ON products (store_id, status);
CREATE TRIGGER products_set_updated_at BEFORE UPDATE ON products
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE product_variants (
  store_id    uuid    NOT NULL,
  product_id  text    NOT NULL,
  size        text    NOT NULL,
  stock       integer NOT NULL DEFAULT 0,
  position    integer NOT NULL DEFAULT 0,
  PRIMARY KEY (store_id, product_id, size),
  CONSTRAINT product_variants_product_fk FOREIGN KEY (store_id, product_id) REFERENCES products (store_id, id) ON DELETE CASCADE,
  CONSTRAINT product_variants_stock_nonneg CHECK (stock >= 0),
  CONSTRAINT product_variants_size_not_blank CHECK (length(btrim(size)) > 0)
);

CREATE TABLE product_images (
  store_id    uuid    NOT NULL,
  product_id  text    NOT NULL,
  position    integer NOT NULL,
  url         text    NOT NULL,
  PRIMARY KEY (store_id, product_id, position),
  CONSTRAINT product_images_product_fk FOREIGN KEY (store_id, product_id) REFERENCES products (store_id, id) ON DELETE CASCADE,
  CONSTRAINT product_images_position_range CHECK (position BETWEEN 0 AND 4),
  CONSTRAINT product_images_url_not_blank CHECK (length(btrim(url)) > 0)
);

-- Reservas de unidades mientras una persona paga (las usa el Módulo 11). Una reserva vencida se libera.
CREATE TABLE inventory_reservations (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id     uuid        NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
  product_id   text        NOT NULL,
  size         text        NOT NULL,
  quantity     integer     NOT NULL,
  order_ref    text,
  status       text        NOT NULL DEFAULT 'active',
  expires_at   timestamptz NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT inventory_reservations_qty_positive CHECK (quantity > 0),
  CONSTRAINT inventory_reservations_status_valid CHECK (status IN ('active', 'released', 'consumed')),
  CONSTRAINT inventory_reservations_product_fk FOREIGN KEY (store_id, product_id) REFERENCES products (store_id, id) ON DELETE CASCADE
);
CREATE INDEX inventory_reservations_active_idx ON inventory_reservations (store_id, product_id, status);
