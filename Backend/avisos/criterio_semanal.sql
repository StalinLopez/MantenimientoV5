-- =====================================================
-- CRITERIO SEMANAL DE AVISOS (PLANIFICACION A CORTO PLAZO)
-- =====================================================
-- Ejecutar en Neon (SQL Editor). Se puede repetir sin perder datos.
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

-- {"documento": "...", "anomalias": 60, "fechaReunion": "AAAA-MM-DD"}
-- Aparte, para que tambien la reciba quien ya habia creado la tabla
ALTER TABLE public.avisos_criterio_semanal
    ADD COLUMN IF NOT EXISTS evidencia jsonb NOT NULL DEFAULT '{}';
