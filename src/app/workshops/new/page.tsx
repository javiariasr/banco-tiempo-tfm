import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import PageShell from '@/components/PageShell';
import PageHero from '@/components/PageHero';
import PublishIntentTabs from '@/components/PublishIntentTabs';
import { HELP_REQUEST_CATEGORIES } from '@/lib/help-requests';
import WorkshopForm from './WorkshopForm';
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

    return (
        <div className="rounded-3xl border border-line bg-white p-5 sm:p-8 shadow-card space-y-6">
            <PublishIntentTabs active="workshop" />

            <WorkshopForm categories={HELP_REQUEST_CATEGORIES} />
        </div>
    );
}

export default function NewWorkshopPage() {
    return (
        <PageShell width="form" className="space-y-6">
            <PageHero
                title="Organizar un taller"
                description="Enseña algo a varias personas a la vez, en una única sesión con fecha y plazas limitadas."
                back={{ href: '/?tab=workshops', label: 'Volver a los talleres' }}
            />
            <Suspense fallback={<FormSkeleton />}>
                <FormContent />
            </Suspense>
        </PageShell>
    );
}
