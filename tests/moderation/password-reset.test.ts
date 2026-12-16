import { describe, expect, it } from 'vitest';
import { requestPasswordReset } from '@/app/recuperar-contrasena/actions';
import { updatePassword } from '@/app/nueva-contrasena/actions';
import { GET as confirmLink } from '@/app/auth/confirm/route';
import { login } from '@/app/login/actions';
import { RESET_LINK_INVALID } from '@/lib/password-reset';
import { actAs, issueRecoveryToken, passwordOf, registerAuthAccount, resetEmailsRequested, resetRedirectsRequested } from '../helpers/session';
import { createUser } from '../helpers/factories';
import { redirectOf } from '../helpers/assertions';

const errorOf = (target: string) => decodeURIComponent(target.split('error=')[1]?.split('&')[0] ?? '');

function form(values: Record<string, string>) {
    const fd = new FormData();
    for (const [k, v] of Object.entries(values)) fd.set(k, v);
    return fd;
}

/** Cuenta de ChronoShare con su acceso por contraseña en Auth */
async function accountWithPassword(password = 'antigua123', extra: Parameters<typeof createUser>[0] = {}) {
    const user = await createUser(extra);
    registerAuthAccount(user.email, password, user.id);
    return user;
}

const openLink = (token: string, type = 'recovery') =>
    confirmLink(new Request(`http://localhost:3000/auth/confirm?token_hash=${token}&type=${type}`));

describe('Pedir el enlace de recuperación', () => {
    it('lo pide a Supabase para una cuenta activa, sin distinguir mayúsculas', async () => {
        const user = await accountWithPassword();
        expect(await redirectOf(requestPasswordReset(form({ email: `  ${user.email.toUpperCase()} ` })))).toBe(
            '/recuperar-contrasena?enviado=1'
        );
        expect(resetEmailsRequested).toEqual([user.email.toUpperCase()]);
        // El enlace vuelve a la instalación que lo pidió, no a la Site URL de Supabase
        expect(resetRedirectsRequested).toEqual(['http://localhost:3000/auth/confirm']);
    });

    it('responde lo mismo si el correo no tiene cuenta, sin enviar nada', async () => {
        expect(await redirectOf(requestPasswordReset(form({ email: 'nadie@pruebas.test' })))).toBe(
            '/recuperar-contrasena?enviado=1'
        );
        expect(resetEmailsRequested).toEqual([]);
    });

    it('no envía nada a una cuenta borrada', async () => {
        const user = await accountWithPassword('antigua123', { isAnonymized: true });
        expect(await redirectOf(requestPasswordReset(form({ email: user.email })))).toBe('/recuperar-contrasena?enviado=1');
        expect(resetEmailsRequested).toEqual([]);
    });

    it('pide un correo con formato válido', async () => {
        expect(errorOf(await redirectOf(requestPasswordReset(form({ email: 'no es un correo' }))))).toBe(
            'Escribe el correo con el que creaste la cuenta.'
        );
        expect(resetEmailsRequested).toEqual([]);
    });
});

describe('Abrir el enlace del correo', () => {
    it('un enlace válido abre la sesión y lleva a elegir la contraseña; solo sirve una vez', async () => {
        const user = await accountWithPassword();
        const token = issueRecoveryToken(user.email);
        const first = await openLink(token);
        expect(first.headers.get('location')).toBe('http://localhost:3000/nueva-contrasena');

        const second = await openLink(token);
        expect(errorOf(second.headers.get('location')!)).toBe(RESET_LINK_INVALID);
    });

    it('rechaza un enlace falso, incompleto o de otro tipo', async () => {
        const user = await accountWithPassword();
        const token = issueRecoveryToken(user.email);
        for (const response of [
            await openLink('token-inventado'),
            await openLink(token, 'signup'),
            await confirmLink(new Request('http://localhost:3000/auth/confirm')),
        ]) {
            expect(response.headers.get('location')).toBe(
                `http://localhost:3000/recuperar-contrasena?error=${encodeURIComponent(RESET_LINK_INVALID)}`
            );
        }
    });

    it('no deja entrar a una cuenta borrada aunque siga en Auth', async () => {
        const user = await accountWithPassword('antigua123', { isAnonymized: true });
        const response = await openLink(issueRecoveryToken(user.email));
        expect(errorOf(response.headers.get('location')!)).toBe(RESET_LINK_INVALID);
    });
});

describe('Guardar la contraseña nueva', () => {
    async function withRecoverySession() {
        const user = await accountWithPassword('antigua123');
        await openLink(issueRecoveryToken(user.email));
        actAs({ id: user.id, email: user.email });
        return user;
    }

    it('cambia la contraseña, cierra la sesión y la nueva sirve para entrar', async () => {
        const user = await withRecoverySession();
        expect(await redirectOf(updatePassword(form({ password: 'nueva4567', confirmation: 'nueva4567' })))).toBe(
            '/login?notice=contrasena-cambiada'
        );
        expect(passwordOf(user.email)).toBe('nueva4567');

        expect(await redirectOf(login(form({ email: user.email, password: 'nueva4567' })))).toBe('/');
        expect(errorOf(await redirectOf(login(form({ email: user.email, password: 'antigua123' }))))).toBe(
            'Credenciales incorrectas o usuario no encontrado.'
        );
    });

    it('exige al menos 6 caracteres, que coincidan y que sea distinta', async () => {
        const user = await withRecoverySession();
        const attempt = async (password: string, confirmation: string) =>
            errorOf(await redirectOf(updatePassword(form({ password, confirmation }))));
        expect(await attempt('corta', 'corta')).toBe('La contraseña tiene que tener al menos 6 caracteres.');
        expect(await attempt('nueva4567', 'nueva4568')).toBe('Las dos contraseñas no coinciden.');
        expect(await attempt('antigua123', 'antigua123')).toBe('La contraseña nueva tiene que ser distinta de la anterior.');
        expect(passwordOf(user.email)).toBe('antigua123');
    });

    it('sin la sesión del enlace no se puede cambiar', async () => {
        expect(await redirectOf(updatePassword(form({ password: 'nueva4567', confirmation: 'nueva4567' })))).toBe('/login');
    });
});
