-- =====================================================
-- TABLA DE USUARIOS DEL PORTAL
-- =====================================================
-- Ejecutar UNA sola vez en Neon (SQL Editor).
-- No modifica ni borra ninguna tabla existente.

-- Una fila por persona que ingresa con Clerk. Las contraseñas no
-- pasan por aquí: las guarda Clerk.
CREATE TABLE IF NOT EXISTS public.usuarios (
    clerk_id        text PRIMARY KEY,                 -- user_... de Clerk
    correo          text        NOT NULL DEFAULT '',
    nombre          text        NOT NULL DEFAULT '',
    primer_ingreso  timestamptz NOT NULL DEFAULT now(),
    ultimo_ingreso  timestamptz NOT NULL DEFAULT now()
);
