-- =====================================================
-- TABLAS DEL MODULO WCM PREVENTIVO
-- =====================================================
-- Ejecutar UNA sola vez en Neon (SQL Editor).
-- No modifica ni borra ninguna tabla existente.

-- Una fila por orden elegida en la muestra del mes
CREATE TABLE IF NOT EXISTS public.wcm_revisiones (
    orden          text PRIMARY KEY,
    mes            char(7)     NOT NULL,              -- AAAA-MM
    marcas         jsonb       NOT NULL DEFAULT '{}', -- {"frecuencia": "cumple", ...}
    observaciones  jsonb       NOT NULL DEFAULT '{}', -- {"frecuencia": "texto", ...}
    accion_mejora  text        NOT NULL DEFAULT '',
    revisor        text        NOT NULL DEFAULT '',
    actualizado    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS wcm_revisiones_mes ON public.wcm_revisiones (mes);

-- Fotos y PDA de cada orden
CREATE TABLE IF NOT EXISTS public.wcm_evidencias (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    orden      text        NOT NULL REFERENCES public.wcm_revisiones (orden) ON DELETE CASCADE,
    tipo       text        NOT NULL CHECK (tipo IN ('ANTES', 'DESPUES', 'PDA')),
    nombre     text        NOT NULL,
    mime       text        NOT NULL,
    contenido  bytea       NOT NULL,
    creado     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS wcm_evidencias_orden ON public.wcm_evidencias (orden);

-- Parametros acordados con el staff (una sola fila)
CREATE TABLE IF NOT EXISTS public.wcm_parametros (
    id     integer PRIMARY KEY CHECK (id = 1),
    valor  jsonb NOT NULL
);
