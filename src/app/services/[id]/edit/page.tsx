import { Suspense } from 'react';
import { notFound, redirect } from 'next/navigation';
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import PageShell from '@/components/PageShell';
import PageHero from '@/components/PageHero';
import { updateService } from '../actions';
import ServiceForm from '@/components/ServiceForm';
import { FormSkeleton } from '@/components/Skeletons';

async function EditServiceContent({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    await connection();
    const { id } = await params;

    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        redirect('/login');
    }

    const service = await prisma.service.findUnique({
        where: { id },
        select: {
            id: true,
            title: true,
            description: true,
            category: true,
            hoursCost: true,
            modality: true,
            providerId: true,
        },
    });

    if (!service) {
        notFound();
    }

    if (service.providerId !== user.id) {
        redirect(`/services/${id}`);
    }

    return (
        <div className="space-y-6">
            <PageHero
                title="Editar servicio"
                description="Actualiza los detalles, la categoría, la modalidad o el coste en horas de tu anuncio."
                back={{ href: `/services/${service.id}`, label: 'Volver al anuncio' }}
            />
            <div className="rounded-3xl border border-line bg-white p-5 sm:p-8 shadow-card">
            <ServiceForm
                action={updateService.bind(null, service.id)}
                initialValues={{
                    title: service.title,
                    description: service.description,
                    category: service.category,
                    hoursCost: String(service.hoursCost),
                    modality: service.modality,
                }}
                submitLabel="Guardar cambios"
                pendingLabel="Guardando…"
                cancelHref={`/services/${service.id}`}
            />
            </div>
        </div>
    );
}

export default function EditServicePage({ params }: { params: Promise<{ id: string }> }) {
    return (
        <PageShell width="detail">
            <Suspense fallback={<FormSkeleton label="Cargando el servicio…" />}>
                <EditServiceContent params={params} />
            </Suspense>
        </PageShell>
    );
}