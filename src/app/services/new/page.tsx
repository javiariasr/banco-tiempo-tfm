import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import PageShell from '@/components/PageShell';
import PublishIntentTabs from '@/components/PublishIntentTabs';
import NewServiceForm from './NewServiceForm';
import { FormSkeleton } from '@/components/Skeletons';
import Alert from '@/components/Alert';
import { SERVICE_CATEGORIES, SERVICE_HOUR_OPTIONS, SERVICE_LIMITS, type ServiceFormValues } from '@/lib/service-form';

type PrefillParams = { title?: string; description?: string; category?: string; hoursCost?: string };

/**
 * Valores iniciales desde la URL: «Editar antes de publicar» de las ideas en
 * 1 clic (Hito 7.1). Se recortan a los límites y lo desconocido se ignora.
 */
function prefillValues(params: PrefillParams): { values: ServiceFormValues; prefilled: boolean } {
    const one = (v: unknown) => (typeof v === 'string' ? v : '');
    const title = one(params.title).trim().slice(0, SERVICE_LIMITS.titleMax);
    const description = one(params.description).trim().slice(0, SERVICE_LIMITS.descriptionMax);
    const category = (SERVICE_CATEGORIES as readonly string[]).includes(one(params.category)) ? one(params.category) : 'Tecnología';
    const hours = Number(one(params.hoursCost));
    const hoursCost = SERVICE_HOUR_OPTIONS.includes(hours) ? String(hours) : '1';
    return {
        values: { title, description, category, hoursCost, modality: 'ONLINE' },
        prefilled: Boolean(title || description),
    };
}

async function FormContent({ searchParams }: { searchParams: Promise<PrefillParams> }) {
    await connection();
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        redirect('/login');
    }

    const { values, prefilled } = prefillValues(await searchParams);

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

            {prefilled && (
                <Alert variant="info">
                    Hemos rellenado el formulario con la idea que elegiste en tu perfil. Cámbiala a tu gusto antes de publicar.
                </Alert>
            )}

            <NewServiceForm initialValues={values} />
        </div>
    );
}

export default function NewServicePage({ searchParams }: { searchParams: Promise<PrefillParams> }) {
    return (
        <PageShell width="detail">
            <Suspense fallback={<FormSkeleton />}>
                <FormContent searchParams={searchParams} />
            </Suspense>
        </PageShell>
    );
}