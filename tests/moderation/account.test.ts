import { describe, expect, it, vi } from 'vitest';
import { HelpOfferStatus, ServiceStatus, UserRole } from '@prisma/client';
import { deleteMyAccount } from '@/app/profile/privacy-actions';
import { issueCertificate } from '@/app/profile/certificate-actions';
import { GET as exportMyData } from '@/app/api/profile/export/route';
import { GET as downloadCertificate } from '@/app/api/certificates/[id]/pdf/route';
import { completeExchange } from '@/app/exchanges/actions';
import { sendMessage } from '@/app/exchanges/[id]/actions';
import { acceptOffer, offerHelp } from '@/app/help-requests/actions';
import { transferHoursToPeer } from '@/app/users/[id]/actions';
import { prisma } from '@/lib/prisma';
import { actAs } from '../helpers/session';
import { createHelpRequest, createUser, createWorkshop } from '../helpers/factories';
import { expectLedgerBalanced, redirectOf } from '../helpers/assertions';
import { setupExchange } from '../helpers/exchanges';

function form(values: Record<string, string>) {
    const fd = new FormData();
    for (const [k, v] of Object.entries(values)) fd.set(k, v);
    return fd;
}

/** `provider` presta un servicio a `requester`, hablan por el chat y se completa */
async function completedWithChat(hoursCost = 1.5) {
    const data = await setupExchange({ accept: true, hoursCost });
    actAs(data.provider);
    await sendMessage(data.exchangeId, form({ content: 'Nos vemos el jueves en la biblioteca.' }));
    actAs(data.requester);
    await completeExchange(data.exchangeId);
    return data;
}

const ledgerOf = (userId: string) =>
    prisma.transaction.findMany({ where: { userId }, select: { id: true, type: true, amount: true }, orderBy: { id: 'asc' } });

