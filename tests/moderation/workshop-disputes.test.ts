import { describe, expect, it } from 'vitest';
import { DisputeStatus, TransactionType, UserRole } from '@prisma/client';
import { bookWorkshop } from '@/app/workshops/actions';
import { openDispute } from '@/app/exchanges/[id]/actions';
import { resolveDispute } from '@/app/admin/disputes/actions';
import { getCommunityFundBalance } from '@/lib/workshops';
import { prisma } from '@/lib/prisma';
import { actAs } from '../helpers/session';
import { createUser, createWorkshop } from '../helpers/factories';
import { balanceOf, expectLedgerBalanced, redirectOf } from '../helpers/assertions';

/**
 * Hito 11.6: si moderación da la razón al ponente en la disputa de una plaza
 * de taller, el pago se reparte con el Fondo Comunitario igual que al
 * confirmar la asistencia. Antes el ponente cobraba la plaza entera.
 */
function form(values: Record<string, string>) {
    const fd = new FormData();
    for (const [k, v] of Object.entries(values)) fd.set(k, v);
    return fd;
}

/** Taller de 1 h con `bookings` plazas; la primera persona abre una disputa y el taller empieza */
async function disputedBooking(bookings: number) {
    const provider = await createUser({ hours: 0 });
    const workshop = await createWorkshop(provider, { durationHours: 1, maxParticipants: 30 });
    const attendees = [];
    for (let i = 0; i < bookings; i++) {
        const attendee = await createUser();
        actAs(attendee);
        await redirectOf(bookWorkshop(workshop.id));
        attendees.push(attendee);
    }
    const [complainer] = attendees;
    const booking = await prisma.exchange.findFirstOrThrow({ where: { workshopId: workshop.id, requesterId: complainer.id } });
    actAs(complainer);
    await redirectOf(openDispute(booking.id, form({ reason: 'El taller no trató lo anunciado.' })));
    await prisma.workshop.update({ where: { id: workshop.id }, data: { scheduledAt: new Date(Date.now() - 60_000) } });

    const dispute = await prisma.dispute.findUniqueOrThrow({ where: { exchangeId: booking.id } });
    actAs(await createUser({ role: UserRole.ADMIN }));
    const resolve = (resolution: DisputeStatus) => redirectOf(resolveDispute(dispute.id, form({ resolution })));
    return { provider, complainer, booking, resolve };
}

const entriesOf = async (exchangeId: string) =>
    (await prisma.transaction.findMany({ where: { exchangeId }, orderBy: { type: 'asc' } }))
        .map((t) => [t.type, t.amount] as const)
        .sort(([a], [b]) => a.localeCompare(b));

describe('Disputa de una plaza de taller', () => {
    it('a favor del ponente, con 10 plazas: cobra su parte y el resto va al fondo', async () => {
        const { provider, complainer, booking, resolve } = await disputedBooking(10);
        await resolve(DisputeStatus.RESOLVED_RELEASE);

        // Con 10 plazas de 1 h, el ponente cobra 0,25 h por plaza (tope 2,5 h)
        expect(await balanceOf(provider.id)).toEqual({ availableHours: 0.25, heldHours: 0 });
        expect(await balanceOf(complainer.id)).toEqual({ availableHours: 4, heldHours: 0 });
        expect(await getCommunityFundBalance()).toBe(0.75);
        expect(await entriesOf(booking.id)).toEqual([
            [TransactionType.COMMUNITY_RESERVE, 0.75],
            [TransactionType.ESCROW_HOLD, 1],
            [TransactionType.EXPENSE, 1],
            [TransactionType.INCOME, 0.25],
        ]);
        const notice = await prisma.notification.findFirstOrThrow({ where: { userId: provider.id, type: 'DISPUTE_RESOLVED' } });
        expect(notice.body).toContain('Como es un taller, 0,25 h son para el ponente y 0,75 h van al Fondo Comunitario.');
        await expectLedgerBalanced();
    });

    it('reparto 50/50 con 10 plazas: la mitad cobrada se reparte en la misma proporción', async () => {
        const { provider, complainer, resolve } = await disputedBooking(10);
        await resolve(DisputeStatus.RESOLVED_SPLIT);

        // Se cobran 0,5 h: al ponente le toca la cuarta parte, redondeada hacia abajo
        expect(await balanceOf(provider.id)).toEqual({ availableHours: 0.12, heldHours: 0 });
        expect(await balanceOf(complainer.id)).toEqual({ availableHours: 4.5, heldHours: 0 });
        expect(await getCommunityFundBalance()).toBe(0.38);
        await expectLedgerBalanced();
    });

    it('con pocas plazas no hay aportación al fondo, como al confirmar la asistencia', async () => {
        const { provider, resolve } = await disputedBooking(2);
        await resolve(DisputeStatus.RESOLVED_RELEASE);
        expect(await balanceOf(provider.id)).toEqual({ availableHours: 1, heldHours: 0 });
        expect(await getCommunityFundBalance()).toBe(0);
        await expectLedgerBalanced();
    });

    it('reembolso: todo vuelve a quien reservó y nada va al fondo', async () => {
        const { provider, complainer, resolve } = await disputedBooking(10);
        await resolve(DisputeStatus.RESOLVED_REFUND);
        expect(await balanceOf(provider.id)).toEqual({ availableHours: 0, heldHours: 0 });
        expect(await balanceOf(complainer.id)).toEqual({ availableHours: 5, heldHours: 0 });
        expect(await getCommunityFundBalance()).toBe(0);
        await expectLedgerBalanced();
    });
});
