import { describe, expect, it } from 'vitest';
import {
    DisputeStatus,
    ExchangeStatus,
    HelpRequestStatus,
    NotificationType,
    ReportStatus,
    ServiceStatus,
    UserRole,
} from '@prisma/client';
import { openDispute } from '@/app/exchanges/[id]/actions';
import { acceptExchange, cancelExchange, completeExchange } from '@/app/exchanges/actions';
import { resolveDispute } from '@/app/admin/disputes/actions';
import { createReport } from '@/app/reports/actions';
import { resolveReport } from '@/app/admin/reports/actions';
import { requestExchange, toggleServiceStatus } from '@/app/services/[id]/actions';
import { acceptOffer, offerHelp } from '@/app/help-requests/actions';
import { prisma } from '@/lib/prisma';
import { actAs } from '../helpers/session';
import { createHelpRequest, createService, createUser } from '../helpers/factories';
import { balanceOf, expectLedgerBalanced, redirectOf } from '../helpers/assertions';
import { exchangeOf, ledgerTypesOf, outcome, setupExchange } from '../helpers/exchanges';

const errorOf = (target: string) => decodeURIComponent(target.split('?error=')[1] ?? '');

function form(values: Record<string, string>) {
    const fd = new FormData();
    for (const [k, v] of Object.entries(values)) fd.set(k, v);
    return fd;
}

/* ------------------------------------------------------------------ */
/* Disputas                                                            */
/* ------------------------------------------------------------------ */

/** Intercambio aceptado con una disputa abierta por quien lo pidió */
async function disputedExchange(hoursCost = 1.5) {
    const data = await setupExchange({ accept: true, hoursCost });
    const admin = await createUser({ role: UserRole.ADMIN });
    actAs(data.requester);
    expect(
        await redirectOf(openDispute(data.exchangeId, form({ reason: 'La sesión no se llegó a celebrar.' })))
    ).toBe(`/exchanges/${data.exchangeId}?dispute=opened`);
    const dispute = await prisma.dispute.findUniqueOrThrow({ where: { exchangeId: data.exchangeId } });
    actAs(admin);
    return { ...data, admin, dispute };
}

describe('Abrir una disputa', () => {
    it('congela las horas y avisa a la otra parte y a moderación', async () => {
        const { provider, requester, admin, exchangeId, dispute } = await disputedExchange();
        expect(dispute).toMatchObject({ status: DisputeStatus.OPEN, openedById: requester.id });
        expect((await exchangeOf(exchangeId)).status).toBe(ExchangeStatus.DISPUTED);
        expect(await balanceOf(requester.id)).toEqual({ availableHours: 3.5, heldHours: 1.5 });
        for (const userId of [provider.id, admin.id]) {
            expect(
                await prisma.notification.count({ where: { userId, type: NotificationType.EXCHANGE_DISPUTED } })
            ).toBe(1);
        }
        await expectLedgerBalanced();
    });

    it('mientras está en disputa nadie puede pagar, cancelar ni aceptar', async () => {
        const { provider, requester, exchangeId } = await disputedExchange();
        actAs(requester);
        await expect(completeExchange(exchangeId)).rejects.toThrow('No se puede completar este intercambio.');
        await expect(cancelExchange(exchangeId)).rejects.toThrow('No se puede cancelar este intercambio.');
        actAs(provider);
        expect(await redirectOf(acceptExchange(exchangeId))).toBe('/exchanges');
        expect((await exchangeOf(exchangeId)).status).toBe(ExchangeStatus.DISPUTED);
        await expectLedgerBalanced();
    });

    it('exige un motivo de 10 a 1000 caracteres y solo una disputa por intercambio', async () => {
        const { requester, provider, exchangeId } = await setupExchange({ accept: true });
        actAs(requester);
        expect(errorOf(await redirectOf(openDispute(exchangeId, form({ reason: 'Corto' }))))).toBe(
            'El motivo de la disputa debe tener entre 10 y 1000 caracteres.'
        );
        await redirectOf(openDispute(exchangeId, form({ reason: 'No vino a la sesión acordada.' })));
        actAs(provider);
        expect(errorOf(await redirectOf(openDispute(exchangeId, form({ reason: 'Yo también tengo una queja.' }))))).toBe(
            'Este intercambio ya tiene una disputa o no admite incidencias en su estado actual.'
        );
        expect(await prisma.dispute.count()).toBe(1);
    });

    it('otra persona no puede abrirla', async () => {
        const { exchangeId } = await setupExchange({ accept: true });
        actAs(await createUser());
        expect(await redirectOf(openDispute(exchangeId, form({ reason: 'No me corresponde opinar.' })))).toBe('/exchanges');
        expect(await prisma.dispute.count()).toBe(0);
    });
});

