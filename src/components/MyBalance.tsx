import { Suspense } from 'react';
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import BalanceSummary from '@/components/BalanceSummary';

/** Saldo de quien mira, para la cabecera. Reserva su hueco mientras llega (CLS). */
export default function MyBalance({ explainerId }: { explainerId: string }) {
    return (
        <Suspense fallback={<div aria-hidden="true" className="h-24 rounded-2xl bg-white/20 lg:w-[26rem]" />}>
            <Balance explainerId={explainerId} />
        </Suspense>
    );
}

async function Balance({ explainerId }: { explainerId: string }) {
    await connection();
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    const me =
        user &&
        (await prisma.user.findUnique({
            where: { id: user.id },
            select: { availableHours: true, heldHours: true, ratingAvg: true, ratingCount: true },
        }));
    // Sin sesión no se pinta nada: el contenido de la página ya redirige a /login
    if (!me) return null;
    return (
        <BalanceSummary
            availableHours={me.availableHours}
            heldHours={me.heldHours}
            rating={{ avg: me.ratingAvg, count: me.ratingCount }}
            explainerId={explainerId}
        />
    );
}
