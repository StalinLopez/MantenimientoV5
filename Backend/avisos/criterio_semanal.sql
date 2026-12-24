-- =====================================================
-- CRITERIO SEMANAL DE AVISOS (PLANIFICACION A CORTO PLAZO)
-- =====================================================
-- Ejecutar UNA sola vez en Neon (SQL Editor).
-- No modifica ni borra ninguna tabla existente.

-- Una fila por semana revisada
CREATE TABLE IF NOT EXISTS public.avisos_criterio_semanal (
    semana         date PRIMARY KEY CHECK (extract(isodow FROM semana) = 1),  -- lunes
    marcas         jsonb       NOT NULL DEFAULT '{}', -- {"informacion": "cumple", ...}
    entrevistas    jsonb       NOT NULL DEFAULT '[]', -- [{"area", "coordinador", "resultado"}]
    observaciones  text        NOT NULL DEFAULT '',
    accion_mejora  text        NOT NULL DEFAULT '',
    revisor        text        NOT NULL DEFAULT '',
    actualizado    timestamptz NOT NULL DEFAULT now()
);
