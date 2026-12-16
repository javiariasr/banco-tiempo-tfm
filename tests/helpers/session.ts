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

/**
 * La persona se fija al crear el cliente, como pasa con la cookie de cada
 * petición real. Las acciones llaman a createClient() nada más empezar, así
 * que dos acciones lanzadas a la vez con actAs() distintos no se mezclan.
 */
export const supabaseServerMock = {
    createClient: async () => {
        const user = current;
        return {
            auth: {
                getUser: async () => ({ data: { user }, error: null }),
                signOut: async () => {
                    current = null;
                    return { error: null };
                },
            },
        };
    },
};
