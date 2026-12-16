/**
 * Sesión simulada de Supabase. La aplicación solo usa auth.getUser() y
 * auth.signOut() del cliente de servidor; lo demás no está disponible.
 */
type SessionUser = { id: string; email: string } | null;

let current: SessionUser = null;

/** Persona conectada en las acciones que se llamen a continuación (null: nadie) */
export function actAs(user: { id: string; email: string } | null): void {
    current = user ? { id: user.id, email: user.email } : null;
}

export const supabaseServerMock = {
    createClient: async () => ({
        auth: {
            getUser: async () => ({ data: { user: current }, error: null }),
            signOut: async () => {
                current = null;
                return { error: null };
            },
        },
    }),
};