describe('Resolver una disputa', () => {
    it('reembolso: las horas vuelven a quien las pagó', async () => {
        const { provider, requester, exchangeId, dispute } = await disputedExchange();
        expect(
            await redirectOf(resolveDispute(dispute.id, form({ resolution: 'RESOLVED_REFUND', resolutionNote: 'Sin pruebas.' })))
        ).toBe('/admin/disputes?resolved=1');
        expect((await exchangeOf(exchangeId)).status).toBe(ExchangeStatus.CANCELLED);
        expect(await balanceOf(requester.id)).toEqual({ availableHours: 5, heldHours: 0 });
        expect(await balanceOf(provider.id)).toEqual({ availableHours: 5, heldHours: 0 });
        expect(await ledgerTypesOf(exchangeId)).toEqual(['ESCROW_HOLD', 'ESCROW_RELEASE']);
        const notice = await prisma.notification.findFirstOrThrow({
            where: { userId: requester.id, type: NotificationType.DISPUTE_RESOLVED },
        });
        expect(notice.body).toBe('Se ha devuelto el 100 % de las horas reservadas al solicitante. Nota: Sin pruebas.');
        await expectLedgerBalanced();
    });

    it('liberación: las horas pasan a quien prestó el servicio', async () => {
        const { provider, requester, exchangeId, dispute } = await disputedExchange();
        await redirectOf(resolveDispute(dispute.id, form({ resolution: 'RESOLVED_RELEASE' })));
        expect((await exchangeOf(exchangeId)).status).toBe(ExchangeStatus.COMPLETED);
        expect(await balanceOf(requester.id)).toEqual({ availableHours: 3.5, heldHours: 0 });
        expect(await balanceOf(provider.id)).toEqual({ availableHours: 6.5, heldHours: 0 });
        expect(await ledgerTypesOf(exchangeId)).toEqual(['ESCROW_HOLD', 'EXPENSE', 'INCOME']);
        await expectLedgerBalanced();
    });

    it('reparto 50/50: mitad para cada parte, sin perder centésimas', async () => {
        const { provider, requester, exchangeId, dispute } = await disputedExchange(1.5);
        await redirectOf(resolveDispute(dispute.id, form({ resolution: 'RESOLVED_SPLIT' })));
        expect((await exchangeOf(exchangeId)).status).toBe(ExchangeStatus.COMPLETED);
        expect(await balanceOf(requester.id)).toEqual({ availableHours: 4.25, heldHours: 0 });
        expect(await balanceOf(provider.id)).toEqual({ availableHours: 5.75, heldHours: 0 });
        expect(await ledgerTypesOf(exchangeId)).toEqual(['ESCROW_HOLD', 'ESCROW_RELEASE', 'EXPENSE', 'INCOME']);
        expect(
            await prisma.notification.count({ where: { userId: provider.id, type: NotificationType.DISPUTE_RESOLVED } })
        ).toBe(1);
        await expectLedgerBalanced();
    });

    it('solo moderación la resuelve y con una resolución válida', async () => {
        const { requester, dispute } = await disputedExchange();
        expect(errorOf(await redirectOf(resolveDispute(dispute.id, form({ resolution: 'OPEN' }))))).toBe(
            'Tipo de resolución no válido.'
        );
        actAs(requester);
        expect(await redirectOf(resolveDispute(dispute.id, form({ resolution: 'RESOLVED_REFUND' })))).toBe('/');
        actAs(null);
        expect(await redirectOf(resolveDispute(dispute.id, form({ resolution: 'RESOLVED_REFUND' })))).toBe('/login');
        expect((await prisma.dispute.findUniqueOrThrow({ where: { id: dispute.id } })).status).toBe(DisputeStatus.OPEN);
    });

    it('resolverla dos veces a la vez solo mueve las horas una vez', async () => {
        for (let i = 0; i < 4; i++) {
            const { provider, dispute, exchangeId } = await disputedExchange(2);
            const results = await Promise.all([
                outcome(resolveDispute(dispute.id, form({ resolution: 'RESOLVED_RELEASE' }))),
                outcome(resolveDispute(dispute.id, form({ resolution: 'RESOLVED_REFUND' }))),
            ]);
            expect(results.filter((r) => r === 'redirect:/admin/disputes?resolved=1')).toHaveLength(1);
            const types = await ledgerTypesOf(exchangeId);
            expect([
                ['ESCROW_HOLD', 'EXPENSE', 'INCOME'],
                ['ESCROW_HOLD', 'ESCROW_RELEASE'],
            ]).toContainEqual(types);
            const expectedProvider = types.includes('INCOME') ? 7 : 5;
            expect((await balanceOf(provider.id)).availableHours).toBe(expectedProvider);
        }
        await expectLedgerBalanced();
    });
});

