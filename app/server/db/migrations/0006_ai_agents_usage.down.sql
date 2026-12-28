-- Revierte 0006: borra la configuración por agente y el registro de consumo. Las conexiones a proveedores no se tocan.
DROP TABLE IF EXISTS ai_usage_log;
DROP TABLE IF EXISTS store_ai_agents;
