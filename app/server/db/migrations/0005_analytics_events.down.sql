-- Revierte 0005: borra los eventos de analítica guardados en el servidor (los pedidos no se tocan).
DROP TABLE IF EXISTS analytics_events;
