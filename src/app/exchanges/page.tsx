import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { ExchangeStatus, HelpOfferStatus, HelpRequestStatus } from '@prisma/client';
import { ArrowRight, CheckCircle2, ChevronDown, CircleArrowRight, HandHelping, Users } from 'lucide-react';
import PageShell from '@/components/PageShell';
import { getPendingReminderInfo } from '@/lib/exchange-reminders';
import { acceptExchange, completeExchange } from './actions';
import {
    exchangeOriginSelect,
    getExchangeTitle,
    isHelpRequestExchange,
    isWorkshopExchange,
} from '@/lib/exchange-display';
import { hasStarted } from '@/lib/workshops';
import { HELP_OFFER_STATUS_BADGES, HELP_REQUEST_STATUS_BADGES } from '@/lib/help-requests';
import { formatHours } from '@/lib/format';
import ConfirmButton from '@/components/ConfirmButton';
import SubmitButton from '@/components/SubmitButton';
import MyBalance from '@/components/MyBalance';
import PageHero from '@/components/PageHero';
import Avatar from '@/components/ui/Avatar';
import Chip from '@/components/ui/Chip';
import { buttonClass } from '@/components/ui/button';
import { MINUS, TRANSACTION_LABELS, displayTransactionDescription, exchangeHoursLabel, transferCounterpartPrefix } from '@/lib/hours-vocabulary';
import { getNextStep } from '@/lib/exchange-steps';
import { ListSkeleton } from '@/components/Skeletons';
import { EXCHANGE_STATUS_BADGES } from '@/lib/exchange-status';
import StatusBadge from '@/components/StatusBadge';

