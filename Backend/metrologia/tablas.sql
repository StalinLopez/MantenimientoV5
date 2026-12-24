-- =====================================================
-- TABLAS DEL MODULO METROLOGIA
-- =====================================================
-- Ejecutar UNA sola vez en Neon (SQL Editor).
-- No modifica ni borra ninguna tabla existente.

-- Datos fijos del instrumento: sirven para todas sus ordenes
CREATE TABLE IF NOT EXISTS public.metrologia_instrumentos (
    clave        text PRIMARY KEY,                 -- plan|equipo de SAP
    servicio     text        NOT NULL DEFAULT '',  -- elegido a mano; vacio = sale del texto de SAP
    calibracion  text        NOT NULL DEFAULT '',  -- INTERNA, EXTERNA
    patron       boolean     NOT NULL DEFAULT false,
    proveedor    text        NOT NULL DEFAULT '',
    actualizado  timestamptz NOT NULL DEFAULT now()
);

-- Una fila por orden de calibracion con datos llenados en el portal
CREATE TABLE IF NOT EXISTS public.metrologia_revisiones (
    orden         text PRIMARY KEY,
    enviado       date,                            -- solo calibracion externa
    retornado     date,
    observacion   text        NOT NULL DEFAULT '',
    validado_por  text        NOT NULL DEFAULT '',
    validado_rol  text        NOT NULL DEFAULT '', -- CALIDAD, METROLOGO
    validado_el   timestamptz,
    actualizado   timestamptz NOT NULL DEFAULT now()
);

-- Certificados y fotos de etiquetas de cada orden
CREATE TABLE IF NOT EXISTS public.metrologia_certificados (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    orden      text        NOT NULL REFERENCES public.metrologia_revisiones (orden) ON DELETE CASCADE,
    nombre     text        NOT NULL,
    mime       text        NOT NULL,
    contenido  bytea       NOT NULL,
    creado     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS metrologia_certificados_orden ON public.metrologia_certificados (orden);
