-- Módulo 3: Configuración → Políticas tiene 7 textos; la tabla solo aceptaba 5 tipos.
ALTER TABLE store_policies DROP CONSTRAINT store_policies_type_valid;
ALTER TABLE store_policies ADD CONSTRAINT store_policies_type_valid CHECK (
  type IN ('terms', 'privacy', 'data_treatment', 'returns', 'shipping', 'warranty', 'faq')
);