async function ExchangesDashboard() {
    await connection();
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) redirect('/login');

    const [exchanges, transactions, myHelpRequests, myHelpOffers] = await Promise.all([
        prisma.exchange.findMany({
            where: {
                OR: [{ requesterId: user.id }, { providerId: user.id }],
            },
            include: {
                ...exchangeOriginSelect,
                requester: { select: { id: true, name: true } },
                provider: { select: { id: true, name: true } },
                reviews: {
                    where: { authorId: user.id },
                    select: { id: true },
                },
            },
            orderBy: { createdAt: 'desc' },
        }),
        prisma.transaction.findMany({
            where: { userId: user.id },
            include: { counterpart: { select: { id: true, name: true } } },
            orderBy: { createdAt: 'desc' },
            take: 15,
        }),
        // Tablón «Busco ayuda»: mis peticiones aún vivas y mis ofertas pendientes
        prisma.helpRequest.findMany({
            where: {
                requesterId: user.id,
                status: { in: [HelpRequestStatus.OPEN, HelpRequestStatus.MATCHED] },
            },
            select: {
                id: true,
                title: true,
                status: true,
                hoursOffered: true,
                _count: { select: { offers: { where: { status: HelpOfferStatus.PENDING } } } },
            },
            orderBy: { createdAt: 'desc' },
        }),
        prisma.helpOffer.findMany({
            where: {
                helperId: user.id,
                status: HelpOfferStatus.PENDING,
                request: { status: HelpRequestStatus.OPEN },
            },
            select: {
                id: true,
                status: true,
                request: { select: { id: true, title: true, hoursOffered: true } },
            },
            orderBy: { createdAt: 'desc' },
        }),
    ]);

    // Tarjetas con su próximo paso, agrupadas por lo que piden (Hito 5, X-02)
    const now = new Date();
    const cards = exchanges.map((ex) => {
        const isRequester = ex.requesterId === user.id;
        const isWorkshop = isWorkshopExchange(ex);
        const workshopStarted = isWorkshop && ex.scheduledAt ? hasStarted(ex.scheduledAt, now) : false;
        const { isOver72h, elapsedLabel } = getPendingReminderInfo(ex.status, ex.createdAt);
        const otherName = isRequester ? ex.provider.name : ex.requester.name;
        const nextStep = getNextStep({
            status: ex.status,
            hoursAmount: ex.hoursAmount,
            scheduledAt: ex.scheduledAt,
            isRequester,
            otherName,
            isWorkshop,
            workshopStarted,
            stalePendingLabel: isOver72h ? elapsedLabel : null,
            hasMyReview: ex.reviews.length > 0,
            now,
        });
        // Acción rápida en la tarjeta solo cuando toca ahora; el resto, en la sala
        const quickAccept = !isRequester && ex.status === ExchangeStatus.PENDING;
        const quickComplete =
            isRequester &&
            ex.status === ExchangeStatus.ACCEPTED &&
            (isWorkshop ? workshopStarted : Boolean(ex.scheduledAt && ex.scheduledAt <= now));
        return { ex, isRequester, isWorkshop, otherName, nextStep, quickAccept, quickComplete };
    });
    const needsAction = cards.filter((c) => c.nextStep.tone === 'action');
    const inProgress = cards.filter(
        (c) =>
            c.nextStep.tone !== 'action' &&
            (c.ex.status === ExchangeStatus.PENDING ||
                c.ex.status === ExchangeStatus.ACCEPTED ||
                c.ex.status === ExchangeStatus.DISPUTED)
    );
    const history = cards.filter((c) => !needsAction.includes(c) && !inProgress.includes(c));

    const renderCard = ({ ex, isRequester, isWorkshop, otherName, nextStep, quickAccept, quickComplete }: (typeof cards)[number]) => {
        const badge = EXCHANGE_STATUS_BADGES[ex.status];
        const hoursLabel = formatHours(ex.hoursAmount);
        const completeQuestion = isWorkshop
            ? `¿Confirmas que el taller se ha celebrado? Se pagarán las horas reservadas (${hoursLabel}) y no se puede deshacer.`
            : `¿Confirmas que ${otherName} ha realizado el servicio? Se le pagarán las horas reservadas (${hoursLabel}) y no se puede deshacer.`;
        return (
            <article
                key={ex.id}
                className="relative bg-white rounded-2xl border border-line p-5 shadow-card space-y-3 hover:border-brand-200 hover:shadow-lift transition"
            >
                <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge badge={badge} />
                    {isHelpRequestExchange(ex) && (
                        <Chip tone="rose" icon={HandHelping}>
                            Busco ayuda
                        </Chip>
                    )}
                    {isWorkshop && (
                        <Chip tone="violet" icon={Users}>
                            Taller
                        </Chip>
                    )}
                </div>
                <div className="flex items-start gap-3">
                    <Avatar name={otherName} />
                    <div className="min-w-0">
                    <h3 className="text-base font-bold leading-snug tracking-tight text-ink">
                        {/* Enlace «estirado»: toda la tarjeta abre la sala; los botones quedan por encima */}
                        <Link
                            href={`/exchanges/${ex.id}`}
                            className="after:absolute after:inset-0 after:rounded-2xl hover:text-brand-700"
                        >
                            {getExchangeTitle(ex)}
                        </Link>
                    </h3>
                    <p className="text-sm text-slate-600 mt-0.5">
                        {isWorkshop
                            ? isRequester
                                ? `Taller de ${ex.provider.name}`
                                : `Reserva de ${ex.requester.name}`
                            : isRequester
                              ? `Solicitado a ${ex.provider.name}`
                              : `Solicitado por ${ex.requester.name}`}
                        {' · '}
                        <span className="font-semibold text-slate-700">{exchangeHoursLabel(ex.status, ex.hoursAmount)}</span>
                    </p>
                    </div>
                </div>
                <p
                    className={`flex items-start gap-2 rounded-xl px-3 py-2 text-sm ${
                        nextStep.tone === 'action' ? 'bg-brand-50 font-semibold text-brand-800' : 'bg-canvas text-slate-700'
                    }`}
                >
                    {nextStep.tone === 'action' && (
                        <CircleArrowRight aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                    )}
                    {nextStep.title}
                </p>
                {(quickAccept || quickComplete) && (
                    <div className="relative z-10 flex flex-wrap gap-2 pt-1">
                        {quickAccept && (
                            <form action={acceptExchange.bind(null, ex.id)}>
                                <SubmitButton
                                    pendingLabel="Aceptando…"
                                    className={buttonClass('primary')}
                                >
                                    Aceptar solicitud
                                </SubmitButton>
                            </form>
                        )}
                        {quickComplete && (
                            <form action={completeExchange.bind(null, ex.id)}>
                                <ConfirmButton
                                    tone="primary"
                                    className="inline-flex items-center gap-2 text-sm font-semibold px-4 py-2.5 rounded-xl"
                                    question={completeQuestion}
                                    confirmLabel="Sí, pagar"
                                    pendingLabel="Pagando…"
                                >
                                    <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />
                                    {isWorkshop ? 'Confirmar asistencia y pagar' : 'Confirmar entrega y pagar'}
                                </ConfirmButton>
                            </form>
                        )}
                    </div>
                )}
            </article>
        );
    };

    return (
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
                {/* Columna izquierda (2/3): Listado de Intercambios */}
                <div className="min-w-0 space-y-4">
                    {(myHelpRequests.length > 0 || myHelpOffers.length > 0) && (
                        <div className="bg-white rounded-3xl border border-line p-6 shadow-card space-y-4">
                            <h2 className="text-lg font-bold tracking-tight text-ink">Tablón «Busco ayuda»</h2>

                            {myHelpRequests.length > 0 && (
                                <div className="space-y-2">
                                    <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
                                        Mis peticiones
                                    </p>
                                    <ul className="divide-y divide-slate-100">
                                        {myHelpRequests.map((req) => {
                                            const statusBadge = HELP_REQUEST_STATUS_BADGES[req.status];
                                            const pending =
                                                req.status === HelpRequestStatus.OPEN ? req._count.offers : 0;
                                            return (
                                                <li key={req.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                                                    <Link
                                                        href={`/help-requests/${req.id}`}
                                                        className="tap flex items-center min-w-0 max-w-full text-sm font-medium text-slate-800 hover:text-brand-600"
                                                    >
                                                        <span className="truncate">{req.title}</span>
                                                        <span className="ml-1 shrink-0 text-xs text-slate-600">
                                                            ({formatHours(req.hoursOffered)})
                                                        </span>
                                                    </Link>
                                                    <div className="flex items-center gap-2">
                                                        {pending > 0 && (
                                                            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-400 text-amber-950">
                                                                {pending} {pending === 1 ? 'oferta' : 'ofertas'} por revisar
                                                            </span>
                                                        )}
                                                        <StatusBadge badge={statusBadge} size="sm" />
                                                    </div>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                </div>
                            )}

                            {myHelpOffers.length > 0 && (
                                <div className="space-y-2">
                                    <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
                                        Me he ofrecido a ayudar
                                    </p>
                                    <ul className="divide-y divide-slate-100">
                                        {myHelpOffers.map((offer) => (
                                            <li key={offer.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                                                <Link
                                                    href={`/help-requests/${offer.request.id}`}
                                                    className="tap flex items-center min-w-0 max-w-full text-sm font-medium text-slate-800 hover:text-brand-600"
                                                >
                                                    <span className="truncate">{offer.request.title}</span>
                                                    <span className="ml-1 shrink-0 text-xs text-slate-600">
                                                        ({formatHours(offer.request.hoursOffered)})
                                                    </span>
                                                </Link>
                                                <StatusBadge badge={HELP_OFFER_STATUS_BADGES[offer.status]} size="sm" />
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </div>
                    )}

                    <h2 className="text-lg font-bold tracking-tight text-ink">Actividad de intercambios</h2>

                    {exchanges.length === 0 ? (
                        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center space-y-3">
                            <p className="text-slate-600 font-medium">Aún no tienes intercambios.</p>
                            <Link href="/" className={buttonClass('primary')}>
                                Explorar el catálogo <ArrowRight aria-hidden="true" className="size-4" />
                            </Link>
                        </div>
                    ) : (
                        <div className="space-y-6">
                            {needsAction.length > 0 && (
                                <section aria-labelledby="ex-action" className="space-y-3">
                                    <h3 id="ex-action" className="text-sm font-bold text-brand-800 uppercase tracking-wider">
                                        Requieren tu acción ({needsAction.length})
                                    </h3>
                                    {needsAction.map(renderCard)}
                                </section>
                            )}
                            {inProgress.length > 0 && (
                                <section aria-labelledby="ex-progress" className="space-y-3">
                                    <h3 id="ex-progress" className="text-sm font-bold text-slate-700 uppercase tracking-wider">
                                        En curso ({inProgress.length})
                                    </h3>
                                    {inProgress.map(renderCard)}
                                </section>
                            )}
                            {history.length > 0 && (
                                <details className="group space-y-3">
                                    <summary className="tap-area cursor-pointer list-none flex min-h-11 items-center justify-between gap-3 text-sm font-bold text-slate-700 uppercase tracking-wider">
                                        <span>Historial ({history.length})</span>
                                        <span className="inline-flex items-center gap-1 text-sm font-semibold normal-case tracking-normal text-brand-700">
                                            <span className="group-open:hidden">Ver</span>
                                            <span className="hidden group-open:inline">Ocultar</span>
                                            <ChevronDown aria-hidden="true" className="size-4 transition-transform group-open:rotate-180" />
                                        </span>
                                    </summary>
                                    <div className="space-y-3 pt-1">{history.map(renderCard)}</div>
                                </details>
                            )}
                        </div>
                    )}
                </div>

                {/* Columna derecha (1/3): Libro Contable */}
                <div className="space-y-4">
                    <h2 className="text-lg font-bold tracking-tight text-ink">Extracto de horas</h2>

                    <div className="bg-white rounded-3xl border border-line divide-y divide-line shadow-card">
                        {transactions.length === 0 ? (
                            <p className="p-6 text-sm text-slate-600">Sin movimientos registrados.</p>
                        ) : (
                            transactions.map((tx) => {
                                const meta = TRANSACTION_LABELS[tx.type];
                                return (
                                    <div key={tx.id} className="p-4 flex items-start justify-between gap-3">
                                        <div className="space-y-0.5">
                                            <p className="text-sm font-semibold text-ink">{meta.label}</p>
                                            {tx.counterpart && (
                                                <p className="text-xs text-slate-600">
                                                    {transferCounterpartPrefix(tx.type)}{' '}
                                                    <Link href={`/users/${tx.counterpart.id}`} className="font-medium text-slate-800 hover:text-brand-700 hover:underline">
                                                        {tx.counterpart.name}
                                                    </Link>
                                                </p>
                                            )}
                                            <p className="text-xs text-slate-600 line-clamp-2">
                                                {tx.exchangeId ? (
                                                    <Link href={`/exchanges/${tx.exchangeId}`} className="hover:text-brand-700 hover:underline">
                                                        {displayTransactionDescription(tx.description, tx.type)}
                                                    </Link>
                                                ) : (
                                                    displayTransactionDescription(tx.description, tx.type)
                                                )}
                                            </p>
                                            <p className="text-xs text-slate-600">
                                                {new Date(tx.createdAt).toLocaleDateString('es-ES', {
                                                    day: '2-digit',
                                                    month: 'short',
                                                    hour: '2-digit',
                                                    minute: '2-digit',
                                                    timeZone: 'Europe/Madrid',
                                                })}
                                            </p>
                                        </div>
                                        <span className={`text-sm font-bold whitespace-nowrap ${meta.outgoing ? 'text-rose-700' : 'text-emerald-700'}`}>
                                            {meta.outgoing ? MINUS : '+'}
                                            {formatHours(tx.amount)}
                                        </span>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            </div>
    );
}

export default function ExchangesPage() {
    return (
        <PageShell width="list" className="space-y-6 sm:space-y-8">
            <PageHero
                title="Mis intercambios"
                description="Responde a tus solicitudes, confirma lo que ya se ha hecho y consulta tus movimientos de horas."
            >
                <MyBalance explainerId="exchanges" />
            </PageHero>
            <Suspense fallback={<ListSkeleton label="Cargando tus intercambios…" withTitle={false} />}>
                <ExchangesDashboard />
            </Suspense>
        </PageShell>
    );
}