import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { TransactionType } from '@prisma/client';
import { login, signup } from '@/app/login/actions';
import { acceptWelcome, declineWelcome } from '@/app/bienvenida/actions';
import { prisma } from '@/lib/prisma';
import { PRIVACY_FIELD } from '@/lib/privacy';
import { actAs, registerAuthAccount } from '../helpers/session';
import { createUser } from '../helpers/factories';
import { balanceOf, expectLedgerBalanced, redirectOf } from '../helpers/assertions';
import { outcome } from '../helpers/exchanges';

const errorOf = (target: string) => decodeURIComponent(target.split('error=')[1]?.split('&')[0] ?? '');

function form(values: Record<string, string>) {
    const fd = new FormData();
    for (const [k, v] of Object.entries(values)) fd.set(k, v);
    return fd;
}

const valid = { name: 'Nueva Persona', email: 'nueva@pruebas.test', password: 'secreto123', [PRIVACY_FIELD]: 'on' };

const bonusesOf = (userId: string) =>
    prisma.transaction.findMany({ where: { userId, type: TransactionType.WELCOME_BONUS } });

describe('Alta con correo y contraseña', () => {
    it('crea la cuenta con 5 h de bienvenida anotadas en el libro mayor', async () => {
        expect(await redirectOf(signup(form(valid)))).toBe('/');
        const user = await prisma.user.findUniqueOrThrow({ where: { email: valid.email } });
        expect(user).toMatchObject({ name: 'Nueva Persona', availableHours: 5, heldHours: 0 });
        expect(user.privacyAcceptedAt).not.toBeNull();
        expect((await bonusesOf(user.id)).map((t) => t.amount)).toEqual([5]);
        await expectLedgerBalanced();
    });

    it('guarda la universidad y el centro solo si son coherentes entre sí', async () => {
        const uni = await prisma.university.create({ data: { code: 'U1', name: 'Universidad de Pruebas', acronym: 'UP' } });
        const other = await prisma.university.create({ data: { code: 'U2', name: 'Otra Universidad' } });
        const center = await prisma.campusCenter.create({
            data: { code: 'C1', name: 'Facultad de Ciencias', centerType: 'Facultad', municipality: 'Madrid', province: 'Madrid', universityId: uni.id },
        });

        await redirectOf(signup(form({ ...valid, universityId: uni.id, campusCenterId: center.id })));
        expect(await prisma.user.findUniqueOrThrow({ where: { email: valid.email } })).toMatchObject({
            universityId: uni.id,
            campusCenterId: center.id,
            universityOrArea: 'UP · Facultad de Ciencias',
        });

        // Un centro de otra universidad se ignora
        await redirectOf(signup(form({ ...valid, email: 'otra@pruebas.test', universityId: other.id, campusCenterId: center.id })));
        expect(await prisma.user.findUniqueOrThrow({ where: { email: 'otra@pruebas.test' } })).toMatchObject({
            universityId: other.id,
            campusCenterId: null,
            universityOrArea: 'Otra Universidad',
        });
    });

    it('sin aceptar la privacidad o con datos incompletos no crea nada', async () => {
        const noPrivacy = { ...valid };
        delete (noPrivacy as Record<string, string>)[PRIVACY_FIELD];
        expect(errorOf(await redirectOf(signup(form(noPrivacy))))).toBe(
            'Para crear la cuenta tienes que aceptar la Política de Privacidad y las Condiciones de Uso.'
        );
        expect(errorOf(await redirectOf(signup(form({ ...valid, password: '123' }))))).toBe(
            'Completa nombre, correo y una contraseña de al menos 6 caracteres.'
        );
        expect(await prisma.user.count()).toBe(0);
        expect(await prisma.transaction.count()).toBe(0);
    });

    it('si Auth rechaza el alta no se crea la cuenta ni el bono', async () => {
        registerAuthAccount(valid.email, 'otra-clave');
        expect(errorOf(await redirectOf(signup(form(valid))))).toBe('User already registered');
        expect(await prisma.user.count()).toBe(0);
    });
});

