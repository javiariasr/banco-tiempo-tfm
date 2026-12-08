import { Suspense } from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { connection } from 'next/server';
import { ServiceModality } from '@prisma/client';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import Navbar from '@/components/Navbar';
import { updateService } from '../actions';
import Alert from '@/components/Alert';

const CATEGORIES = ['Académico', 'Idiomas', 'Tecnología', 'Hogar', 'Otros'];

async function EditServiceContent({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ error?: string }>;
}) {
    await connection();
    const { id } = await params;
    const { error } = await searchParams;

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

    const updateAction = updateService.bind(null, service.id);

    return (
        <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs space-y-6">
            <div>
                <Link href={`/services/${service.id}`} className="tap text-sm text-indigo-600 hover:underline">
                    ← Volver al anuncio
                </Link>
                <h1 className="text-2xl font-bold text-slate-900 mt-2">Editar servicio</h1>
                <p className="text-sm text-slate-500 mt-1">
                    Actualiza los detalles, categoría, modalidad o coste en horas de tu publicación.
                </p>
            </div>

            {error && (
                <Alert variant="error">
                    ⚠️ {error}
                </Alert>
            )}

            <form action={updateAction} className="space-y-5">
                <div>
                    <label htmlFor="title" className="block text-sm font-medium text-slate-700 mb-1">
                        Título del servicio
                    </label>
                    <input
                        id="title"
                        name="title"
                        type="text"
                        required
                        minLength={5}
                        maxLength={100}
                        defaultValue={service.title}
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                    />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                        <label htmlFor="category" className="block text-sm font-medium text-slate-700 mb-1">
                            Categoría
                        </label>
                        <select
                            id="category"
                            name="category"
                            defaultValue={service.category}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                        >
                            {CATEGORIES.map((cat) => (
                                <option key={cat} value={cat}>
                                    {cat}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label htmlFor="hoursCost" className="block text-sm font-medium text-slate-700 mb-1">
                            Coste en horas (de 0,5 a 10 h)
                        </label>
                        <input
                            id="hoursCost"
                            name="hoursCost"
                            type="number"
                            inputMode="decimal"
                            step="0.5"
                            min="0.5"
                            max="10"
                            required
                            defaultValue={service.hoursCost}
                            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                        />
                    </div>
                </div>

                <fieldset>
                    <legend className="block text-sm font-medium text-slate-700 mb-2">
                        Modalidad
                    </legend>
                    <div className="grid grid-cols-2 gap-3">
                        <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50">
                            <input
                                type="radio"
                                name="modality"
                                value={ServiceModality.ONLINE}
                                defaultChecked={service.modality === ServiceModality.ONLINE}
                                className="text-indigo-600 focus:ring-indigo-500"
                            />
                            <span className="whitespace-nowrap text-sm font-medium text-slate-800">💻 Online</span>
                        </label>

                        <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50">
                            <input
                                type="radio"
                                name="modality"
                                value={ServiceModality.IN_PERSON}
                                defaultChecked={service.modality === ServiceModality.IN_PERSON}
                                className="text-indigo-600 focus:ring-indigo-500"
                            />
                            <span className="whitespace-nowrap text-sm font-medium text-slate-800">📍 Presencial</span>
                        </label>
                    </div>
                </fieldset>

                <div>
                    <label htmlFor="description" className="block text-sm font-medium text-slate-700 mb-1">
                        Descripción detallada
                    </label>
                    <textarea
                        id="description"
                        name="description"
                        rows={5}
                        required
                        minLength={15}
                        maxLength={1500}
                        defaultValue={service.description}
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                    />
                </div>

                <div className="pt-2 flex items-center justify-end gap-3">
                    <Link
                        href={`/services/${service.id}`}
                        className="tap px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
                    >
                        Cancelar
                    </Link>
                    <button
                        type="submit"
                        className="tap bg-indigo-600 text-white px-6 py-2.5 rounded-xl text-sm font-semibold hover:bg-indigo-700 transition cursor-pointer"
                    >
                        Guardar cambios
                    </button>
                </div>
            </form>
        </div>
    );
}

export default function EditServicePage({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ error?: string }>;
}) {
    return (
        <div className="min-h-screen bg-slate-50">
            <Suspense fallback={<div className="h-16 bg-white border-b border-slate-200" />}>
                <Navbar />
            </Suspense>

            <main id="main" tabIndex={-1} className="px-4 py-8">
                <Suspense fallback={<div className="text-center text-sm text-slate-500">Cargando servicio...</div>}>
                    <EditServiceContent params={params} searchParams={searchParams} />
                </Suspense>
            </main>
        </div>
    );
}