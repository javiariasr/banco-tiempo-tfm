import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import PageShell from '@/components/PageShell';
import PageHero from '@/components/PageHero';
import PublishIntentTabs from '@/components/PublishIntentTabs';
import HelpRequestForm from './HelpRequestForm';
import { formatHours } from '@/lib/format';
import { buttonClass } from '@/components/ui/button';
import { FormSkeleton } from '@/components/Skeletons';

async function FormContent() {
    await connection();
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        redirect('/login');
    }

    const dbUser = await prisma.user.findUnique({
        where: { id: user.id },
        select: { availableHours: true },
    });

    const availableHours = dbUser?.availableHours ?? 0;

    return (
        <div className="rounded-3xl border border-line bg-white p-5 sm:p-8 shadow-card space-y-6">
            <PublishIntentTabs active="request" />

            <div className="rounded-2xl border border-brand-100 bg-brand-50 p-4 text-sm text-brand-900 space-y-1">
                <p>
                    <strong>¿Cuándo se reservan tus horas?</strong> Al publicar no se bloquea nada. Las horas
                    se reservan solo cuando aceptas a un ayudante, y se pagan al confirmar el servicio.
                </p>
                <p>
                    Saldo disponible ahora: <strong>{formatHours(availableHours)}</strong>
                </p>
            </div>

            {availableHours < 0.5 ? (
                <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                    <p>Necesitas al menos 0,5 h disponibles para pedir ayuda. Publica un servicio para ganar horas.</p>
                    <Link href="/services/new" className={buttonClass('primary')}>
                        Publicar un servicio
                    </Link>
                </div>
            ) : (
                <HelpRequestForm availableHours={availableHours} />
            )}
        </div>
    );
}

export default function NewHelpRequestPage() {
    return (
        <PageShell width="form" className="space-y-6">
            <PageHero
                title="Pedir ayuda"
                description="Cuenta qué necesitas y cuántas horas ofreces. La comunidad se ofrecerá y tú eliges a quién."
                back={{ href: '/?tab=requests', label: 'Volver al tablón' }}
            />
            <Suspense fallback={<FormSkeleton />}>
                <FormContent />
            </Suspense>
        </PageShell>
    );
}