/* ------------------------------------------------------------------ */
/* Denuncias                                                           */
/* ------------------------------------------------------------------ */

describe('Denunciar contenido', () => {
    it('se denuncia una vez, nunca lo propio, y se avisa a moderación', async () => {
        const author = await createUser();
        const service = await createService(author);
        const admin = await createUser({ role: UserRole.ADMIN });
        const reporter = await createUser();

        actAs(author);
        expect(errorOf(await redirectOf(createReport('service', service.id, form({ reason: 'SPAM' }))))).toBe(
            'No puedes denunciar tu propio contenido.'
        );
        actAs(reporter);
        expect(errorOf(await redirectOf(createReport('service', service.id, form({ reason: 'OTRO_MOTIVO' }))))).toBe(
            'Selecciona un motivo para la denuncia.'
        );
        expect(await redirectOf(createReport('service', service.id, form({ reason: 'SPAM' })))).toBe(
            `/services/${service.id}?reported=1`
        );
        expect(errorOf(await redirectOf(createReport('service', service.id, form({ reason: 'SPAM' }))))).toBe(
            'Ya habías denunciado este contenido. Lo está revisando el equipo de moderación.'
        );
        expect(await prisma.report.count()).toBe(1);
        expect(
            await prisma.notification.count({ where: { userId: admin.id, type: NotificationType.REPORT_CREATED } })
        ).toBe(1);
    });
});

