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
import {
    BadgeCheck,
    CalendarDays,
    CalendarPlus,
    CheckCircle2,
    ChevronDown,
    Clock,
    Download,
    HandHelping,
    Star,
    Users,
} from 'lucide-react';
import DetailHero, { HeroChip, HeroFact } from '@/components/DetailHero';
import RatingField from '@/components/RatingField';
import { Stars } from '@/components/ReviewItem';
import { buttonClass } from '@/components/ui/button';
import { HeroDetailSkeleton } from '@/components/Skeletons';
import { EXCHANGE_STATUS_BADGES } from '@/lib/exchange-status';
import StatusBadge from '@/components/StatusBadge';
import { TEXT_LIMITS } from '@/lib/text-limits';


const DISPUTE_STATUS_LABELS: Record<DisputeStatus, { label: string; style: string }> = {
    OPEN: { label: 'En revisión por administración', style: 'bg-red-100 text-red-800' },
    RESOLVED_REFUND: { label: 'Resuelta: Reembolso 100 % al solicitante', style: 'bg-slate-100 text-slate-800' },
    RESOLVED_RELEASE: { label: 'Resuelta: Liberación 100 % al proveedor', style: 'bg-emerald-100 text-emerald-800' },
    RESOLVED_SPLIT: { label: 'Resuelta: Reparto equitativo 50 / 50', style: 'bg-brand-100 text-brand-800' },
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

    const showAside = isActive || Boolean(exchange.scheduledAt) || Boolean(workshop);

    return (
        <div className="space-y-6">
            {error && (
                <Alert variant="error">
                    {error}
                </Alert>
            )}

            {checkinNotice === 'ok' && exchange.status === ExchangeStatus.COMPLETED && (
                <Alert variant="success">
                    Sesión confirmada en persona. {isRequester ? `Se han pagado ${formatHours(exchange.hoursAmount)} a ${exchange.provider.name}.` : `Has recibido ${formatHours(exchange.hoursAmount)}.`}
                </Alert>
            )}

            {disputeNotice === 'opened' && (
                <Alert variant="info">
                    Se ha registrado la incidencia. Las horas reservadas quedan congeladas hasta que la moderación resuelva el caso.
                </Alert>
            )}

            <DetailHero
                backHref="/exchanges"
                backLabel="Volver a mis intercambios"
                title={getExchangeTitle(exchange)}
                chips={
                    <>
                        <StatusBadge badge={badge} />
                        {exchange.inPersonVerifiedAt && <HeroChip icon={BadgeCheck}>Confirmado en persona</HeroChip>}
                        {exchange.helpRequest && (
                            <Link href={`/help-requests/${exchange.helpRequest.id}`} className="tap-area rounded-full hover:underline">
                                <HeroChip icon={HandHelping}>Desde «Busco ayuda»</HeroChip>
                            </Link>
                        )}
                        {exchange.workshop && (
                            <Link href={`/workshops/${exchange.workshop.id}`} className="tap-area rounded-full hover:underline">
                                <HeroChip icon={Users}>Taller grupal</HeroChip>
                            </Link>
                        )}
                    </>
                }
                facts={
                    <>
                        <HeroFact icon={Clock}>
                            <strong>{exchangeHoursLabel(exchange.status, exchange.hoursAmount)}</strong>
                        </HeroFact>
                        {formattedScheduledAt && <HeroFact icon={CalendarDays}>{formattedScheduledAt}</HeroFact>}
                    </>
                }
                person={{
                    id: isRequester ? exchange.providerId : exchange.requesterId,
                    name: otherUserName,
                    detail: workshop ? (isRequester ? 'Ponente' : 'Asistente') : isRequester ? 'Ofrece la ayuda' : 'Solicita la ayuda',
                }}
            />

            {/* Pasos y acciones */}
            <div className="bg-white rounded-3xl border border-line p-5 sm:p-8 shadow-card space-y-5">
                <ExchangeTimeline steps={timeline} />

                <NextStepBox step={nextStep}>
                    {isProvider && exchange.status === ExchangeStatus.PENDING && (
                        <>
                            <form action={acceptExchange.bind(null, exchange.id)}>
                                <SubmitButton
                                    pendingLabel="Aceptando…"
                                    className={buttonClass('primary')}
                                >
                                    Aceptar solicitud
                                </SubmitButton>
                            </form>
                            <form action={cancelExchange.bind(null, exchange.id)}>
                                <ConfirmButton
                                    className="inline-flex items-center gap-2 text-sm font-semibold px-4 py-2.5 rounded-xl"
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
                                className="inline-flex items-center gap-2 text-sm font-semibold px-4 py-2.5 rounded-xl"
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
                                className="inline-flex items-center gap-2 text-sm font-semibold px-4 py-2.5 rounded-xl"
                                question={completeQuestion}
                                confirmLabel="Sí, pagar"
                                pendingLabel="Pagando…"
                            >
                                <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />
                                {workshop ? 'Confirmar asistencia y pagar' : 'Confirmar entrega y pagar'}
                            </ConfirmButton>
                        </form>
                    )}

                    {exchange.status === ExchangeStatus.COMPLETED && !myReview && (
                        <a
                            href="#valoracion"
                            className={buttonClass('primary')}
                        >
                            <Star aria-hidden="true" className="size-4 shrink-0" />
                            Valorar ahora
                        </a>
                    )}
                </NextStepBox>

                <p className="text-sm text-slate-600">
                    {exchangeHoursLabel(exchange.status, exchange.hoursAmount)}.{' '}
                    <HoursExplainer id="exchange" label="¿Qué significa?" />
                </p>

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
                    <div className="rounded-2xl bg-violet-50 border border-violet-200 p-4 text-sm text-slate-700 space-y-1.5">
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

            {/* En el móvil, la agenda va antes que el chat; en el ordenador, a su derecha */}
            <div className={`grid gap-6 ${showAside ? 'lg:grid-cols-[minmax(0,1fr)_22rem]' : ''}`}>
                {showAside && (
                <aside className="min-w-0 space-y-6 lg:order-last">
                    {/* Agenda y exportación a calendario */}
                    {(isActive || exchange.scheduledAt) && (
                        <div className="bg-white rounded-3xl border border-line p-5 sm:p-6 shadow-card space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <h2 className="text-lg font-bold tracking-tight text-ink">
                                        Agenda de la sesión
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
                                        <p className="text-xs text-slate-600 mt-1">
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
                                                className={buttonClass('secondary', 'sm')}
                                            >
                                                <CalendarPlus aria-hidden="true" className="size-4 shrink-0" />
                                                <span>Añadir a Google Calendar</span>
                                            </a>
                                            <a
                                                href={`/api/exchanges/${exchange.id}/calendar.ics`}
                                                className={buttonClass('secondary', 'sm')}
                                            >
                                                <Download aria-hidden="true" className="size-4 shrink-0" />
                                                <span>Descargar .ics</span>
                                            </a>
                                        </div>
                                    )}
                            </div>

                            {isActive && !workshop && (
                                <div className="pt-3 border-t border-line">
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
                        <details className="group rounded-3xl border border-violet-200 bg-white shadow-card">
                            <summary className="tap-area cursor-pointer list-none flex min-h-11 items-center justify-between gap-3 px-5 py-3 text-sm font-semibold text-violet-900">
                                <span>¿Por qué una parte va al Fondo Comunitario?</span>
                                <ChevronDown aria-hidden="true" className="size-5 shrink-0 text-slate-600 transition-transform group-open:rotate-180" />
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
                </aside>
                )}

                <div className="min-w-0 space-y-6">
                    {/* Bloque de Valoración (solo visible cuando el intercambio está COMPLETED) */}
                    {exchange.status === ExchangeStatus.COMPLETED && (
                        <div id="valoracion" className="scroll-mt-24 bg-white rounded-3xl border border-line p-5 sm:p-6 shadow-card space-y-4">
                            <h2 className="text-lg font-bold tracking-tight text-ink">
                                Valoración de la experiencia con {otherUserName}
                            </h2>

                            {myReview ? (
                                <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1">
                                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-emerald-800">
                                        Tu valoración enviada: <Stars value={myReview.rating} />
                                    </p>
                                    {myReview.comment && (
                                        <p className="text-sm text-slate-700">{myReview.comment}</p>
                                    )}
                                </div>
                            ) : (
                                <form action={submitReview.bind(null, exchange.id)} className="space-y-4">
                                    <RatingField name="rating" />
                                    <div>
                                            <label htmlFor="exch-comment" className="block text-xs font-medium text-slate-700">
                                                Comentario sobre el intercambio
                                            </label>
                                            <input
                                                id="exch-comment"
                                                name="comment"
                                                type="text"
                                                required
                                                maxLength={TEXT_LIMITS.reviewComment}
                                                placeholder={`¿Cómo fue la sesión con ${otherUserName}?`}
                                                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                                            />
                                        </div>

                                    <SubmitButton
                                        pendingLabel="Publicando…"
                                        className={buttonClass('primary')}
                                    >
                                        Publicar valoración
                                    </SubmitButton>
                                </form>
                            )}
                        </div>
                    )}

                    {/* Chat interno del intercambio */}
                    <div className="bg-white rounded-3xl border border-line p-5 sm:p-6 shadow-card space-y-4">
                        <h2 className="text-lg font-bold tracking-tight text-ink">
                            Chat de coordinación con {otherUserName}
                        </h2>

                        <div
                            role="log"
                            aria-live="polite"
                            aria-label={`Mensajes con ${otherUserName}`}
                            tabIndex={0}
                            className="space-y-3 max-h-[28rem] overflow-y-auto p-4 bg-canvas rounded-2xl border border-line"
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
                                                <span className="text-xs text-slate-600 mb-1">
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
                                            <span className="text-xs text-slate-600 mb-1">
                                                {isMine ? 'Tú' : msg.sender.name}
                                            </span>
                                            <div
                                                className={`max-w-full break-words whitespace-pre-line px-4 py-2.5 rounded-2xl text-sm ${isMine
                                                        ? 'bg-brand-600 text-white rounded-br-xs'
                                                        : 'bg-white border border-line text-slate-800 rounded-bl-xs'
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
                        <div className="bg-white rounded-3xl border border-red-200 p-5 sm:p-6 shadow-card space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h2 className="text-lg font-bold tracking-tight text-ink">
                                    Detalle de la disputa
                                </h2>
                                <StatusBadge badge={DISPUTE_STATUS_LABELS[exchange.dispute.status]} />
                            </div>
                            <p className="text-xs text-slate-600">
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
                            <details className="bg-white rounded-3xl border border-line px-5 py-3 sm:px-6 shadow-card group">
                                <summary className="text-sm font-semibold text-slate-700 hover:text-red-700 cursor-pointer list-none flex min-h-11 items-center justify-between gap-3">
                                    <span>
                                        ¿Hay algún problema?{' '}
                                        {exchange.status === ExchangeStatus.ACCEPTED && canCancel
                                            ? 'Cancelar o abrir una incidencia'
                                            : 'Abrir una incidencia'}
                                    </span>
                                    {/* Chevron que gira al abrir (Hito 5, X-06) */}
                                    <ChevronDown aria-hidden="true" className="size-5 shrink-0 text-slate-600 transition-transform group-open:rotate-180" />
                                </summary>
                                {exchange.status === ExchangeStatus.ACCEPTED && canCancel && (
                                    <form
                                        action={cancelExchange.bind(null, exchange.id)}
                                        className="mt-4 pt-4 border-t border-line space-y-2"
                                    >
                                        <p className="text-xs text-slate-600">
                                            {isRequester
                                                ? `Si ya no vais a hacer la sesión, cancela y recuperarás las horas reservadas (${formatHours(exchange.hoursAmount)}).`
                                                : `Si no puedes hacer la sesión, cancela y ${otherUserName} recuperará sus horas reservadas (${formatHours(exchange.hoursAmount)}).`}
                                        </p>
                                        <ConfirmButton
                                            className="inline-flex items-center gap-2 text-sm font-semibold px-4 py-2.5 rounded-xl"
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
                                    className="mt-4 pt-4 border-t border-line space-y-3"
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
                                            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
                                        />
                                    </div>
                                    <SubmitButton
                                        pendingLabel="Enviando…"
                                        className="tap rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 cursor-pointer"
                                    >
                                        Abrir incidencia y congelar las horas
                                    </SubmitButton>
                                </form>
                            </details>
                        )
                    )}
                </div>
            </div>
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
        <PageShell width="list">
            <Suspense
                fallback={<HeroDetailSkeleton label="Cargando la sala del intercambio…" />}
            >
                <ExchangeRoomContent params={params} searchParams={searchParams} />
            </Suspense>
        </PageShell>
    );
}