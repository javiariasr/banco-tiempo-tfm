import { describe, expect, it } from 'vitest';
import { MessageType, NotificationType, ScheduleProposalStatus } from '@prisma/client';
import { transferHoursToPeer } from '@/app/users/[id]/actions';
import { completeExchange } from '@/app/exchanges/actions';
import { acceptProposalSlot, declineProposal, proposeSchedule, scheduleExchange } from '@/app/exchanges/[id]/actions';
import { bookWorkshop } from '@/app/workshops/actions';
import { requestExchange } from '@/app/services/[id]/actions';
import { getTransferEligibility } from '@/lib/peer-transfer';
import { prisma } from '@/lib/prisma';
import { actAs } from '../helpers/session';
import { createService, createUser, createWorkshop } from '../helpers/factories';
import { balanceOf, expectLedgerBalanced, redirectOf } from '../helpers/assertions';
import { exchangeOf, setupExchange } from '../helpers/exchanges';

/* ------------------------------------------------------------------ */
/* Transferencias entre compañeros                                     */
/* ------------------------------------------------------------------ */

function transferForm(amount: string, reason = 'Gracias por los apuntes') {
    const fd = new FormData();
    fd.set('amount', amount);
    fd.set('reason', reason);
    return fd;
}

/** Persona que ya ha completado un intercambio (como proveedora: 6 h disponibles) */
async function experiencedSender() {
    const { provider, requester, exchangeId } = await setupExchange({ accept: true });
    actAs(requester);
    await completeExchange(exchangeId);
    actAs(provider);
    return provider;
}

describe('Transferir horas a un compañero', () => {
    it('mueve las horas, anota los dos asientos y avisa a quien las recibe', async () => {
        const sender = await experiencedSender();
        const recipient = await createUser();
        expect(await transferHoursToPeer(recipient.id, { errors: {} }, transferForm('1,5'))).toEqual({
            errors: {},
            success: 'Has transferido 1,5 h.',
        });
        expect(await balanceOf(sender.id)).toEqual({ availableHours: 4.5, heldHours: 0 });
        expect(await balanceOf(recipient.id)).toEqual({ availableHours: 6.5, heldHours: 0 });
        const rows = await prisma.transaction.findMany({
            where: { type: { in: ['PEER_TRANSFER_OUT', 'PEER_TRANSFER_IN'] } },
        });
        expect(rows.map((r) => [r.type, r.userId, r.counterpartId, r.amount, r.description]).sort()).toEqual([
            ['PEER_TRANSFER_IN', recipient.id, sender.id, 1.5, 'Gracias por los apuntes'],
            ['PEER_TRANSFER_OUT', sender.id, recipient.id, 1.5, 'Gracias por los apuntes'],
        ]);
        expect(
            await prisma.notification.count({ where: { userId: recipient.id, type: NotificationType.HOURS_RECEIVED } })
        ).toBe(1);
        await expectLedgerBalanced();
    });

    it('exige haber completado antes un intercambio', async () => {
        const newcomer = await createUser();
        const recipient = await createUser();
        actAs(newcomer);
        const message = 'Podrás transferir horas cuando completes tu primer intercambio o taller.';
        expect((await getTransferEligibility(newcomer.id)).reason).toBe(message);
        expect(await transferHoursToPeer(recipient.id, { errors: {} }, transferForm('1'))).toEqual({ errors: {}, message });
        expect(await balanceOf(newcomer.id)).toEqual({ availableHours: 5, heldHours: 0 });
    });

    it('no admite enviarse horas a uno mismo ni a una cuenta borrada', async () => {
        const sender = await experiencedSender();
        const gone = await createUser({ isAnonymized: true });
        expect((await transferHoursToPeer(sender.id, { errors: {} }, transferForm('1'))).message).toBe(
            'No puedes transferirte horas a ti mismo.'
        );
        expect((await transferHoursToPeer(gone.id, { errors: {} }, transferForm('1'))).message).toBe(
            'Esta persona ya no puede recibir horas.'
        );
        await expectLedgerBalanced();
    });

    it('como mucho 3 h en 24 horas; lo enviado antes de ese plazo no cuenta', async () => {
        const sender = await experiencedSender();
        const recipient = await createUser();
        await transferHoursToPeer(recipient.id, { errors: {} }, transferForm('2'));
        expect((await transferHoursToPeer(recipient.id, { errors: {} }, transferForm('1.5'))).message).toBe(
            'Ya has enviado 2 h en las últimas 24 horas; puedes enviar como mucho 1 h más.'
        );
        await transferHoursToPeer(recipient.id, { errors: {} }, transferForm('1'));
        expect((await transferHoursToPeer(recipient.id, { errors: {} }, transferForm('0.5'))).message).toBe(
            'Ya has enviado 3 h en las últimas 24 horas, el máximo permitido.'
        );
        expect(await getTransferEligibility(sender.id)).toMatchObject({ canSend: false, remainingToday: 0 });

        // Pasadas 24 horas vuelve a poder enviar
        await prisma.transaction.updateMany({
            where: { userId: sender.id, type: 'PEER_TRANSFER_OUT' },
            data: { createdAt: new Date(Date.now() - 25 * 3_600_000) },
        });
        expect((await transferHoursToPeer(recipient.id, { errors: {} }, transferForm('0.5'))).success).toBe(
            'Has transferido 0,5 h.'
        );
        expect(await balanceOf(sender.id)).toEqual({ availableHours: 2.5, heldHours: 0 });
        await expectLedgerBalanced();
    });

    it('no deja el saldo en negativo', async () => {
        const sender = await experiencedSender();
        const recipient = await createUser();
        // Reserva casi todo su saldo al solicitar un servicio
        const service = await createService(await createUser(), { hoursCost: 5.5 });
        actAs(sender);
        await redirectOf(requestExchange(service.id));
        expect(await balanceOf(sender.id)).toEqual({ availableHours: 0.5, heldHours: 5.5 });

        expect((await transferHoursToPeer(recipient.id, { errors: {} }, transferForm('1'))).message).toBe(
            'No tienes saldo suficiente: tienes 0,5 h disponibles.'
        );
        expect(await balanceOf(sender.id)).toEqual({ availableHours: 0.5, heldHours: 5.5 });
        await expectLedgerBalanced();
    });

    it('valida el formulario antes de mover nada', async () => {
        await experiencedSender();
        const recipient = await createUser();
        const result = await transferHoursToPeer(recipient.id, { errors: {} }, transferForm('5', 'hey'));
        expect(result.message).toBe('Revisa los campos marcados.');
        expect(Object.keys(result.errors).sort()).toEqual(['amount', 'reason']);
        expect(await prisma.transaction.count({ where: { type: 'PEER_TRANSFER_OUT' } })).toBe(0);
    });

    it('varios envíos a la vez no se saltan el límite diario', async () => {
        const sender = await experiencedSender();
        const recipient = await createUser();
        const results = await Promise.all(
            Array.from({ length: 4 }, () => transferHoursToPeer(recipient.id, { errors: {} }, transferForm('1.5')))
        );
        expect(results.filter((r) => r.success)).toHaveLength(2);
        expect(await balanceOf(sender.id)).toEqual({ availableHours: 3, heldHours: 0 });
        expect(await balanceOf(recipient.id)).toEqual({ availableHours: 8, heldHours: 0 });
        await expectLedgerBalanced();
    });
});

