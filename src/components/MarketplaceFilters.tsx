'use client';

import { useState, useEffect, useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

export interface UniversityFilterOption {
    id: string;
    name: string;
    acronym: string | null;
}

interface CampusCenterFilterOption {
    id: string;
    name: string;
    municipality: string;
}

const CATEGORIES = ['Todas', 'Académico', 'Idiomas', 'Tecnología', 'Hogar', 'Otros'];

export default function MarketplaceFilters({
    universities,
    userUniversityId,
    userUniversityLabel,
    userCampusCenterId,
    userCampusCenterLabel,
}: {
    universities: UniversityFilterOption[];
    userUniversityId?: string | null;
    userUniversityLabel?: string | null;
    userCampusCenterId?: string | null;
    userCampusCenterLabel?: string | null;
}) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const [isPending, startTransition] = useTransition();

    const currentCategory = searchParams.get('category') || 'Todas';
    const currentModality = searchParams.get('modality') || 'ALL';
    const currentUniversityId = searchParams.get('universityId') || '';
    const currentCampusCenterId = searchParams.get('campusCenterId') || '';
    const currentQuery = searchParams.get('q') || '';

    const [searchText, setSearchText] = useState(currentQuery);
    const [loadedCenters, setLoadedCenters] = useState<{
        universityId: string;
        centers: CampusCenterFilterOption[];
    } | null>(null);

    // Centros cargados junto con la universidad a la que pertenecen: la lista y
    // el estado «cargando» se derivan de ahí, sin cambiar estado dentro del efecto.
    const centers = loadedCenters?.universityId === currentUniversityId ? loadedCenters.centers : [];
    const loadingCenters = !!currentUniversityId && loadedCenters?.universityId !== currentUniversityId;

    useEffect(() => {
        if (!currentUniversityId) return;

        let cancelled = false;
        const store = (list: CampusCenterFilterOption[]) => {
            if (!cancelled) setLoadedCenters({ universityId: currentUniversityId, centers: list });
        };

        fetch(`/api/universities/${currentUniversityId}/centers`)
            .then((res) => res.json())
            .then((data) => store(Array.isArray(data.centers) ? data.centers : []))
            .catch(() => store([]));

        return () => {
            cancelled = true;
        };
    }, [currentUniversityId]);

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
        // Limpiar filtros no debe sacar al usuario de la pestaña «Busco ayuda»
        const tab = searchParams.get('tab');
        startTransition(() => {
            router.push(tab ? `/?tab=${encodeURIComponent(tab)}` : '/');
        });
    };

    const hasActiveFilters =
        currentCategory !== 'Todas' ||
        currentModality !== 'ALL' ||
        Boolean(currentUniversityId) ||
        Boolean(currentCampusCenterId) ||
        Boolean(currentQuery);

    const isMyUniversityActive =
        Boolean(userUniversityId) &&
        currentUniversityId === userUniversityId &&
        !currentCampusCenterId;

    const isMyCampusActive =
        Boolean(userCampusCenterId) && currentCampusCenterId === userCampusCenterId;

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
                                className={`tap px-3.5 py-1.5 rounded-full text-sm font-medium transition cursor-pointer ${isSelected
                                        ? 'bg-indigo-600 text-white shadow-2xs'
                                        : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                                    }`}
                            >
                                {cat}
                            </button>
                        );
                    })}
                </div>

                <form onSubmit={handleSearchSubmit} role="search" className="flex gap-2 w-full lg:w-80">
                    <input
                        type="search"
                        enterKeyHint="search"
                        aria-label="Buscar en el marketplace"
                        value={searchText}
                        onChange={(e) => setSearchText(e.target.value)}
                        placeholder="Buscar: Excel, inglés…"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                        type="submit"
                        className="tap bg-slate-800 text-white px-3.5 py-1.5 rounded-lg text-sm font-medium hover:bg-slate-700 transition cursor-pointer"
                    >
                        Buscar
                    </button>
                </form>
            </div>

            {/* Fila 2: Modalidad + Universidad + Centro + Accesos rápidos */}
            <div className="pt-3 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                    {/* Selector de Modalidad */}
                    <div className="inline-flex rounded-lg bg-slate-100 p-1 text-xs font-medium">
                        {[
                            { value: 'ALL', label: 'Todas', fullLabel: 'Todas las modalidades' },
                            { value: 'ONLINE', label: '💻 Online', fullLabel: '💻 Online' },
                            { value: 'IN_PERSON', label: '📍 Presencial', fullLabel: '📍 Presencial' },
                        ].map((option) => (
                            <button
                                key={option.value}
                                type="button"
                                onClick={() => updateFilters({ modality: option.value })}
                                className={`tap px-2.5 py-1.5 rounded-md transition cursor-pointer ${currentModality === option.value
                                        ? 'bg-white text-slate-900 shadow-2xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                    }`}
                            >
                                <span className="sm:hidden">{option.label}</span>
                                <span className="hidden sm:inline">{option.fullLabel}</span>
                            </button>
                        ))}
                    </div>

                    {/* Selector de Universidad */}
                    <select
                        aria-label="Filtrar por universidad"
                        value={currentUniversityId}
                        onChange={(e) =>
                            updateFilters({
                                universityId: e.target.value || null,
                                campusCenterId: null,
                            })
                        }
                        className="w-full sm:w-auto max-w-full sm:max-w-sm rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs sm:text-sm text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                    >
                        <option value="">🎓 Todas las universidades ({universities.length})</option>
                        {universities.map((u) => (
                            <option key={u.id} value={u.id}>
                                {u.acronym ? `${u.acronym} — ${u.name}` : u.name}
                            </option>
                        ))}
                    </select>

                    {/* Selector en cascada de Centro / Campus */}
                    {currentUniversityId && (
                        <select
                            aria-label="Filtrar por centro o facultad"
                            value={currentCampusCenterId}
                            disabled={loadingCenters}
                            onChange={(e) =>
                                updateFilters({ campusCenterId: e.target.value || null })
                            }
                            className="w-full sm:w-auto max-w-full sm:max-w-sm rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs sm:text-sm text-slate-700 disabled:bg-slate-100 disabled:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                        >
                            <option value="">
                                {loadingCenters
                                    ? 'Cargando centros...'
                                    : `🏛️ Todos los centros (${centers.length})`}
                            </option>
                            {centers.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.name} ({c.municipality})
                                </option>
                            ))}
                        </select>
                    )}

                    {/* Acceso rápido a la universidad del usuario logueado */}
                    {userUniversityId && (
                        <button
                            type="button"
                            onClick={() =>
                                updateFilters({
                                    universityId: isMyUniversityActive ? null : userUniversityId,
                                    campusCenterId: null,
                                })
                            }
                            className={`tap px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${isMyUniversityActive
                                    ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                }`}
                        >
                            {isMyUniversityActive
                                ? `✓ ${userUniversityLabel || 'Mi universidad'}`
                                : `🎓 Mi universidad (${userUniversityLabel || 'ver'})`}
                        </button>
                    )}

                    {/* Acceso rápido al campus/facultad concreto del usuario */}
                    {userUniversityId && userCampusCenterId && (
                        <button
                            type="button"
                            onClick={() =>
                                updateFilters(
                                    isMyCampusActive
                                        ? { campusCenterId: null }
                                        : {
                                            universityId: userUniversityId,
                                            campusCenterId: userCampusCenterId,
                                        }
                                )
                            }
                            className={`tap px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${isMyCampusActive
                                    ? 'bg-indigo-600 border-indigo-600 text-white'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                }`}
                        >
                            {isMyCampusActive
                                ? `✓ Mi campus`
                                : `📍 Mi campus${userCampusCenterLabel ? ` (${userCampusCenterLabel})` : ''}`}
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