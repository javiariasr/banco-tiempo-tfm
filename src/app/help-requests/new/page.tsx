import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import Navbar from '@/components/Navbar';
import PublishIntentTabs from '@/components/PublishIntentTabs';
import HelpRequestForm from './HelpRequestForm';
import { formatHours } from '@/lib/format';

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
        <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs space-y-6">
            <div>
                <Link href="/?tab=requests" className="tap text-sm text-indigo-600 hover:underline">
                    ← Volver al tablón
                </Link>
                <h1 className="text-2xl font-bold text-slate-900 mt-2">Publicar una petición de ayuda</h1>
                <p className="text-sm text-slate-500 mt-1">
                    Cuenta qué necesitas y cuántas horas ofreces. La comunidad se ofrecerá y tú eliges a quién.
                </p>
            </div>

            <PublishIntentTabs active="request" />

            <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-100 text-xs text-indigo-900 space-y-1">
                <p>
                    <strong>¿Cuándo se reservan tus horas?</strong> Al publicar no se bloquea nada. Las horas
                    se reservan solo cuando aceptas a un ayudante, y se pagan al confirmar el servicio.
                </p>
                <p>
                    Saldo disponible ahora: <strong>{formatHours(availableHours)}</strong>
                </p>
            </div>

            {availableHours < 0.5 ? (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-800">
                    Necesitas al menos 0,5 h disponibles para pedir ayuda. Publica un servicio para ganar horas.
                </div>
            ) : (
                <HelpRequestForm availableHours={availableHours} />
            )}
        </div>
    );
}

export default function NewHelpRequestPage() {
    return (
        <div className="min-h-screen bg-slate-50">
            <Suspense fallback={<div className="h-16 bg-white border-b border-slate-200" />}>
                <Navbar />
            </Suspense>

            <main id="main" tabIndex={-1} className="px-4 py-8">
                <Suspense fallback={<div className="text-center text-sm text-slate-500">Cargando formulario...</div>}>
                    <FormContent />
                </Suspense>
            </main>
        </div>
    );
}