describe('Borrar la cuenta', () => {
    it('las pruebas no tienen la clave de administración de Supabase', () => {
        // Sin clave no se crea el cliente que borraría el usuario de Auth
        expect(process.env.SUPABASE_SECRET_KEY).toBe('');
        expect(process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').toBe('');
    });

    it('pide escribir BORRAR para confirmar', async () => {
        const user = await createUser();
        actAs(user);
        expect(await deleteMyAccount({}, form({ confirmation: 'borra' }))).toEqual({
            error: 'Para confirmar, escribe BORRAR en el campo.',
        });
        expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).isAnonymized).toBe(false);
    });

    it('no se borra con actividad en curso ni si es una cuenta de administración', async () => {
        const blocked = 'Tienes actividad en curso. Ciérrala antes de borrar la cuenta.';
        const { provider, requester } = await setupExchange();
        for (const who of [provider, requester]) {
            actAs(who);
            expect(await deleteMyAccount({}, form({ confirmation: 'BORRAR' }))).toEqual({ error: blocked });
        }
        const speaker = await createUser();
        await createWorkshop(speaker);
        const admin = await createUser({ role: UserRole.ADMIN });
        for (const who of [speaker, admin]) {
            actAs(who);
            expect(await deleteMyAccount({}, form({ confirmation: 'BORRAR' }))).toEqual({ error: blocked });
        }
        expect(await prisma.user.count({ where: { isAnonymized: true } })).toBe(0);
    });

    it('anonimiza los datos personales y conserva el libro mayor intacto', async () => {
        const { provider: leaving, requester: other, exchangeId, service } = await completedWithChat();
        const leavingName = leaving.name;

        // Además: un envío de horas, una oferta pendiente y un certificado
        actAs(leaving);
        await transferHoursToPeer(other.id, { errors: {} }, form({ amount: '1', reason: 'Por prestarme los apuntes' }));
        const someoneElse = await createUser();
        const request = await createHelpRequest(someoneElse);
        await redirectOf(offerHelp(request.id, form({ message: 'Mi teléfono es 600 000 000' })));
        await redirectOf(issueCertificate());
        const ledgerBefore = await ledgerOf(leaving.id);

        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        expect(await redirectOf(deleteMyAccount({}, form({ confirmation: 'borrar' })))).toBe('/login?notice=cuenta-borrada');
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('Falta SUPABASE_SECRET_KEY'));
        warn.mockRestore();

        const after = await prisma.user.findUniqueOrThrow({ where: { id: leaving.id } });
        expect(after).toMatchObject({
            name: 'Usuario eliminado',
            email: `eliminado-${leaving.id}@anon.invalid`,
            bio: null,
            isAnonymized: true,
            telegramChatId: null,
            availableHours: leaving.availableHours + 1.5 - 1,
        });

        // Contabilidad: mismos asientos y mismos importes; todo sigue cuadrando
        expect(await ledgerOf(leaving.id)).toEqual(ledgerBefore);
        await expectLedgerBalanced();

        // Textos que escribió
        expect((await prisma.message.findFirstOrThrow({ where: { exchangeId } })).content).toBe(
            '[eliminado por borrado de cuenta]'
        );
        const transfers = await prisma.transaction.findMany({ where: { type: { in: ['PEER_TRANSFER_OUT', 'PEER_TRANSFER_IN'] } } });
        expect(transfers.map((t) => t.description)).toEqual([
            '[eliminado por borrado de cuenta]',
            '[eliminado por borrado de cuenta]',
        ]);
        expect(await prisma.helpOffer.findFirstOrThrow()).toMatchObject({ message: null, status: HelpOfferStatus.WITHDRAWN });
        expect(await prisma.service.findUniqueOrThrow({ where: { id: service.id } })).toMatchObject({
            status: ServiceStatus.PAUSED,
            description: 'Contenido retirado: la cuenta de su autor se ha eliminado.',
        });

        // Sus notificaciones y certificados desaparecen; en los avisos de otras personas ya no sale su nombre
        expect(await prisma.notification.count({ where: { userId: leaving.id } })).toBe(0);
        expect(await prisma.competencyCertificate.count()).toBe(0);
        const othersNotices = await prisma.notification.findMany({ where: { userId: { in: [other.id, someoneElse.id] } } });
        expect(othersNotices.length).toBeGreaterThan(0);
        for (const n of othersNotices) {
            const text = `${n.title} ${n.body}`;
            expect(text).not.toContain(leavingName);
            // Tampoco lo que escribió: el mensaje del chat ni el motivo de la transferencia
            expect(text).not.toContain('Nos vemos el jueves');
            expect(text).not.toContain('Por prestarme los apuntes');
        }
        expect(othersNotices.some((n) => `${n.title} ${n.body}`.includes('Usuario eliminado'))).toBe(true);

        // La sesión se ha cerrado
        expect(await redirectOf(issueCertificate())).toBe('/login');
    });

    it('borrar dos veces no hace nada la segunda', async () => {
        const user = await createUser();
        actAs(user);
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        await redirectOf(deleteMyAccount({}, form({ confirmation: 'BORRAR' })));
        actAs(user);
        expect(await redirectOf(deleteMyAccount({}, form({ confirmation: 'BORRAR' })))).toBe('/login?notice=cuenta-borrada');
        warn.mockRestore();
        expect(await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).toMatchObject({
            name: 'Usuario eliminado',
            availableHours: 5,
        });
        await expectLedgerBalanced();
    });
});

describe('Descargar mis datos', () => {
    it('devuelve solo los datos de quien tiene la sesión, como archivo JSON', async () => {
        const { provider, requester } = await completedWithChat();
        actAs(requester);
        const response = await exportMyData();
        expect(response.status).toBe(200);
        expect(response.headers.get('Content-Type')).toBe('application/json; charset=utf-8');
        expect(response.headers.get('Content-Disposition')).toMatch(/^attachment; filename="chronoshare-mis-datos-\d{4}-\d{2}-\d{2}\.json"$/);
        expect(response.headers.get('Cache-Control')).toBe('private, no-store');

        const text = await response.text();
        const data = JSON.parse(text);
        expect(data.cuenta).toMatchObject({ id: requester.id, correo: requester.email, horasDisponibles: 3.5 });
        expect(data.intercambios).toHaveLength(1);
        expect(data.movimientosDeHoras.map((m: { tipo?: string; type?: string }) => m.tipo ?? m.type)).toHaveLength(3);
        // Ni el correo ni los mensajes de la otra persona
        expect(text).not.toContain(provider.email);
        expect(data.mensajesEnviados).toHaveLength(0);
    });

    it('sin sesión responde 401', async () => {
        const response = await exportMyData();
        expect(response.status).toBe(401);
    });
});

