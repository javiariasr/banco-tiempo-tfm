import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { connection } from 'next/server';
import { MapPin } from 'lucide-react';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import PageShell from '@/components/PageShell';
import Alert from '@/components/Alert';
import ConfirmButton from '@/components/ConfirmButton';
import { DetailSkeleton } from '@/components/Skeletons';
import { exchangeOriginSelect, getExchangeTitle } from '@/lib/exchange-display';
import { isCheckinActive, isCheckinEligible } from '@/lib/checkin';
import { formatHours } from '@/lib/format';
import { confirmCheckinByToken } from '../checkin-actions';

export const metadata: Metadata = {
    title: 'Confirmar en persona · ChronoShare',
};

/**
 * Destino del QR de cierre presencial (Hito 6.5). Abrir el enlace no cambia
 * nada (un GET no debe mover horas, y los navegadores o lectores de QR pueden
 * precargarlo): la persona ve qué va a confirmar y lo hace con un botón.
 */
async function CheckinContent({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ token?: string; error?: string }>;
}) {
    await connection();
    const { id } = await params;
    const { token, error } = await searchParams;

    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        const next = `/exchanges/${id}/checkin${token ? `?token=${encodeURIComponent(token)}` : ''}`;
        redirect(`/login?next=${encodeURIComponent(next)}`);
    }

    const exchange = await prisma.exchange.findUnique({
        where: { id },
        include: {
            ...exchangeOriginSelect,
            requester: { select: { name: true } },
            provider: { select: { name: true } },
        },
    });
    if (!exchange) notFound();

    const title = getExchangeTitle(exchange);
    const backLink = (
        <Link href={`/exchanges/${id}`} className="tap inline-block text-sm font-medium text-brand-700 hover:underline">
            Ir al intercambio
        </Link>
    );

    let problem: string | null = error ?? null;
    if (!problem) {
        if (exchange.requesterId !== user.id) {
            problem =
                exchange.providerId === user.id
                    ? `Este QR lo tiene que escanear ${exchange.requester.name} con su móvil, desde su cuenta.`
                    : 'Este QR no corresponde a ninguno de tus intercambios.';
        } else if (!isCheckinEligible(exchange)) {
            problem = 'Este intercambio ya no está pendiente de confirmar.';
        } else if (!token || !isCheckinActive(exchange)) {
            problem = `El QR ha caducado. Pide a ${exchange.provider.name} que genere uno nuevo, o escribe su código en la página del intercambio.`;
        }
    }

    return (
        <article className="bg-white rounded-3xl border border-line p-6 sm:p-8 shadow-card space-y-5">
            <div className="space-y-1">
                <p className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
                    <MapPin aria-hidden="true" className="size-4" />
                    Cierre presencial
                </p>
                <h1 className="text-2xl font-extrabold tracking-tight text-ink">{title}</h1>
                <p className="text-sm text-slate-600">
                    Con {exchange.provider.name} · {formatHours(exchange.hoursAmount)} reservadas
                </p>
            </div>

            {problem ? (
                <div className="space-y-3">
                    <Alert variant="error">{problem}</Alert>
                    {backLink}
                </div>
            ) : (
                <form action={confirmCheckinByToken.bind(null, id, token!)} className="space-y-3">
                    <p className="text-sm text-slate-700">
                        Si la sesión ya se ha hecho, confírmalo aquí: se pagarán las horas reservadas a{' '}
                        {exchange.provider.name} y quedará constancia de que os visteis en persona.
                    </p>
                    <ConfirmButton
                        tone="primary"
                        className="text-sm font-semibold px-4 py-2.5 rounded-xl"
                        question={`¿Confirmas que la sesión con ${exchange.provider.name} se ha hecho? Se le pagarán ${formatHours(exchange.hoursAmount)} y no se puede deshacer.`}
                        confirmLabel="Sí, confirmar y pagar"
                        pendingLabel="Pagando…"
                    >
                        Confirmar la sesión
                    </ConfirmButton>
                    <div>{backLink}</div>
                </form>
            )}
        </article>
    );
}

export default function CheckinPage({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ token?: string; error?: string }>;
}) {
    return (
        <PageShell width="form">
            <Suspense fallback={<DetailSkeleton label="Cargando…" />}>
                <CheckinContent params={params} searchParams={searchParams} />
            </Suspense>
        </PageShell>
    );
}
