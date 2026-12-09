import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import PageShell from '@/components/PageShell';
import PublishIntentTabs from '@/components/PublishIntentTabs';
import { HELP_REQUEST_CATEGORIES } from '@/lib/help-requests';
import WorkshopForm from './WorkshopForm';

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
                <Link href="/?tab=workshops" className="tap text-sm text-indigo-600 hover:underline">
                    ← Volver a los talleres
                </Link>
                <h1 className="text-2xl font-bold text-slate-900 mt-2">Organizar un taller grupal</h1>
                <p className="text-sm text-slate-500 mt-1">
                    Enseña algo a varias personas a la vez, en una única sesión con fecha y plazas limitadas.
                </p>
            </div>

            <PublishIntentTabs active="workshop" />

            <WorkshopForm categories={HELP_REQUEST_CATEGORIES} />
        </div>
    );
}

export default function NewWorkshopPage() {
    return (
        <PageShell width="form">
            <Suspense fallback={<div className="text-center text-sm text-slate-500">Cargando formulario...</div>}>
                <FormContent />
            </Suspense>
        </PageShell>
    );
}
