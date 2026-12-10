import { Suspense } from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { DisputeStatus, ExchangeStatus } from '@prisma/client';
import PageShell from '@/components/PageShell';
import { buildGoogleCalendarUrl } from '@/lib/calendar';
import { getPendingReminderInfo } from '@/lib/exchange-reminders';
import { acceptExchange, completeExchange, cancelExchange } from '../actions';
import { openDispute, sendMessage, submitReview } from './actions';
import ScheduleForm from './ScheduleForm';
import ChatComposer from './ChatComposer';
import ScheduleProposalCard from './ScheduleProposalCard';
import { isSlotOpen } from '@/lib/schedule-proposal-shared';
import { exchangeOriginSelect, getExchangeModality, getExchangeTitle } from '@/lib/exchange-display';
import CommunityFundExplainer from '@/components/CommunityFundExplainer';
import { computeWorkshopSplit, formatHours, hasStarted } from '@/lib/workshops';
import Alert from '@/components/Alert';
import { formatHoursLong } from '@/lib/format';
import ConfirmButton from '@/components/ConfirmButton';
import SubmitButton from '@/components/SubmitButton';
import HoursExplainer from '@/components/HoursExplainer';
import { exchangeHoursLabel } from '@/lib/hours-vocabulary';
import { ExchangeTimeline, NextStepBox } from '@/components/ExchangeTimeline';
import { getExchangeTimeline, getNextStep } from '@/lib/exchange-steps';
import { isCheckinEligible } from '@/lib/checkin';
import { ProviderCheckin, RequesterCheckin } from './CheckinPanel';
import { BadgeCheck } from 'lucide-react';
import { DetailSkeleton } from '@/components/Skeletons';
import { EXCHANGE_STATUS_BADGES } from '@/lib/exchange-status';
import StatusBadge from '@/components/StatusBadge';


const DISPUTE_STATUS_LABELS: Record<DisputeStatus, { label: string; style: string }> = {
    OPEN: { label: 'En revisión por administración', style: 'bg-red-100 text-red-800' },
    RESOLVED_REFUND: { label: 'Resuelta: Reembolso 100 % al solicitante', style: 'bg-slate-100 text-slate-800' },
    RESOLVED_RELEASE: { label: 'Resuelta: Liberación 100 % al proveedor', style: 'bg-emerald-100 text-emerald-800' },
    RESOLVED_SPLIT: { label: 'Resuelta: Reparto equitativo 50 / 50', style: 'bg-indigo-100 text-indigo-800' },
};