describe('Resolver denuncias', () => {
    async function reportedService(reporters = 2) {
        const author = await createUser();
        const service = await createService(author);
        const admin = await createUser({ role: UserRole.ADMIN });
        const people = [];
        for (let i = 0; i < reporters; i++) {
            const reporter = await createUser();
            actAs(reporter);
            await redirectOf(createReport('service', service.id, form({ reason: 'SPAM' })));
            people.push(reporter);
        }
        const reports = await prisma.report.findMany({ orderBy: { createdAt: 'asc' } });
        actAs(admin);
        return { author, service, admin, reporters: people, reports };
    }

    it('retirar un servicio lo bloquea sin borrarlo y cierra todas sus denuncias', async () => {
        const { author, service, reporters, reports } = await reportedService(2);
        expect(await redirectOf(resolveReport(reports[0].id, form({ decision: 'remove', note: 'Publicidad' })))).toBe(
            '/admin/reports?resolved=1'
        );
        expect((await prisma.service.findUniqueOrThrow({ where: { id: service.id } })).status).toBe(ServiceStatus.BLOCKED);
        expect((await prisma.report.findMany()).map((r) => r.status)).toEqual([
            ReportStatus.ACTION_TAKEN,
            ReportStatus.ACTION_TAKEN,
        ]);
        expect(
            await prisma.notification.count({ where: { userId: author.id, type: NotificationType.CONTENT_REMOVED } })
        ).toBe(1);
        for (const r of reporters) {
            expect(
                await prisma.notification.count({ where: { userId: r.id, type: NotificationType.REPORT_RESOLVED } })
            ).toBe(1);
        }

        // Retirado: nadie puede solicitarlo y su autor no puede reactivarlo
        actAs(reporters[0]);
        expect(await redirectOf(requestExchange(service.id))).toBe(`/services/${service.id}`);
        actAs(author);
        expect(errorOf(await redirectOf(toggleServiceStatus(service.id)))).toBe(
            'Este servicio ha sido retirado por moderación y no se puede reactivar.'
        );
        expect(await prisma.exchange.count()).toBe(0);
    });

    it('desestimar avisa solo a quien denunció y deja el contenido como estaba', async () => {
        const { service, reporters, reports } = await reportedService(2);
        await redirectOf(resolveReport(reports[0].id, form({ decision: 'dismiss' })));
        expect((await prisma.service.findUniqueOrThrow({ where: { id: service.id } })).status).toBe(ServiceStatus.ACTIVE);
        expect((await prisma.report.findMany({ orderBy: { createdAt: 'asc' } })).map((r) => r.status)).toEqual([
            ReportStatus.DISMISSED,
            ReportStatus.OPEN,
        ]);
        expect(
            await prisma.notification.count({ where: { userId: reporters[0].id, type: NotificationType.REPORT_RESOLVED } })
        ).toBe(1);
        expect(errorOf(await redirectOf(resolveReport(reports[0].id, form({ decision: 'remove' }))))).toBe(
            'Esta denuncia ya estaba resuelta.'
        );
    });

    it('una petición con un intercambio en marcha no se retira: se gestiona como disputa', async () => {
        const author = await createUser();
        const request = await createHelpRequest(author);
        const helper = await createUser();
        actAs(helper);
        await redirectOf(offerHelp(request.id, form({ message: 'Te ayudo' })));
        const offer = await prisma.helpOffer.findFirstOrThrow();
        actAs(author);
        await redirectOf(acceptOffer(offer.id));

        const reporter = await createUser();
        actAs(reporter);
        await redirectOf(createReport('helpRequest', request.id, form({ reason: 'SPAM' })));
        const report = await prisma.report.findFirstOrThrow();

        actAs(await createUser({ role: UserRole.ADMIN }));
        expect(errorOf(await redirectOf(resolveReport(report.id, form({ decision: 'remove' }))))).toBe(
            'La petición tiene un intercambio en marcha: no se puede retirar. Si hay un problema entre las partes, debe gestionarse como disputa.'
        );
        expect((await prisma.helpRequest.findUniqueOrThrow({ where: { id: request.id } })).status).toBe(
            HelpRequestStatus.MATCHED
        );
        expect((await prisma.report.findUniqueOrThrow({ where: { id: report.id } })).status).toBe(ReportStatus.OPEN);
    });

    it('solo moderación resuelve denuncias', async () => {
        const { reporters, reports, service } = await reportedService(1);
        actAs(reporters[0]);
        expect(await redirectOf(resolveReport(reports[0].id, form({ decision: 'remove' })))).toBe('/');
        expect((await prisma.service.findUniqueOrThrow({ where: { id: service.id } })).status).toBe(ServiceStatus.ACTIVE);
    });
});
