-- Revierte 0002: los textos de los tipos nuevos se eliminan porque la restricción anterior no los admite.
DELETE FROM store_policies WHERE type IN ('data_treatment', 'faq');
ALTER TABLE store_policies DROP CONSTRAINT store_policies_type_valid;
ALTER TABLE store_policies ADD CONSTRAINT store_policies_type_valid CHECK (
  type IN ('terms', 'privacy', 'returns', 'shipping', 'warranty')
);
