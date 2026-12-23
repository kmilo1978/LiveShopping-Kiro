-- Revierte 0001_base.up.sql (borra estas tablas y sus datos). No toca migrations_meta.
DROP TABLE IF EXISTS audit_logs;
DROP TABLE IF EXISTS sessions;
DROP TABLE IF EXISTS store_members;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS store_policies;
DROP TABLE IF EXISTS store_domains;
DROP TABLE IF EXISTS store_settings;
DROP TABLE IF EXISTS stores;
DROP FUNCTION IF EXISTS set_updated_at();
