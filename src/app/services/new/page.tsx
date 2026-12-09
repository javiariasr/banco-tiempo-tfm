import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import PageShell from '@/components/PageShell';
import PublishIntentTabs from '@/components/PublishIntentTabs';
import NewServiceForm from './NewServiceForm';

async function FormContent() {
    await connection();
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        redirect('/login');
    }

    return (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs space-y-6">
            <div>
                <Link href="/" className="tap text-sm text-indigo-600 hover:underline">
                    ← Volver al catálogo
                </Link>
                <h1 className="text-2xl font-bold text-slate-900 mt-2">Publicar un nuevo servicio</h1>
                <p className="text-sm text-slate-500 mt-1">
                    Ofrece tus conocimientos o ayuda a la comunidad y gana horas en tu monedero.
                </p>
            </div>

            <PublishIntentTabs active="offer" />

            <NewServiceForm />
        </div>
    );
}

export default function NewServicePage() {
    return (
        <PageShell width="form">
            <Suspense fallback={<div className="text-center text-sm text-slate-500">Cargando formulario...</div>}>
                <FormContent />
            </Suspense>
        </PageShell>
    );
}