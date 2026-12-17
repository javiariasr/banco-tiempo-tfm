'use client';

import { useState, useEffect, useRef, useTransition } from 'react';
import UniversityCombobox from '@/components/UniversityCombobox';
import { Check, GraduationCap, MapPin, SlidersHorizontal, X, Zap } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import ModalityLabel from '@/components/ModalityLabel';
import { buttonClass } from '@/components/ui/button';
import { categoryIcon } from '@/lib/category-icons';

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

/** En el móvil la fila de categorías se desplaza: que la elegida quede a la vista */
function revealChip(chip: HTMLButtonElement | null) {
    const row = chip?.parentElement;
    if (chip && row) row.scrollLeft = chip.offsetLeft - row.offsetLeft - 48;
}

export default function MarketplaceFilters({
    universities,
    userUniversityId,
    userUniversityLabel,
    userCampusCenterId,
    userCampusCenterLabel,
    showSearch = true,
}: {
    universities: UniversityFilterOption[];
    userUniversityId?: string | null;
    userUniversityLabel?: string | null;
    userCampusCenterId?: string | null;
    userCampusCenterLabel?: string | null;
    /** false si la página ya tiene su propio buscador */
    showSearch?: boolean;
}) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const [isPending, startTransition] = useTransition();

    const currentCategory = searchParams.get('category') || 'Todas';
    const currentModality = searchParams.get('modality') || 'ALL';
    const currentUniversityId = searchParams.get('universityId') || '';
    const currentCampusCenterId = searchParams.get('campusCenterId') || '';
    const currentQuery = searchParams.get('q') || '';
    // «Disponibles hoy» (Hito 7.3): solo en la pestaña de servicios
    const isOffersTab = !searchParams.get('tab');
    const onlyToday = isOffersTab && searchParams.get('hoy') === '1';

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
        // Cualquier cambio de filtro vuelve a la primera página
        params.delete('page');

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
        Boolean(currentQuery) ||
        onlyToday;

    // Filtros activos de la hoja (el texto y la categoría se ven fuera de ella)
    const activeFilterCount =
        Number(currentModality !== 'ALL') +
        Number(Boolean(currentUniversityId)) +
        Number(Boolean(currentCampusCenterId));

    const isMyUniversityActive =
        Boolean(userUniversityId) &&
        currentUniversityId === userUniversityId &&
        !currentCampusCenterId;

    const isMyCampusActive =
        Boolean(userCampusCenterId) && currentCampusCenterId === userCampusCenterId;

    // Hoja inferior de filtros en el móvil (Hito 5, M-02): <dialog> nativo,
    // que ya gestiona el foco, Escape y el fondo inerte.
    const sheetRef = useRef<HTMLDialogElement>(null);
    const [sheetOpen, setSheetOpen] = useState(false);
    const openSheet = () => {
        setSheetOpen(true);
        sheetRef.current?.showModal();
    };
    const closeSheet = () => sheetRef.current?.close();

    const searchForm = (idPrefix: string) => (
        <form onSubmit={handleSearchSubmit} role="search" className="flex gap-2 w-full lg:w-80 min-w-0">
            <label htmlFor={`${idPrefix}-search`} className="sr-only">
                Buscar en el marketplace
            </label>
            <input
                id={`${idPrefix}-search`}
                type="search"
                enterKeyHint="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Buscar: Excel, inglés…"
                className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            <button
                type="submit"
                className={buttonClass('primary', 'md', 'shrink-0 !py-2')}
            >
                Buscar
            </button>
        </form>
    );

    const categoryChips = (
        // En el móvil, una fila que se desplaza; el hueco de la derecha deja ver que hay más
        <div
            className="-mx-3 flex gap-2 overflow-x-auto px-3 py-1 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0"
            role="group"
            aria-label="Categoría"
        >
            {CATEGORIES.map((cat) => {
                const isSelected = currentCategory === cat;
                const Icon = cat === 'Todas' ? null : categoryIcon(cat);
                return (
                    <button
                        key={cat}
                        ref={isSelected ? revealChip : undefined}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => updateFilters({ category: cat })}
                        className={`tap inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3.5 py-2 rounded-full text-sm font-medium transition cursor-pointer ${isSelected
                                ? 'bg-brand-600 text-white'
                                : 'bg-slate-100 text-slate-700 hover:bg-brand-50 hover:text-brand-700'
                            }`}
                    >
                        {Icon && <Icon aria-hidden="true" className="size-4 shrink-0" />}
                        {cat}
                    </button>
                );
            })}
        </div>
    );

    // Modalidad, universidad, centro y accesos rápidos (escritorio y hoja móvil)
    const affiliationControls = (idPrefix: string) => (
        <div className="flex flex-col lg:flex-row lg:flex-wrap lg:items-center gap-2.5">
            <div className="inline-flex self-start rounded-full bg-slate-100 p-1 text-xs font-medium" role="group" aria-label="Modalidad">
                {[
                    { value: 'ALL', label: 'Todas', fullLabel: 'Todas las modalidades' },
                    { value: 'ONLINE', label: null, fullLabel: null },
                    { value: 'IN_PERSON', label: null, fullLabel: null },
                ].map((option) => (
                    <button
                        key={option.value}
                        type="button"
                        aria-pressed={currentModality === option.value}
                        onClick={() => updateFilters({ modality: option.value })}
                        className={`tap px-3 py-1.5 rounded-full transition cursor-pointer ${currentModality === option.value
                                ? 'bg-white text-slate-900 shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                    >
                        {option.label ? (
                            <>
                                <span className="sm:hidden">{option.label}</span>
                                <span className="hidden sm:inline">{option.fullLabel}</span>
                            </>
                        ) : (
                            <ModalityLabel modality={option.value} />
                        )}
                    </button>
                ))}
            </div>

            <UniversityCombobox
                id={`${idPrefix}-university`}
                label="Universidad"
                hideLabel={idPrefix === 'd'}
                universities={universities}
                value={currentUniversityId}
                allLabel={`Todas las universidades (${universities.length})`}
                onChange={(id) => updateFilters({ universityId: id || null, campusCenterId: null })}
                className="w-full lg:w-80"
            />

            {currentUniversityId && (
                <div className="w-full lg:w-auto">
                    <label
                        htmlFor={`${idPrefix}-center`}
                        className={idPrefix === 'd' ? 'sr-only' : 'block text-sm font-medium text-slate-700 mb-1'}
                    >
                        Centro o facultad
                    </label>
                    <select
                        id={`${idPrefix}-center`}
                        value={currentCampusCenterId}
                        disabled={loadingCenters}
                        onChange={(e) => updateFilters({ campusCenterId: e.target.value || null })}
                        className="w-full lg:w-auto max-w-full lg:max-w-sm rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 disabled:bg-slate-100 disabled:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
                    >
                        <option value="">
                            {loadingCenters ? 'Cargando centros...' : `Todos los centros (${centers.length})`}
                        </option>
                        {centers.map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.name} ({c.municipality})
                            </option>
                        ))}
                    </select>
                </div>
            )}

            {userUniversityId && (
                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        aria-pressed={isMyUniversityActive}
                        onClick={() =>
                            updateFilters({
                                universityId: isMyUniversityActive ? null : userUniversityId,
                                campusCenterId: null,
                            })
                        }
                        className={`tap inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold transition cursor-pointer ${isMyUniversityActive
                                ? 'bg-violet-700 text-white'
                                : 'bg-violet-50 text-violet-700 hover:bg-violet-100'
                            }`}
                    >
                        {isMyUniversityActive ? (
                            <Check aria-hidden="true" className="size-3.5 shrink-0" />
                        ) : (
                            <GraduationCap aria-hidden="true" className="size-3.5 shrink-0" />
                        )}
                        Mi universidad{userUniversityLabel ? ` · ${userUniversityLabel}` : ''}
                    </button>
                    {userCampusCenterId && (
                        <button
                            type="button"
                            aria-pressed={isMyCampusActive}
                            onClick={() =>
                                updateFilters(
                                    isMyCampusActive
                                        ? { campusCenterId: null }
                                        : { universityId: userUniversityId, campusCenterId: userCampusCenterId }
                                )
                            }
                            className={`tap inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold transition cursor-pointer ${isMyCampusActive
                                    ? 'bg-violet-700 text-white'
                                    : 'bg-violet-50 text-violet-700 hover:bg-violet-100'
                                }`}
                        >
                            {isMyCampusActive ? (
                                <Check aria-hidden="true" className="size-3.5 shrink-0" />
                            ) : (
                                <MapPin aria-hidden="true" className="size-3.5 shrink-0" />
                            )}
                            Mi campus{userCampusCenterLabel ? ` · ${userCampusCenterLabel}` : ''}
                        </button>
                    )}
                </div>
            )}
        </div>
    );

    // Filtro rápido, siempre a la vista (también en el móvil, fuera de la hoja)
    const todayPill = isOffersTab ? (
        <button
            type="button"
            aria-pressed={onlyToday}
            onClick={() => updateFilters({ hoy: onlyToday ? null : '1' })}
            className={`tap shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-sm font-semibold border transition cursor-pointer ${
                onlyToday
                    ? 'bg-amber-400 border-amber-400 text-amber-950'
                    : 'bg-white border-amber-300 text-amber-800 hover:bg-amber-50'
            }`}
        >
            <Zap aria-hidden="true" className="size-4 shrink-0" />
            Disponibles hoy
        </button>
    ) : null;

    const statusAndReset = (
        <div className="flex items-center gap-3">
            {isPending && (
                <span role="status" className="text-xs text-brand-700 animate-pulse">
                    Actualizando...
                </span>
            )}
            {hasActiveFilters && (
                <button
                    type="button"
                    onClick={handleResetAll}
                    className="tap whitespace-nowrap text-sm font-medium text-slate-600 hover:text-red-700 underline cursor-pointer"
                >
                    Limpiar filtros
                </button>
            )}
        </div>
    );

    return (
        <>
            {/* Escritorio: todos los filtros a la vista */}
            <div className="hidden lg:block bg-white rounded-2xl border border-line p-5 shadow-card space-y-4">
                <div className="flex items-center justify-between gap-4">
                    {categoryChips}
                    {showSearch && searchForm('d')}
                </div>
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                        {todayPill}
                        <div className="min-w-0 flex-1">{affiliationControls('d')}</div>
                    </div>
                    {statusAndReset}
                </div>
            </div>

            {/* Móvil y tableta: buscador + botón que abre la hoja de filtros (Hito 5, M-02) */}
            <div className="lg:hidden bg-white rounded-2xl border border-line p-3 shadow-card space-y-2">
                {showSearch && searchForm('m')}
                {categoryChips}
                <div className="flex flex-wrap items-center gap-2">
                    {todayPill}
                    <button
                        type="button"
                        aria-haspopup="dialog"
                        onClick={openSheet}
                        className={`tap inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-sm font-semibold border transition cursor-pointer ${
                            activeFilterCount > 0
                                ? 'bg-brand-50 border-brand-300 text-brand-800'
                                : 'bg-white border-slate-300 text-slate-800'
                        }`}
                    >
                        <SlidersHorizontal aria-hidden="true" className="size-4 shrink-0" />
                        Filtros{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                    </button>
                    <div className="ml-auto">{statusAndReset}</div>
                </div>
            </div>

            <dialog
                ref={sheetRef}
                aria-labelledby="filters-sheet-title"
                onClose={() => setSheetOpen(false)}
                // Clic en el fondo (fuera de la hoja) para cerrar
                onClick={(e) => {
                    if (e.target === e.currentTarget) closeSheet();
                }}
                className="lg:hidden m-0 mt-auto w-full max-w-none max-h-[85dvh] rounded-t-3xl bg-white p-0 shadow-2xl backdrop:bg-ink/40"
            >
                {sheetOpen && (
                    <div className="flex max-h-[85dvh] flex-col">
                        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                            <h2 id="filters-sheet-title" className="text-base font-bold text-slate-900">
                                Filtros
                            </h2>
                            <button
                                type="button"
                                onClick={closeSheet}
                                className="tap min-w-11 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                                <X aria-hidden="true" className="size-5" />
                                <span className="sr-only">Cerrar los filtros</span>
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
                            <section className="space-y-2">
                                <h3 className="text-sm font-semibold text-slate-700">Modalidad y comunidad</h3>
                                {affiliationControls('m')}
                            </section>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
                            {statusAndReset}
                            <button
                                type="button"
                                onClick={closeSheet}
                                className={buttonClass('primary', 'md', 'ml-auto')}
                            >
                                Ver resultados
                            </button>
                        </div>
                    </div>
                )}
            </dialog>
        </>
    );
}
