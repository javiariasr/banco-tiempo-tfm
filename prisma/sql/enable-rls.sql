-- ChronoShare — Activación de Row Level Security (Hito 3, Bloque 3.6)
--
-- Qué hace:
--   1. Activa RLS en TODAS las tablas del esquema public (incluidas las que se
--      creen en el futuro, si se vuelve a ejecutar).
--   2. Retira a los roles de la API pública de Supabase (anon, authenticated)
--      los privilegios residuales que no necesitan (TRUNCATE, REFERENCES, TRIGGER).
--
-- Qué NO hace:
--   - No borra ni modifica ningún dato.
--   - No toca la tabla "Notification": ya tiene RLS y su política de lectura
--     propia, que usa la campana de notificaciones en tiempo real.
--
-- Por qué no rompe la aplicación:
--   Prisma se conecta como "postgres", propietario de las tablas y con BYPASSRLS,
--   así que RLS no se le aplica. Al no crear políticas para anon/authenticated,
--   la API REST de Supabase queda sin acceso a estas tablas (defensa en profundidad).
--
-- Es idempotente: se puede ejecutar tantas veces como se quiera.
-- Uso:  npx prisma db execute --file prisma/sql/enable-rls.sql --schema prisma/schema.prisma

DO $$
DECLARE
    t record;
BEGIN
    FOR t IN
        SELECT tablename
        FROM pg_tables
        WHERE schemaname = 'public'
          AND tablename <> 'Notification'
          AND tablename NOT LIKE '\_prisma%'
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', t.tablename);
    END LOOP;
END
$$;
