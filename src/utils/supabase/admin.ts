import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Cliente de administración de Supabase (Hito 6.4), solo para el servidor.
 *
 * Usa la clave secreta del proyecto (`SUPABASE_SECRET_KEY`, `sb_secret_…`;
 * en el sistema antiguo de claves, la `service_role`, que también se acepta
 * como `SUPABASE_SERVICE_ROLE_KEY`). Salta las reglas de seguridad: nunca debe
 * llegar al navegador (no lleva el prefijo NEXT_PUBLIC_, así que Next no la
 * incluye en el código del cliente).
 * Hoy solo se usa para borrar el usuario de Auth cuando alguien borra su
 * cuenta. Devuelve null si la clave no está configurada.
 */
export function createAdminClient(): SupabaseClient | null {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceKey) return null;

    return createClient(url, serviceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
    });
}