/* ------------------------------------------------------------------ */
/* Propuestas de horario en el chat                                    */
/* ------------------------------------------------------------------ */

/** Huecos dentro de 1, 2 y 3 días, en minutos exactos */
function futureSlots(count = 2): string[] {
    const base = Math.floor(Date.now() / 60_000) * 60_000;
    return Array.from({ length: count }, (_, i) => new Date(base + (i + 1) * 86_400_000).toISOString());
}

const proposalsOf = (exchangeId: string) =>
    prisma.message.findMany({
        where: { exchangeId, type: MessageType.SCHEDULE_PROPOSAL },
        orderBy: { createdAt: 'asc' },
    });

describe('Propuestas de horario', () => {
    it('quien participa propone huecos y se avisa a la otra persona', async () => {
        const { provider, requester, exchangeId } = await setupExchange({ accept: true });
        actAs(requester);
        expect(await proposeSchedule(exchangeId, futureSlots(2))).toEqual({ ok: true });
        const [proposal] = await proposalsOf(exchangeId);
        expect(proposal.proposalStatus).toBe(ScheduleProposalStatus.PENDING);
        expect(proposal.proposedSlots).toHaveLength(2);
        expect(proposal.content.startsWith('Propuesta de horario: ')).toBe(true);
        expect(
            await prisma.notification.count({ where: { userId: provider.id, type: NotificationType.SCHEDULE_PROPOSED } })
        ).toBe(1);
    });

    it('otra persona no puede proponer y se validan los huecos', async () => {
        const { requester, exchangeId } = await setupExchange();
        actAs(await createUser());
        expect(await proposeSchedule(exchangeId, futureSlots())).toEqual({ ok: false, error: 'No participas en este intercambio.' });
        actAs(requester);
        expect(await proposeSchedule(exchangeId, [])).toEqual({ ok: false, error: 'Añade al menos un hueco.' });
        expect(await proposalsOf(exchangeId)).toHaveLength(0);
    });

    it('la otra persona elige un hueco y queda fijada la fecha', async () => {
        const { provider, requester, exchangeId } = await setupExchange({ accept: true });
        const slots = futureSlots(3);
        actAs(requester);
        await proposeSchedule(exchangeId, slots);
        const [proposal] = await proposalsOf(exchangeId);

        expect(await acceptProposalSlot(proposal.id, slots[1])).toEqual({
            ok: false,
            error: 'No puedes responder a tu propia propuesta.',
        });
        actAs(provider);
        expect(await acceptProposalSlot(proposal.id, new Date(Date.now() + 5 * 86_400_000).toISOString())).toEqual({
            ok: false,
            error: 'Ese hueco no está en la propuesta.',
        });
        expect(await acceptProposalSlot(proposal.id, slots[1])).toEqual({ ok: true });

        expect((await exchangeOf(exchangeId)).scheduledAt?.toISOString()).toBe(slots[1]);
        const [after] = await proposalsOf(exchangeId);
        expect(after.proposalStatus).toBe(ScheduleProposalStatus.ACCEPTED);
        expect(after.selectedSlot?.toISOString()).toBe(slots[1]);
        expect(
            await prisma.notification.count({ where: { userId: requester.id, type: NotificationType.EXCHANGE_SCHEDULED } })
        ).toBe(1);
    });

    it('rechazar la propuesta la cierra sin fijar fecha', async () => {
        const { provider, requester, exchangeId } = await setupExchange({ accept: true });
        actAs(requester);
        await proposeSchedule(exchangeId, futureSlots());
        const [proposal] = await proposalsOf(exchangeId);
        actAs(provider);
        expect(await declineProposal(proposal.id)).toEqual({ ok: true });
        expect((await proposalsOf(exchangeId))[0].proposalStatus).toBe(ScheduleProposalStatus.DECLINED);
        expect((await exchangeOf(exchangeId)).scheduledAt).toBeNull();
        expect(await acceptProposalSlot(proposal.id, futureSlots()[0])).toEqual({
            ok: false,
            error: 'Esta propuesta ya no está pendiente.',
        });
    });

    it('una propuesta nueva o una fecha fijada a mano dejan sin efecto la anterior', async () => {
        const { provider, requester, exchangeId } = await setupExchange({ accept: true });
        actAs(requester);
        await proposeSchedule(exchangeId, futureSlots(1));
        actAs(provider);
        await proposeSchedule(exchangeId, futureSlots(2));
        expect((await proposalsOf(exchangeId)).map((p) => p.proposalStatus)).toEqual([
            ScheduleProposalStatus.SUPERSEDED,
            ScheduleProposalStatus.PENDING,
        ]);

        const manual = futureSlots(3)[2];
        const fd = new FormData();
        fd.set('scheduledAtIso', manual);
        actAs(requester);
        await scheduleExchange(exchangeId, fd);
        expect((await proposalsOf(exchangeId)).map((p) => p.proposalStatus)).toEqual([
            ScheduleProposalStatus.SUPERSEDED,
            ScheduleProposalStatus.SUPERSEDED,
        ]);
        expect((await exchangeOf(exchangeId)).scheduledAt?.toISOString()).toBe(manual);
    });

    it('elegir dos huecos a la vez fija uno solo', async () => {
        const { provider, requester, exchangeId } = await setupExchange({ accept: true });
        const slots = futureSlots(2);
        actAs(requester);
        await proposeSchedule(exchangeId, slots);
        const [proposal] = await proposalsOf(exchangeId);
        actAs(provider);
        const results = await Promise.all([acceptProposalSlot(proposal.id, slots[0]), acceptProposalSlot(proposal.id, slots[1])]);
        expect(results.filter((r) => r.ok)).toHaveLength(1);
        expect(results).toContainEqual({ ok: false, error: 'Esta propuesta ya no está pendiente.' });
        const after = (await proposalsOf(exchangeId))[0];
        expect((await exchangeOf(exchangeId)).scheduledAt?.toISOString()).toBe(after.selectedSlot?.toISOString());
        expect(
            await prisma.notification.count({ where: { userId: requester.id, type: NotificationType.EXCHANGE_SCHEDULED } })
        ).toBe(1);
    });

    it('en las reservas de taller la fecha la fija el taller', async () => {
        const provider = await createUser();
        const workshop = await createWorkshop(provider);
        const attendee = await createUser();
        actAs(attendee);
        await redirectOf(bookWorkshop(workshop.id));
        const booking = await prisma.exchange.findFirstOrThrow({ where: { workshopId: workshop.id } });
        expect(await proposeSchedule(booking.id, futureSlots())).toEqual({
            ok: false,
            error: 'En las reservas de taller la fecha la fija el taller.',
        });
    });
});
