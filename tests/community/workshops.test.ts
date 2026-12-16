import { describe, expect, it } from 'vitest';
import { ExchangeStatus, NotificationType, WorkshopStatus } from '@prisma/client';
import { bookWorkshop, cancelWorkshop, createWorkshop } from '@/app/workshops/actions';
import { cancelExchange, completeExchange } from '@/app/exchanges/actions';
import { getCommunityFundBalance } from '@/lib/workshops';
import { prisma } from '@/lib/prisma';
import { actAs } from '../helpers/session';
import { createUser, createWorkshop as createWorkshopRow } from '../helpers/factories';
import { balanceOf, expectLedgerBalanced, redirectOf } from '../helpers/assertions';
import { outcome } from '../helpers/exchanges';

const errorOf = (target: string) => decodeURIComponent(target.split('?error=')[1] ?? '');

const workshopOf = (id: string) => prisma.workshop.findUniqueOrThrow({ where: { id } });

async function bookingOf(workshopId: string, userId: string) {
    return prisma.exchange.findFirstOrThrow({ where: { workshopId, requesterId: userId } });
}

/** Taller con `n` reservas hechas con la acción real */
async function workshopWithBookings(n: number, overrides: Parameters<typeof createWorkshopRow>[1] = {}) {
    const provider = await createUser();
    const workshop = await createWorkshopRow(provider, overrides);
    const attendees = [];
    for (let i = 0; i < n; i++) {
        const attendee = await createUser();
        actAs(attendee);
        expect(await redirectOf(bookWorkshop(workshop.id))).toBe(`/workshops/${workshop.id}?booked=1`);
        attendees.push(attendee);
    }
    return { provider, workshop, attendees };
}

/** El taller empieza: se adelanta su fecha (las reservas ya no pueden cambiar) */
const startWorkshop = (id: string) =>
    prisma.workshop.update({ where: { id }, data: { scheduledAt: new Date(Date.now() - 60_000) } });

describe('Publicar un taller', () => {
    it('se publica con los datos del formulario', async () => {
        const provider = await createUser();
        actAs(provider);
        const fd = new FormData();
        fd.set('title', 'Introducción a Git');
        fd.set('description', 'Ramas, commits y pull requests con ejemplos prácticos.');
        fd.set('category', 'Tecnología');
        fd.set('modality', 'ONLINE');
        fd.set('durationHours', '1.5');
        fd.set('maxParticipants', '8');
        fd.set('scheduledAtIso', new Date(Date.now() + 3 * 86_400_000).toISOString());
        const target = await redirectOf(createWorkshop({ errors: {} }, fd));
        const workshop = await prisma.workshop.findFirstOrThrow({ where: { providerId: provider.id } });
        expect(target).toBe(`/workshops/${workshop.id}?created=1`);
        expect(workshop).toMatchObject({ durationHours: 1.5, maxParticipants: 8, bookedCount: 0, status: WorkshopStatus.OPEN });
    });
});

