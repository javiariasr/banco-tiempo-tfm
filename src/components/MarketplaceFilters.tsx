'use client';

import { useState, useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

export interface UniversityFilterOption {
    id: string;
    name: string;
    acronym: string | null;
}

const CATEGORIES = ['Todas', 'Académico', 'Idiomas', 'Tecnología', 'Hogar', 'Otros'];

export default function MarketplaceFilters({
    universities,
    userUniversityId,
    userUniversityLabel,
}: {
    universities: UniversityFilterOption[];
    userUniversityId?: string | null;
    userUniversityLabel?: string | null;
}) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const [isPending, startTransition] = useTransition();

    const currentCategory = searchParams.get('category') || 'Todas';
    const currentModality = searchParams.get('modality') || 'ALL';
    const currentUniversityId = searchParams.get('universityId') || '';
    const currentQuery = searchParams.get('q') || '';

    const [searchText, setSearchText] = useState(currentQuery);

    // Actualiza los parámetros de la URL manteniendo los demás filtros activos
    const updateFilters = (updates: Record<string, string | null>) => {
        const params = new URLSearchParams(searchParams.toString());

        Object.entries(updates).forEach(([key, value]) => {
            if (!value || value === 'Todas' || value === 'ALL') {
                params.delete(key);
            } else {
                params.set(key, value);
            }
        });

        const queryString = params.toString();
        startTransition(() => {
            router.push(queryString ? `/?${queryString}` : '/');
        });
    };

    const handleSearchSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        updateFilters({ q: searchText.trim() || null });
    };

    const handleResetAll = () => {
        setSearchText('');
        startTransition(() => {
            router.push('/');
        });
    };

    const hasActiveFilters =
        currentCategory !== 'Todas' ||
        currentModality !== 'ALL' ||
        Boolean(currentUniversityId) ||
        Boolean(currentQuery);

    const isMyUniversityActive =
        Boolean(userUniversityId) && currentUniversityId === userUniversityId;

    return (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4">
            {/* Fila 1: Categorías + Buscador por texto */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex flex-wrap gap-2">
                    {CATEGORIES.map((cat) => {
                        const isSelected = currentCategory === cat;
                        return (
                            <button
                                key={cat}
                                type="button"
                                onClick={() => updateFilters({ category: cat })}
                                className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition cursor-pointer ${isSelected
                                        ? 'bg-indigo-600 text-white shadow-2xs'
                                        : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                                    }`}
                            >
                                {cat}
                            </button>
                        );
                    })}
                </div>

                <form onSubmit={handleSearchSubmit} className="flex gap-2 w-full lg:w-80">
                    <input
                        type="text"
                        value={searchText}
                        onChange={(e) => setSearchText(e.target.value)}
                        placeholder="Buscar clases, Excel, inglés..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                        type="submit"
                        className="bg-slate-800 text-white px-3.5 py-1.5 rounded-lg text-sm font-medium hover:bg-slate-700 transition cursor-pointer"
                    >
                        Buscar
                    </button>
                </form>
            </div>

            {/* Fila 2: Modalidad + Universidad + Botón rápido "Mi universidad" */}
            <div className="pt-3 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                    {/* Selector de Modalidad */}
                    <div className="inline-flex rounded-lg bg-slate-100 p-1 text-xs font-medium">
                        {[
                            { value: 'ALL', label: 'Todas las modalidades' },
                            { value: 'ONLINE', label: '💻 Online' },
                            { value: 'IN_PERSON', label: '📍 Presencial' },
                        ].map((option) => (
                            <button
                                key={option.value}
                                type="button"
                                onClick={() => updateFilters({ modality: option.value })}
                                className={`px-2.5 py-1.5 rounded-md transition cursor-pointer ${currentModality === option.value
                                        ? 'bg-white text-slate-900 shadow-2xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                    }`}
                            >
                                {option.label}
                            </button>
                        ))}
                    </div>

                    {/* Selector de Universidad */}
                    <select
                        aria-label="Filtrar por universidad"
                        value={currentUniversityId}
                        onChange={(e) => updateFilters({ universityId: e.target.value || null })}
                        className="max-w-xs sm:max-w-sm rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs sm:text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
                    >
                        <option value="">🎓 Todas las universidades ({universities.length})</option>
                        {universities.map((u) => (
                            <option key={u.id} value={u.id}>
                                {u.acronym ? `${u.acronym} — ${u.name}` : u.name}
                            </option>
                        ))}
                    </select>

                    {/* Acceso rápido a la universidad del usuario logueado */}
                    {userUniversityId && (
                        <button
                            type="button"
                            onClick={() =>
                                updateFilters({
                                    universityId: isMyUniversityActive ? null : userUniversityId,
                                })
                            }
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${isMyUniversityActive
                                    ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                }`}
                        >
                            {isMyUniversityActive
                                ? `✓ Filtrando por ${userUniversityLabel || 'mi universidad'}`
                                : `🎓 Solo mi universidad (${userUniversityLabel || 'ver'})`}
                        </button>
                    )}
                </div>

                <div className="flex items-center gap-3 self-end md:self-auto">
                    {isPending && (
                        <span className="text-xs text-indigo-600 animate-pulse">Actualizando...</span>
                    )}
                    {hasActiveFilters && (
                        <button
                            type="button"
                            onClick={handleResetAll}
                            className="text-xs font-medium text-slate-500 hover:text-red-600 underline cursor-pointer"
                        >
                            Limpiar filtros
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}