describe('Inicio de sesión', () => {
    it('solo redirige a rutas internas', async () => {
        const user = await createUser();
        registerAuthAccount(user.email, 'secreto123', user.id);
        const attempt = (next: string) => redirectOf(login(form({ email: user.email, password: 'secreto123', next })));
        expect(await attempt('/exchanges')).toBe('/exchanges');
        for (const next of ['//sitio-malicioso.example', '/\\sitio-malicioso.example', 'https://sitio-malicioso.example', '']) {
            expect(await attempt(next)).toBe('/');
        }
    });

    it('con credenciales incorrectas avisa sin decir cuál falla', async () => {
        const user = await createUser();
        registerAuthAccount(user.email, 'secreto123', user.id);
        expect(errorOf(await redirectOf(login(form({ email: user.email, password: 'mala', next: '/profile' }))))).toBe(
            'Credenciales incorrectas o usuario no encontrado.'
        );
    });

    it('una cuenta borrada no puede volver a entrar aunque siga en Auth', async () => {
        const user = await createUser({ isAnonymized: true });
        registerAuthAccount(user.email, 'secreto123', user.id);
        expect(errorOf(await redirectOf(login(form({ email: user.email, password: 'secreto123' }))))).toBe(
            'Credenciales incorrectas o usuario no encontrado.'
        );
    });
});

describe('Primer acceso con Google', () => {
    const googleUser = () => ({
        id: randomUUID(),
        email: 'google@pruebas.test',
        user_metadata: { full_name: 'Persona Google' },
    });

    it('crea la cuenta con el bono al aceptar la privacidad, una sola vez', async () => {
        const auth = googleUser();
        actAs(auth);
        expect(await redirectOf(acceptWelcome(form({ [PRIVACY_FIELD]: 'on' })))).toBe('/profile?welcome=1');
        expect(await prisma.user.findUniqueOrThrow({ where: { id: auth.id } })).toMatchObject({
            name: 'Persona Google',
            email: 'google@pruebas.test',
        });
        expect(await balanceOf(auth.id)).toEqual({ availableHours: 5, heldHours: 0 });

        // Volver a enviar el formulario no da otro bono
        expect(await redirectOf(acceptWelcome(form({ [PRIVACY_FIELD]: 'on' })))).toBe('/');
        expect(await bonusesOf(auth.id)).toHaveLength(1);
        await expectLedgerBalanced();
    });

    it('dos envíos a la vez crean una sola cuenta con un solo bono', async () => {
        const auth = googleUser();
        actAs(auth);
        await Promise.all([
            outcome(acceptWelcome(form({ [PRIVACY_FIELD]: 'on' }))),
            outcome(acceptWelcome(form({ [PRIVACY_FIELD]: 'on' }))),
        ]);
        expect(await prisma.user.count()).toBe(1);
        expect(await bonusesOf(auth.id)).toHaveLength(1);
        await expectLedgerBalanced();
    });

    it('sin aceptar la privacidad no se crea la cuenta', async () => {
        actAs(googleUser());
        expect(errorOf(await redirectOf(acceptWelcome(form({}))))).toBe(
            'Para crear la cuenta tienes que aceptar la Política de Privacidad y las Condiciones de Uso.'
        );
        expect(await prisma.user.count()).toBe(0);
    });

    it('al rechazar se cierra la sesión sin crear nada, y nunca borra una cuenta existente', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        actAs(googleUser());
        expect(await redirectOf(declineWelcome())).toBe('/login?notice=registro-cancelado');
        expect(warn).toHaveBeenCalledTimes(1);
        expect(await prisma.user.count()).toBe(0);

        const existing = await createUser();
        actAs(existing);
        expect(await redirectOf(declineWelcome())).toBe('/login?notice=registro-cancelado');
        expect(warn).toHaveBeenCalledTimes(1);
        warn.mockRestore();
        expect(await prisma.user.findUniqueOrThrow({ where: { id: existing.id } })).toMatchObject({ isAnonymized: false });
    });
});