describe('Reservar plaza', () => {
    it('reserva la duración, ocupa una plaza y avisa al ponente', async () => {
        const { provider, workshop, attendees } = await workshopWithBookings(1, { durationHours: 1.5 });
        const booking = await bookingOf(workshop.id, attendees[0].id);
        expect(booking).toMatchObject({
            status: ExchangeStatus.ACCEPTED,
            providerId: provider.id,
            hoursAmount: 1.5,
            scheduledAt: workshop.scheduledAt,
        });
        expect((await workshopOf(workshop.id)).bookedCount).toBe(1);
        expect(await balanceOf(attendees[0].id)).toEqual({ availableHours: 3.5, heldHours: 1.5 });
        expect(
            await prisma.notification.count({ where: { userId: provider.id, type: NotificationType.WORKSHOP_BOOKED } })
        ).toBe(1);
        await expectLedgerBalanced();
    });

    it('no se reserva en un taller propio, dos veces, lleno, cancelado o ya empezado', async () => {
        const { provider, workshop, attendees } = await workshopWithBookings(2, { maxParticipants: 2 });
        actAs(provider);
        expect(errorOf(await redirectOf(bookWorkshop(workshop.id)))).toBe('No puedes reservar plaza en tu propio taller.');
        actAs(attendees[0]);
        expect(errorOf(await redirectOf(bookWorkshop(workshop.id)))).toBe(
            'No quedan plazas libres o el taller ya no admite reservas.'
        );

        const other = await createWorkshopRow(provider);
        expect(await redirectOf(bookWorkshop(other.id))).toBe(`/workshops/${other.id}?booked=1`);
        expect(errorOf(await redirectOf(bookWorkshop(other.id)))).toBe('Ya tienes plaza en este taller.');
        expect((await workshopOf(other.id)).bookedCount).toBe(1);

        const late = await createWorkshopRow(provider, { scheduledAt: new Date(Date.now() - 60_000) });
        const cancelled = await createWorkshopRow(provider, { status: WorkshopStatus.CANCELLED });
        for (const w of [late, cancelled]) {
            expect(errorOf(await redirectOf(bookWorkshop(w.id)))).toBe(
                'No quedan plazas libres o el taller ya no admite reservas.'
            );
        }
        await expectLedgerBalanced();
    });

    it('sin saldo suficiente no ocupa la plaza', async () => {
        const provider = await createUser();
        const workshop = await createWorkshopRow(provider, { durationHours: 2 });
        const poor = await createUser({ hours: 1.5 });
        actAs(poor);
        expect(errorOf(await redirectOf(bookWorkshop(workshop.id)))).toBe('Necesitas 2 h disponibles para reservar plaza.');
        expect((await workshopOf(workshop.id)).bookedCount).toBe(0);
        expect(await balanceOf(poor.id)).toEqual({ availableHours: 1.5, heldHours: 0 });
    });

    it('muchas reservas a la vez por las últimas plazas: nunca se venden de más', async () => {
        const provider = await createUser();
        const workshop = await createWorkshopRow(provider, { maxParticipants: 3 });
        const people = await Promise.all(Array.from({ length: 8 }, () => createUser()));
        const calls = people.map((p) => {
            actAs(p);
            return outcome(bookWorkshop(workshop.id));
        });
        const results = await Promise.all(calls);
        expect(results.filter((r) => r.endsWith('?booked=1'))).toHaveLength(3);
        expect((await workshopOf(workshop.id)).bookedCount).toBe(3);
        expect(await prisma.exchange.count({ where: { workshopId: workshop.id } })).toBe(3);
        const held = await prisma.user.aggregate({ where: { id: { in: people.map((p) => p.id) } }, _sum: { heldHours: true } });
        expect(held._sum.heldHours).toBe(3);
        await expectLedgerBalanced();
    });

    it('un doble clic de la misma persona deja una sola reserva', async () => {
        const provider = await createUser();
        const workshop = await createWorkshopRow(provider);
        const attendee = await createUser();
        actAs(attendee);
        const results = await Promise.all([outcome(bookWorkshop(workshop.id)), outcome(bookWorkshop(workshop.id))]);
        expect(results.filter((r) => r.endsWith('?booked=1'))).toHaveLength(1);
        expect((await workshopOf(workshop.id)).bookedCount).toBe(1);
        expect(await balanceOf(attendee.id)).toEqual({ availableHours: 4, heldHours: 1 });
        await expectLedgerBalanced();
    });
});

