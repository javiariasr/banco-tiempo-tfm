import { Suspense } from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import PageShell from '@/components/PageShell';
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
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs space-y-6">
            <div>
                <Link href={`/services/${service.id}`} className="tap text-sm text-indigo-600 hover:underline">
                    ← Volver al anuncio
                </Link>
                <h1 className="text-2xl font-bold text-slate-900 mt-2">Editar servicio</h1>
                <p className="text-sm text-slate-500 mt-1">
                    Actualiza los detalles, categoría, modalidad o coste en horas de tu publicación.
                </p>
            </div>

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