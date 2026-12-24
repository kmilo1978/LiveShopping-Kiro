-- Revierte 0003: borra las conexiones de IA guardadas (las claves cifradas se pierden; hay que volver a pegarlas).
DROP TABLE IF EXISTS store_ai_providers;
