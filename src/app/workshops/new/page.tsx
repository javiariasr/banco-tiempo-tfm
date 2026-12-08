import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import Navbar from '@/components/Navbar';
import PublishIntentTabs from '@/components/PublishIntentTabs';
import { HELP_REQUEST_CATEGORIES } from '@/lib/help-requests';
import WorkshopForm from './WorkshopForm';
import Alert from '@/components/Alert';

async function FormContent({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
    await connection();
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        redirect('/login');
    }

    const { error } = await searchParams;

    return (
        <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs space-y-6">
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

            {error && (
                <Alert variant="error">{error}</Alert>
            )}

            <WorkshopForm categories={HELP_REQUEST_CATEGORIES} />
        </div>
    );
}

export default function NewWorkshopPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
    return (
        <div className="min-h-screen bg-slate-50">
            <Suspense fallback={<div className="h-16 bg-white border-b border-slate-200" />}>
                <Navbar />
            </Suspense>

            <main id="main" tabIndex={-1} className="px-4 py-8">
                <Suspense fallback={<div className="text-center text-sm text-slate-500">Cargando formulario...</div>}>
                    <FormContent searchParams={searchParams} />
                </Suspense>
            </main>
        </div>
    );
}
