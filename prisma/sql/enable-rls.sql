-- ChronoShare — Activación de Row Level Security (Hito 3, Bloque 3.6)
--
-- Qué hace:
--   1. Activa RLS en TODAS las tablas del esquema public (incluidas las que se
--      creen en el futuro, si se vuelve a ejecutar).
--   2. Retira a los roles de la API pública de Supabase (anon, authenticated)
--      los privilegios residuales que no necesitan (TRUNCATE, REFERENCES, TRIGGER).
--   3. En "Notification" (Hito 11) deja solo lectura para "authenticated",
--      limitada por política a los avisos propios. Supabase Realtime comprueba
--      ese permiso antes de entregar cada aviso a la campana: sin él descarta
--      los avisos en silencio y la campana solo se actualiza al abrirla.
--
-- Qué NO hace:
--   - No borra ni modifica ningún dato.
--
-- Por qué no rompe la aplicación:
--   Prisma se conecta como "postgres", propietario de las tablas y con BYPASSRLS,
--   así que RLS no se le aplica. Al no crear políticas para anon/authenticated,
--   la API REST de Supabase queda sin acceso a estas tablas (defensa en profundidad).
--   La única excepción es leer los avisos propios, que es lo que ya se envía a
--   cada persona en su campana.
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

-- Avisos: la campana en tiempo real lee solo los de la persona con sesión
ALTER TABLE public."Notification" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."Notification" FROM anon, authenticated;
GRANT SELECT ON TABLE public."Notification" TO authenticated;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'Notification'
          AND policyname = 'Users can view own notifications'
    ) THEN
        CREATE POLICY "Users can view own notifications" ON public."Notification"
            FOR SELECT TO authenticated
            USING ((SELECT auth.uid()::text) = "userId");
    END IF;
END
$$;