describe('Cancelar', () => {
    it('quien asiste puede cancelar antes de que empiece: recupera las horas y libera la plaza', async () => {
        const { workshop, attendees } = await workshopWithBookings(2);
        const booking = await bookingOf(workshop.id, attendees[0].id);
        actAs(attendees[0]);
        await cancelExchange(booking.id);
        expect((await workshopOf(workshop.id)).bookedCount).toBe(1);
        expect(await balanceOf(attendees[0].id)).toEqual({ availableHours: 5, heldHours: 0 });
        // Puede volver a reservar
        expect(await redirectOf(bookWorkshop(workshop.id))).toBe(`/workshops/${workshop.id}?booked=1`);
        await expectLedgerBalanced();
    });

    it('una reserva no se cancela una vez empezado ni la cancela el ponente', async () => {
        const { provider, workshop, attendees } = await workshopWithBookings(1);
        const booking = await bookingOf(workshop.id, attendees[0].id);
        actAs(provider);
        await expect(cancelExchange(booking.id)).rejects.toThrow(
            'Para cancelar una reserva de tu taller, cancela el taller completo desde su ficha.'
        );
        await startWorkshop(workshop.id);
        actAs(attendees[0]);
        await expect(cancelExchange(booking.id)).rejects.toThrow('El taller ya ha empezado');
        expect((await workshopOf(workshop.id)).bookedCount).toBe(1);
    });

    it('el ponente cancela el taller completo y se devuelven todas las reservas', async () => {
        const { provider, workshop, attendees } = await workshopWithBookings(3, { durationHours: 2 });
        actAs(attendees[0]);
        expect(errorOf(await redirectOf(cancelWorkshop(workshop.id)))).toBe(
            'Solo puedes cancelar un taller tuyo que todavía no haya empezado.'
        );
        actAs(provider);
        expect(await redirectOf(cancelWorkshop(workshop.id))).toBe(`/workshops/${workshop.id}?cancelled=1`);
        expect(await workshopOf(workshop.id)).toMatchObject({ status: WorkshopStatus.CANCELLED, bookedCount: 0 });
        for (const a of attendees) {
            expect(await balanceOf(a.id)).toEqual({ availableHours: 5, heldHours: 0 });
            expect((await bookingOf(workshop.id, a.id)).status).toBe(ExchangeStatus.CANCELLED);
            expect(
                await prisma.notification.count({ where: { userId: a.id, type: NotificationType.WORKSHOP_CANCELLED } })
            ).toBe(1);
        }
        await expectLedgerBalanced();
    });

    it('un taller ya empezado no se puede cancelar', async () => {
        const { provider, workshop } = await workshopWithBookings(1);
        await startWorkshop(workshop.id);
        actAs(provider);
        expect(errorOf(await redirectOf(cancelWorkshop(workshop.id)))).toBe(
            'Solo puedes cancelar un taller tuyo que todavía no haya empezado.'
        );
        expect((await workshopOf(workshop.id)).status).toBe(WorkshopStatus.OPEN);
    });
});

describe('Confirmar asistencia y reparto con el Fondo Comunitario', () => {
    it('no se confirma antes de que empiece', async () => {
        const { workshop, attendees } = await workshopWithBookings(1);
        actAs(attendees[0]);
        await expect(completeExchange((await bookingOf(workshop.id, attendees[0].id)).id)).rejects.toThrow(
            'Solo puedes confirmar tu asistencia cuando el taller haya empezado.'
        );
    });

    it('con dos asistentes el ponente cobra todo', async () => {
        const { provider, workshop, attendees } = await workshopWithBookings(2);
        await startWorkshop(workshop.id);
        for (const a of attendees) {
            actAs(a);
            await completeExchange((await bookingOf(workshop.id, a.id)).id);
        }
        expect(await balanceOf(provider.id)).toEqual({ availableHours: 7, heldHours: 0 });
        expect(await getCommunityFundBalance()).toBe(0);
        await expectLedgerBalanced();
    });

    it('con cuatro asistentes el ponente cobra el tope y el resto va al fondo', async () => {
        // 1 h y 4 reservas: 0,62 h por reserva al ponente y 0,38 h al fondo
        const { provider, workshop, attendees } = await workshopWithBookings(4);
        await startWorkshop(workshop.id);
        for (const a of attendees) {
            actAs(a);
            await completeExchange((await bookingOf(workshop.id, a.id)).id);
            expect(await balanceOf(a.id)).toEqual({ availableHours: 4, heldHours: 0 });
        }
        const providerBalance = await balanceOf(provider.id);
        expect(providerBalance.availableHours).toBeCloseTo(5 + 2.48, 9);
        expect(await getCommunityFundBalance()).toBeCloseTo(1.52, 9);
        expect(await prisma.transaction.count({ where: { type: 'COMMUNITY_RESERVE', userId: null } })).toBe(4);
        await expectLedgerBalanced();
    });
});