describe('Pasaporte de Competencias', () => {
    it('sin haber ayudado todavía no se puede emitir', async () => {
        const { requester } = await completedWithChat();
        actAs(requester);
        expect(await issueCertificate()).toEqual({
            error: 'Necesitas al menos un intercambio o un taller completado en el que hayas ayudado para emitir el certificado.',
        });
    });

    it('recoge las horas prestadas por categoría y no se duplica si nada cambia', async () => {
        const { provider } = await completedWithChat(1.5);

        // Una ayuda en «Idiomas» desde el tablón
        const asker = await createUser();
        const request = await createHelpRequest(asker, { category: 'Idiomas', hoursOffered: 1 });
        actAs(provider);
        await redirectOf(offerHelp(request.id, form({ message: '' })));
        actAs(asker);
        const exchangeId = (await redirectOf(acceptOffer((await prisma.helpOffer.findFirstOrThrow()).id))).replace('/exchanges/', '');
        await completeExchange(exchangeId);

        actAs(provider);
        const first = await redirectOf(issueCertificate());
        const certificate = await prisma.competencyCertificate.findFirstOrThrow({ where: { userId: provider.id } });
        expect(first).toBe(`/profile?certificado=${certificate.id}&nuevo=1#pasaporte`);
        expect(certificate).toMatchObject({
            snapshotName: provider.name,
            totalHoursProvided: 2.5,
            totalExchangesCount: 2,
            totalWorkshopsCount: 0,
            inPersonVerifiedCount: 0,
            isVerifiedStudent: false,
        });
        expect(certificate.verificationCode).toMatch(/^CS-\d{4}-[A-Z2-9]{8}$/);
        expect(certificate.categoryBreakdown).toEqual([
            { category: 'Académico', hours: 1.5, sessions: 1 },
            { category: 'Idiomas', hours: 1, sessions: 1 },
        ]);

        // Sin cambios: se vuelve a ofrecer el mismo
        expect(await redirectOf(issueCertificate())).toBe(`/profile?certificado=${certificate.id}&nuevo=0#pasaporte`);
        expect(await prisma.competencyCertificate.count()).toBe(1);

        // Con actividad nueva se emite otro y el anterior se conserva
        await prisma.user.update({ where: { id: provider.id }, data: { ratingAvg: 4.5, ratingCount: 2 } });
        expect(await redirectOf(issueCertificate())).toMatch(/&nuevo=1#pasaporte$/);
        expect(await prisma.competencyCertificate.count()).toBe(2);
    });

    it('el PDF solo lo descarga su titular', async () => {
        const { provider, requester } = await completedWithChat();
        actAs(provider);
        await redirectOf(issueCertificate());
        const certificate = await prisma.competencyCertificate.findFirstOrThrow();
        const params = { params: Promise.resolve({ id: certificate.id }) };

        const response = await downloadCertificate(new Request('http://localhost/'), params);
        expect(response.status).toBe(200);
        expect(response.headers.get('Content-Type')).toBe('application/pdf');
        expect(response.headers.get('Content-Disposition')).toBe(
            `attachment; filename="chronoshare-pasaporte-${certificate.verificationCode}.pdf"`
        );
        const bytes = Buffer.from(await response.arrayBuffer());
        expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');

        actAs(requester);
        expect((await downloadCertificate(new Request('http://localhost/'), params)).status).toBe(404);
        actAs(null);
        expect((await downloadCertificate(new Request('http://localhost/'), params)).status).toBe(401);
    });
});
