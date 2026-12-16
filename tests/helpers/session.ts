import { randomUUID } from 'node:crypto';

/**
 * Sesión simulada de Supabase Auth. Cubre lo que usa el cliente de servidor
 * de la aplicación: getUser, signOut, signUp, signInWithPassword y, para
 * recuperar la contraseña, resetPasswordForEmail, verifyOtp y updateUser. Las altas
 * se guardan solo en memoria; nunca se contacta con Supabase.
 */
type SessionUser = { id: string; email: string; user_metadata?: Record<string, string> } | null;

let current: SessionUser = null;
const accounts = new Map<string, { id: string; password: string }>();
/** Enlaces de recuperación «enviados» (token_hash → cuenta) y correos a los que se pidieron */
const recoveryTokens = new Map<string, { id: string; email: string }>();
export const resetEmailsRequested: string[] = [];
export const resetRedirectsRequested: (string | undefined)[] = [];

/** Persona conectada en las acciones que se llamen a continuación (null: nadie) */
export function actAs(user: { id: string; email: string; user_metadata?: Record<string, string> } | null): void {
    current = user ? { id: user.id, email: user.email, user_metadata: user.user_metadata } : null;
}

/** Cuenta de Auth simulada, para probar el inicio de sesión */
export function registerAuthAccount(email: string, password: string, id: string = randomUUID()): string {
    accounts.set(email, { id, password });
    return id;
}

export function resetAuthAccounts(): void {
    accounts.clear();
    recoveryTokens.clear();
    resetEmailsRequested.length = 0;
    resetRedirectsRequested.length = 0;
}

/** Simula el enlace del correo: devuelve el token_hash que llevaría */
export function issueRecoveryToken(email: string): string {
    const account = accounts.get(email);
    if (!account) throw new Error(`No hay cuenta de Auth simulada para ${email}`);
    const token = randomUUID();
    recoveryTokens.set(token, { id: account.id, email });
    return token;
}

export function passwordOf(email: string): string | undefined {
    return accounts.get(email)?.password;
}

/**
 * La persona se fija al crear el cliente, como pasa con la cookie de cada
 * petición real. Las acciones llaman a createClient() nada más empezar, así
 * que dos acciones lanzadas a la vez con actAs() distintos no se mezclan.
 */
export const supabaseServerMock = {
    createClient: async () => {
        let user = current;
        return {
            auth: {
                getUser: async () => ({ data: { user }, error: null }),
                // Admite { scope }, como el real; aquí siempre se cierra la sesión simulada
                signOut: async () => {
                    current = null;
                    user = null;
                    return { error: null };
                },
                resetPasswordForEmail: async (email: string, options?: { redirectTo?: string }) => {
                    resetEmailsRequested.push(email);
                    resetRedirectsRequested.push(options?.redirectTo);
                    return { data: {}, error: null };
                },
                verifyOtp: async ({ token_hash, type }: { token_hash: string; type: string }) => {
                    const target = recoveryTokens.get(token_hash);
                    if (type !== 'recovery' || !target) {
                        return { data: { user: null }, error: { message: 'Token has expired or is invalid' } };
                    }
                    // Un solo uso, como en Supabase
                    recoveryTokens.delete(token_hash);
                    current = { id: target.id, email: target.email };
                    user = current;
                    return { data: { user: current }, error: null };
                },
                updateUser: async ({ password }: { password: string }) => {
                    if (!user) return { data: { user: null }, error: { message: 'Auth session missing', code: 'session_not_found' } };
                    const account = accounts.get(user.email);
                    if (account?.password === password) {
                        return { data: { user: null }, error: { message: 'Same password', code: 'same_password' } };
                    }
                    if (account) account.password = password;
                    return { data: { user }, error: null };
                },
                signUp: async ({ email, password }: { email: string; password: string }) => {
                    if (accounts.has(email)) {
                        return { data: { user: null }, error: { message: 'User already registered' } };
                    }
                    const id = registerAuthAccount(email, password);
                    current = { id, email };
                    return { data: { user: { id, email } }, error: null };
                },
                signInWithPassword: async ({ email, password }: { email: string; password: string }) => {
                    const account = accounts.get(email);
                    if (!account || account.password !== password) {
                        return { data: { user: null }, error: { message: 'Invalid login credentials' } };
                    }
                    current = { id: account.id, email };
                    return { data: { user: { id: account.id, email } }, error: null };
                },
            },
        };
    },
};