async function ExchangeRoomContent({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ error?: string; dispute?: string; checkin?: string }>;
}) {
    await connection();
    const { id } = await params;
    const { error, dispute: disputeNotice, checkin: checkinNotice } = await searchParams;

    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) redirect('/login');

    const exchange = await prisma.exchange.findUnique({
        where: { id },
        include: {
            ...exchangeOriginSelect,
            requester: { select: { id: true, name: true } },
            provider: { select: { id: true, name: true } },
            messages: {
                include: { sender: { select: { id: true, name: true } } },
                orderBy: { createdAt: 'asc' },
            },
            reviews: {
                include: { author: { select: { name: true } } },
            },
            dispute: {
                include: {
                    openedBy: { select: { id: true, name: true } },
                    resolvedBy: { select: { name: true } },
                },
            },
        },
    });

    if (!exchange) notFound();

    if (exchange.requesterId !== user.id && exchange.providerId !== user.id) {
        redirect('/exchanges');
    }

    const isRequester = exchange.requesterId === user.id;
    const isProvider = exchange.providerId === user.id;
    const badge = EXCHANGE_STATUS_BADGES[exchange.status];
    const isActive =
        exchange.status === ExchangeStatus.PENDING ||
        exchange.status === ExchangeStatus.ACCEPTED;
    const { isOver72h: isStalePending, elapsedLabel } = getPendingReminderInfo(
        exchange.status,
        exchange.createdAt
    );

    // Reserva de un taller grupal: la fecha la fija el taller, se confirma después
    // de empezar y solo el asistente puede cancelar (antes del inicio).
    const workshop = exchange.workshopId
        ? await prisma.workshop.findUnique({
              where: { id: exchange.workshopId },
              select: { id: true, durationHours: true, maxParticipants: true, bookedCount: true, scheduledAt: true },
          })
        : null;
    const workshopStarted = workshop ? hasStarted(workshop.scheduledAt) : false;
    const canComplete = isRequester && (!workshop || workshopStarted);
    const canCancel = !workshop || (isRequester && !workshopStarted);
    const workshopSplit = workshop ? computeWorkshopSplit(workshop.durationHours, workshop.bookedCount) : null;

    // Cierre presencial con QR (Hito 6.5): sesiones en persona ya aceptadas
    const checkinEligible = isCheckinEligible(exchange);
    const myReview = exchange.reviews.find((r) => r.authorId === user.id);
    const otherUserName = isRequester ? exchange.provider.name : exchange.requester.name;
    // Preguntas de confirmación (Hito 5, G-01): dicen qué pasa con las horas y a quién afecta
    const hoursLabel = formatHours(exchange.hoursAmount);
    const cancelQuestion = isRequester
        ? `¿${workshop ? 'Cancelar tu reserva' : 'Cancelar el intercambio'}? Recuperarás ${hoursLabel} y avisaremos a ${otherUserName}. No se puede deshacer.`
        : `¿${exchange.status === ExchangeStatus.PENDING ? 'Rechazar la solicitud' : 'Cancelar el intercambio'}? Se devolverán ${hoursLabel} a ${otherUserName} y le avisaremos. No se puede deshacer.`;
    const completeQuestion = workshop
        ? `¿Confirmas que el taller se ha celebrado? Se pagarán las horas reservadas (${hoursLabel}) y no se puede deshacer.`
        : `¿Confirmas que ${otherUserName} ha realizado el servicio? Se le pagarán las horas reservadas (${hoursLabel}) y no se puede deshacer.`;
    // Línea de pasos y próximo paso según rol y estado (Hito 5, X-01)
    const stepContext = {
        status: exchange.status,
        hoursAmount: exchange.hoursAmount,
        scheduledAt: exchange.scheduledAt,
        isRequester,
        otherName: otherUserName,
        isWorkshop: Boolean(workshop),
        workshopStarted,
        stalePendingLabel: isStalePending ? elapsedLabel : null,
        hasMyReview: Boolean(myReview),
    };
    const timeline = getExchangeTimeline(stepContext);
    const nextStep = getNextStep(stepContext);
    const formattedScheduledAt = exchange.scheduledAt
        ? new Intl.DateTimeFormat('es-ES', {
              dateStyle: 'full',
              timeStyle: 'short',
              timeZone: 'Europe/Madrid',
          }).format(exchange.scheduledAt)
        : null;
    const googleCalendarUrl =
        exchange.status === ExchangeStatus.ACCEPTED && exchange.scheduledAt
            ? buildGoogleCalendarUrl({
                  exchangeId: exchange.id,
                  serviceTitle: getExchangeTitle(exchange),
                  modality: getExchangeModality(exchange),
                  hoursAmount: exchange.hoursAmount,
                  scheduledAt: exchange.scheduledAt,
                  otherUserName,
              })
            : null;

    return (
        <div className="space-y-6">
            <div>
                <Link href="/exchanges" className="tap text-sm text-indigo-600 hover:underline">
                    ← Volver a Mis Intercambios
                </Link>
            </div>

            {error && (
                <Alert variant="error">
                    ⚠️ {error}
                </Alert>
            )}

            {checkinNotice === 'ok' && exchange.status === ExchangeStatus.COMPLETED && (
                <Alert variant="success">
                    ✅ Sesión confirmada en persona. {isRequester ? `Se han pagado ${formatHours(exchange.hoursAmount)} a ${exchange.provider.name}.` : `Has recibido ${formatHours(exchange.hoursAmount)}.`}
                </Alert>
            )}

            {disputeNotice === 'opened' && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
                    ⚠️ Se ha registrado la incidencia. Las horas reservadas quedan congeladas hasta que la moderación resuelva el caso.
                </div>
            )}

            {/* Cabecera del intercambio y acciones */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                        <StatusBadge badge={badge} />
                        {exchange.inPersonVerifiedAt && (
                            <span className="ml-2 inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200">
                                <BadgeCheck aria-hidden="true" className="size-3.5" />
                                Confirmado en persona
                            </span>
                        )}
                        {exchange.helpRequest && (
                            <Link
                                href={`/help-requests/${exchange.helpRequest.id}`}
                                className="tap ml-2 text-xs font-semibold px-2.5 py-1 rounded-md bg-rose-50 text-rose-700 hover:bg-rose-100"
                            >
                                🙋 Desde «Busco ayuda»
                            </Link>
                        )}
                        {exchange.workshop && (
                            <Link
                                href={`/workshops/${exchange.workshop.id}`}
                                className="tap ml-2 text-xs font-semibold px-2.5 py-1 rounded-md bg-violet-50 text-violet-700 hover:bg-violet-100"
                            >
                                👥 Taller grupal
                            </Link>
                        )}
                        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 pt-1">
                            {getExchangeTitle(exchange)}
                        </h1>
                        <p className="text-sm text-slate-500">
                            {workshop
                                ? isRequester
                                    ? `Ponente: ${exchange.provider.name}`
                                    : `Asistente: ${exchange.requester.name}`
                                : isRequester
                                  ? `Proveedor: ${exchange.provider.name}`
                                  : `Solicitante: ${exchange.requester.name}`}
                            {' · '}
                            <span className="font-semibold text-indigo-700">
                                {exchangeHoursLabel(exchange.status, exchange.hoursAmount)}
                            </span>{' '}
                            <HoursExplainer id="exchange" label="¿Qué significa?" />
                        </p>
                    </div>

                </div>

                <ExchangeTimeline steps={timeline} />

                <NextStepBox step={nextStep}>
                    {isProvider && exchange.status === ExchangeStatus.PENDING && (
                        <>
                            <form action={acceptExchange.bind(null, exchange.id)}>
                                <SubmitButton
                                    pendingLabel="Aceptando…"
                                    className="tap bg-indigo-600 text-white text-sm font-semibold px-4 py-2 rounded-lg hover:bg-indigo-700 transition cursor-pointer"
                                >
                                    ✓ Aceptar solicitud
                                </SubmitButton>
                            </form>
                            <form action={cancelExchange.bind(null, exchange.id)}>
                                <ConfirmButton
                                    className="text-sm font-semibold px-4 py-2 rounded-lg"
                                    question={cancelQuestion}
                                    confirmLabel="Sí, rechazar"
                                    pendingLabel="Rechazando…"
                                >
                                    Rechazar
                                </ConfirmButton>
                            </form>
                        </>
                    )}

                    {isRequester && exchange.status === ExchangeStatus.PENDING && (
                        <form action={cancelExchange.bind(null, exchange.id)}>
                            <ConfirmButton
                                className="text-sm font-semibold px-4 py-2 rounded-lg"
                                question={cancelQuestion}
                                confirmLabel="Sí, cancelar"
                                pendingLabel="Cancelando…"
                            >
                                Cancelar y recuperar {formatHours(exchange.hoursAmount)}
                            </ConfirmButton>
                        </form>
                    )}

                    {exchange.status === ExchangeStatus.ACCEPTED && canComplete && (
                        <form action={completeExchange.bind(null, exchange.id)}>
                            <ConfirmButton
                                tone="primary"
                                className="text-sm font-semibold px-4 py-2 rounded-lg"
                                question={completeQuestion}
                                confirmLabel="Sí, pagar"
                                pendingLabel="Pagando…"
                            >
                                {workshop ? '✅ Confirmar asistencia y pagar' : '✅ Confirmar entrega y pagar'}
                            </ConfirmButton>
                        </form>
                    )}

                    {exchange.status === ExchangeStatus.COMPLETED && !myReview && (
                        <a
                            href="#valoracion"
                            className="tap inline-flex items-center bg-indigo-600 text-white text-sm font-semibold px-4 py-2 rounded-lg hover:bg-indigo-700 transition"
                        >
                            ⭐ Valorar ahora
                        </a>
                    )}
                </NextStepBox>

                {checkinEligible && isProvider && (
                    <ProviderCheckin exchangeId={exchange.id} otherName={exchange.requester.name} />
                )}
                {checkinEligible && isRequester && (
                    <RequesterCheckin
                        exchangeId={exchange.id}
                        otherName={exchange.provider.name}
                        hoursLabel={hoursLabel}
                    />
                )}

                {/* Reparto del pago de un taller: a quién van las horas al confirmar */}
                {workshop && workshopSplit && exchange.status === ExchangeStatus.ACCEPTED && (
                    <div className="rounded-xl bg-violet-50 border border-violet-200 p-4 text-sm text-slate-700 space-y-1.5">
                        {isRequester ? (
                            <p>
                                {workshopStarted
                                    ? 'Cuando confirmes tu asistencia pagarás '
                                    : 'Podrás confirmar tu asistencia cuando empiece el taller. Entonces pagarás '}
                                <strong>{formatHours(exchange.hoursAmount)}</strong>:{' '}
                                <strong>{formatHours(workshopSplit.providerPerBooking)} para {exchange.provider.name}</strong>
                                {workshopSplit.fundPerBooking > 0 && (
                                    <>
                                        {' '}
                                        y <strong>{formatHours(workshopSplit.fundPerBooking)} para el Fondo Comunitario</strong>
                                    </>
                                )}
                                .
                            </p>
                        ) : (
                            <p>
                                Cuando {exchange.requester.name} confirme su asistencia recibirás{' '}
                                <strong>{formatHours(workshopSplit.providerPerBooking)}</strong>
                                {workshopSplit.fundPerBooking > 0 && (
                                    <>
                                        {' '}
                                        y <strong>{formatHours(workshopSplit.fundPerBooking)}</strong> irán al Fondo
                                        Comunitario
                                    </>
                                )}
                                .
                            </p>
                        )}
                        <p className="text-xs text-slate-600">
                            Cálculo con {workshop.bookedCount} {workshop.bookedCount === 1 ? 'asistente' : 'asistentes'}
                            {workshopStarted ? '' : ' a día de hoy (puede cambiar hasta que empiece)'}.{' '}
                            <a href="#fondo" className="text-violet-700 font-medium hover:underline">
                                ¿Por qué? (ver abajo)
                            </a>
                        </p>
                    </div>
                )}
            </div>

            {/* Agenda y exportación a calendario */}
            {(isActive || exchange.scheduledAt) && (
                <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="text-base font-bold text-slate-900">
                                📅 Agenda de la sesión
                            </h2>
                            <p className="text-sm text-slate-600 mt-0.5">
                                {formattedScheduledAt ? (
                                    <>
                                        Programada para:{' '}
                                        <span className="inline-block font-semibold text-slate-900 first-letter:uppercase">
                                            {formattedScheduledAt}
                                        </span>{' '}
                                        ({formatHours(exchange.hoursAmount)})
                                    </>
                                ) : (
                                    'Aún no habéis fijado fecha y hora para esta sesión.'
                                )}
                            </p>
                            {workshop && (
                                <p className="text-xs text-slate-500 mt-1">
                                    La fecha la fija el taller y es la misma para todos los asistentes.
                                </p>
                            )}
                        </div>

                        {exchange.status === ExchangeStatus.ACCEPTED &&
                            exchange.scheduledAt &&
                            googleCalendarUrl && (
                                <div className="flex flex-wrap gap-2">
                                    <a
                                        href={googleCalendarUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="tap inline-flex items-center gap-1.5 bg-white border border-slate-300 text-slate-700 text-xs font-medium px-3.5 py-2 rounded-lg hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 transition"
                                    >
                                        <span>📅</span>
                                        <span>Añadir a Google Calendar</span>
                                    </a>
                                    <a
                                        href={`/api/exchanges/${exchange.id}/calendar.ics`}
                                        className="tap inline-flex items-center gap-1.5 bg-slate-900 text-white text-xs font-medium px-3.5 py-2 rounded-lg hover:bg-indigo-600 transition"
                                    >
                                        <span>⬇️</span>
                                        <span>Descargar .ics</span>
                                    </a>
                                </div>
                            )}
                    </div>

                    {isActive && !workshop && (
                        <div className="pt-3 border-t border-slate-100">
                            <ScheduleForm
                                key={exchange.scheduledAt?.toISOString() ?? 'unscheduled'}
                                exchangeId={exchange.id}
                                initialScheduledAt={
                                    exchange.scheduledAt?.toISOString() ?? null
                                }
                            />
                        </div>
                    )}
                </div>
            )}

            {/* La explicación completa del fondo, plegada: el resumen va arriba (Hito 5, X-05) */}
            {workshop && (
                <details className="group rounded-2xl border border-violet-200 bg-white shadow-2xs">
                    <summary className="tap-area cursor-pointer list-none flex min-h-11 items-center justify-between gap-3 px-5 py-3 text-sm font-semibold text-violet-900">
                        <span>💜 ¿Por qué una parte va al Fondo Comunitario?</span>
                        <svg
                            aria-hidden="true"
                            viewBox="0 0 20 20"
                            fill="currentColor"
                            className="size-5 shrink-0 transition-transform group-open:rotate-180"
                        >
                            <path
                                fillRule="evenodd"
                                d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.17l3.71-3.94a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
                                clipRule="evenodd"
                            />
                        </svg>
                    </summary>
                    <div className="px-2 pb-2">
                        <CommunityFundExplainer
                            durationHours={workshop.durationHours}
                            maxParticipants={workshop.maxParticipants}
                            bookedCount={workshop.bookedCount}
                            compact
                        />
                    </div>
                </details>
            )}

            {/* Bloque de Valoración (solo visible cuando el intercambio está COMPLETED) */}
            {exchange.status === ExchangeStatus.COMPLETED && (
                <div id="valoracion" className="scroll-mt-24 bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
                    <h2 className="text-base font-bold text-slate-900">
                        Valoración de la experiencia con {otherUserName}
                    </h2>

                    {myReview ? (
                        <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1">
                            <p className="text-xs font-semibold text-emerald-800">
                                Tu valoración enviada: {'⭐'.repeat(myReview.rating)}
                            </p>
                            {myReview.comment && (
                                <p className="text-sm text-slate-700">{myReview.comment}</p>
                            )}
                        </div>
                    ) : (
                        <form action={submitReview.bind(null, exchange.id)} className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <div>
                                    <label htmlFor="exch-rating" className="block text-xs font-medium text-slate-700">
                                        Puntuación (1 a 5)
                                    </label>
                                    <select
                                        id="exch-rating"
                                        name="rating"
                                        defaultValue="5"
                                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                                    >
                                        <option value="5">⭐⭐⭐⭐⭐ (5 - Excelente)</option>
                                        <option value="4">⭐⭐⭐⭐ (4 - Muy bien)</option>
                                        <option value="3">⭐⭐⭐ (3 - Correcto)</option>
                                        <option value="2">⭐⭐ (2 - Mejorable)</option>
                                        <option value="1">⭐ (1 - Mala experiencia)</option>
                                    </select>
                                </div>

                                <div className="sm:col-span-2">
                                    <label htmlFor="exch-comment" className="block text-xs font-medium text-slate-700">
                                        Comentario sobre el intercambio
                                    </label>
                                    <input
                                        id="exch-comment"
                                        name="comment"
                                        type="text"
                                        required
                                        placeholder={`¿Cómo fue la sesión con ${otherUserName}?`}
                                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                                    />
                                </div>
                            </div>

                            <SubmitButton
                                pendingLabel="Publicando…"
                                className="tap bg-indigo-600 text-white text-xs font-medium px-4 py-2 rounded-lg hover:bg-indigo-700 transition cursor-pointer"
                            >
                                Publicar valoración
                            </SubmitButton>
                        </form>
                    )}
                </div>
            )}

            {/* Chat interno del intercambio */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
                <h2 className="text-base font-bold text-slate-900">
                    Chat de coordinación con {otherUserName}
                </h2>

                <div
                    role="log"
                    aria-live="polite"
                    aria-label={`Mensajes con ${otherUserName}`}
                    tabIndex={0}
                    className="space-y-3 max-h-96 overflow-y-auto p-4 bg-slate-50 rounded-xl border border-slate-100"
                >
                    {exchange.messages.length === 0 ? (
                        <p className="text-xs text-slate-600 text-center py-6">
                            {isActive && !workshop ? 'Aún no hay mensajes. Escribe abajo o pulsa «Proponer horario» para que elija un hueco con un clic.' : 'Aún no hay mensajes. Escribe abajo para coordinar la sesión.'}
                        </p>
                    ) : (
                        exchange.messages.map((msg) => {
                            const isMine = msg.senderId === user.id;
                            // Propuesta rápida de horario (Hito 7.2)
                            if (msg.type === 'SCHEDULE_PROPOSAL' && msg.proposalStatus) {
                                return (
                                    <div
                                        key={msg.id}
                                        className={`flex flex-col w-full max-w-sm ${isMine ? 'ml-auto items-end' : 'mr-auto items-start'}`}
                                    >
                                        <span className="text-xs text-slate-500 mb-1">
                                            {isMine ? 'Tú' : msg.sender.name}
                                        </span>
                                        <ScheduleProposalCard
                                            messageId={msg.id}
                                            slots={msg.proposedSlots.map((slot) => ({
                                                iso: slot.toISOString(),
                                                open: isSlotOpen(slot),
                                            }))}
                                            status={msg.proposalStatus}
                                            selectedIso={msg.selectedSlot?.toISOString() ?? null}
                                            isMine={isMine}
                                            canAnswer={isActive && !isMine}
                                            otherUserName={otherUserName}
                                        />
                                    </div>
                                );
                            }
                            return (
                                <div
                                    key={msg.id}
                                    className={`flex flex-col max-w-[80%] ${isMine ? 'ml-auto items-end' : 'mr-auto items-start'
                                        }`}
                                >
                                    <span className="text-xs text-slate-500 mb-1">
                                        {isMine ? 'Tú' : msg.sender.name}
                                    </span>
                                    <div
                                        className={`px-4 py-2.5 rounded-2xl text-sm ${isMine
                                                ? 'bg-indigo-600 text-white rounded-br-xs'
                                                : 'bg-white border border-slate-200 text-slate-800 rounded-bl-xs'
                                            }`}
                                    >
                                        {msg.content}
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                <ChatComposer
                    exchangeId={exchange.id}
                    otherUserName={otherUserName}
                    sendAction={sendMessage.bind(null, exchange.id)}
                    canPropose={isActive && !workshop}
                />
            </div>

            {/* Bloque de Incidencia / Disputa */}
            {exchange.dispute ? (
                <div className="bg-white rounded-2xl border border-red-200 p-6 shadow-2xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-base font-bold text-slate-900">
                            ⚖️ Detalle de la disputa
                        </h2>
                        <StatusBadge badge={DISPUTE_STATUS_LABELS[exchange.dispute.status]} />
                    </div>
                    <p className="text-xs text-slate-500">
                        Abierta por{' '}
                        <span className="font-semibold text-slate-700">
                            {exchange.dispute.openedBy.id === user.id
                                ? 'ti'
                                : exchange.dispute.openedBy.name}
                        </span>
                    </p>
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-700 whitespace-pre-line">
                        {exchange.dispute.reason}
                    </div>
                    {exchange.dispute.status !== DisputeStatus.OPEN && (
                        <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-sm text-slate-700 space-y-1">
                            <p className="text-xs font-semibold text-emerald-900">
                                Resolución administrativa
                                {exchange.dispute.resolvedBy
                                    ? ` (${exchange.dispute.resolvedBy.name})`
                                    : ''}
                            </p>
                            {exchange.dispute.resolutionNote && (
                                <p>{exchange.dispute.resolutionNote}</p>
                            )}
                        </div>
                    )}
                </div>
            ) : (
                isActive && (
                    <details className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs group">
                        <summary className="text-sm font-semibold text-slate-700 hover:text-red-700 cursor-pointer list-none flex min-h-11 items-center justify-between gap-3">
                            <span>
                                ⚠️ ¿Hay algún problema?{' '}
                                {exchange.status === ExchangeStatus.ACCEPTED && canCancel
                                    ? 'Cancelar o abrir una incidencia'
                                    : 'Abrir una incidencia'}
                            </span>
                            {/* Chevron que gira al abrir (Hito 5, X-06) */}
                            <svg
                                aria-hidden="true"
                                viewBox="0 0 20 20"
                                fill="currentColor"
                                className="size-5 shrink-0 text-slate-500 transition-transform group-open:rotate-180"
                            >
                                <path
                                    fillRule="evenodd"
                                    d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.17l3.71-3.94a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
                                    clipRule="evenodd"
                                />
                            </svg>
                        </summary>
                        {exchange.status === ExchangeStatus.ACCEPTED && canCancel && (
                            <form
                                action={cancelExchange.bind(null, exchange.id)}
                                className="mt-4 pt-4 border-t border-slate-100 space-y-2"
                            >
                                <p className="text-xs text-slate-600">
                                    {isRequester
                                        ? `Si ya no vais a hacer la sesión, cancela y recuperarás las horas reservadas (${formatHours(exchange.hoursAmount)}).`
                                        : `Si no puedes hacer la sesión, cancela y ${otherUserName} recuperará sus horas reservadas (${formatHours(exchange.hoursAmount)}).`}
                                </p>
                                <ConfirmButton
                                    className="text-sm font-semibold px-4 py-2 rounded-lg"
                                    question={cancelQuestion}
                                    confirmLabel="Sí, cancelar"
                                    pendingLabel="Cancelando…"
                                >
                                    {workshop ? 'Cancelar mi reserva' : 'Cancelar el intercambio'}
                                </ConfirmButton>
                            </form>
                        )}
                        <form
                            action={openDispute.bind(null, exchange.id)}
                            className="mt-4 pt-4 border-t border-slate-100 space-y-3"
                        >
                            <p className="text-xs text-slate-600">
                                <strong className="text-slate-800">Abrir una incidencia.</strong> Al abrirla, el intercambio pasará a estado{' '}
                                <strong>En disputa</strong> y las{' '}
                                <strong>{formatHoursLong(exchange.hoursAmount)}</strong> reservadas
                                quedarán congeladas hasta que la moderación revise el caso.
                            </p>
                            <div>
                                <label
                                    htmlFor="dispute-reason"
                                    className="block text-xs font-medium text-slate-700 mb-1"
                                >
                                    Describe el motivo de la incidencia (mínimo 10 caracteres)
                                </label>
                                <textarea
                                    id="dispute-reason"
                                    name="reason"
                                    required
                                    minLength={10}
                                    maxLength={1000}
                                    rows={3}
                                    placeholder="Explica qué ha ocurrido (incomparecencia, servicio incompleto, desacuerdo en el alcance...)"
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
                                />
                            </div>
                            <SubmitButton
                                pendingLabel="Enviando…"
                                className="tap bg-red-600 text-white text-xs font-medium px-4 py-2 rounded-lg hover:bg-red-700 transition cursor-pointer"
                            >
                                Abrir incidencia y congelar las horas
                            </SubmitButton>
                        </form>
                    </details>
                )
            )}
        </div>
    );
}

export default function ExchangeRoomPage({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ error?: string; dispute?: string; checkin?: string }>;
}) {
    return (
        <PageShell width="detail">
            <Suspense
                fallback={<DetailSkeleton label="Cargando la sala del intercambio…" />}
            >
                <ExchangeRoomContent params={params} searchParams={searchParams} />
            </Suspense>
        </PageShell>
    );
}