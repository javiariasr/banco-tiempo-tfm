'use client';

import { useId, useMemo, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';

export interface UniversityOption {
    id: string;
    name: string;
    acronym: string | null;
}

/**
 * Selector de universidad con búsqueda (Hito 5, P-01): un único campo que
 * acepta siglas o nombre (sin tildes ni mayúsculas) en lugar de un filtro más
 * un desplegable de 100 opciones. Compartido entre el registro, el perfil y
 * los filtros del marketplace.
 *
 * Patrón ARIA 1.2 «combobox» con «listbox»: flechas para moverse, Intro para
 * elegir, Escape para cerrar; la opción activa se anuncia con
 * aria-activedescendant. Nielsen n.º 7 y n.º 8; WCAG 4.1.2.
 */
const normalize = (s: string) =>
    s
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase();

export const universityLabel = (u: UniversityOption) => (u.acronym ? `${u.acronym} — ${u.name}` : u.name);

export default function UniversityCombobox({
    universities,
    value,
    onChange,
    id,
    name,
    label,
    hideLabel = false,
    placeholder = 'Escribe siglas o nombre (UCM, UNED…)',
    allLabel,
    className = '',
}: {
    universities: UniversityOption[];
    /** id de la universidad elegida ('' = ninguna) */
    value: string;
    onChange: (id: string) => void;
    id: string;
    /** Si se indica, el valor se envía en el formulario con este nombre */
    name?: string;
    label: string;
    hideLabel?: boolean;
    placeholder?: string;
    /** Texto de la opción «sin universidad» (p. ej. «Todas las universidades») */
    allLabel?: string;
    className?: string;
}) {
    const listboxId = useId();
    const inputRef = useRef<HTMLInputElement>(null);
    const selected = universities.find((u) => u.id === value) ?? null;

    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [activeIndex, setActiveIndex] = useState(0);

    const matches = useMemo(() => {
        const q = normalize(query.trim());
        const list = q
            ? universities.filter((u) => normalize(u.name).includes(q) || (u.acronym && normalize(u.acronym).includes(q)))
            : universities;
        // Primero las que empiezan por las siglas escritas
        return q
            ? [...list].sort(
                  (a, b) =>
                      Number(!(a.acronym && normalize(a.acronym).startsWith(q))) -
                      Number(!(b.acronym && normalize(b.acronym).startsWith(q)))
              )
            : list;
    }, [query, universities]);

    // Opciones visibles: «sin universidad» (si aplica) y las coincidencias
    const options: (UniversityOption | null)[] = allLabel && !query.trim() ? [null, ...matches] : matches;

    const choose = (option: UniversityOption | null) => {
        onChange(option?.id ?? '');
        setQuery('');
        setOpen(false);
    };

    const openList = () => {
        setOpen(true);
        setActiveIndex(0);
    };

    const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (!open) openList();
            else setActiveIndex((i) => Math.min(i + 1, options.length - 1));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex((i) => Math.max(i - 1, 0));
        } else if (e.key === 'Enter') {
            if (open && options.length > 0) {
                e.preventDefault();
                choose(options[Math.min(activeIndex, options.length - 1)]);
            }
        } else if (e.key === 'Escape') {
            if (open) {
                e.preventDefault();
                e.stopPropagation(); // no cerrar el <dialog> que lo contenga
                setOpen(false);
                setQuery('');
            }
        }
    };

    const optionId = (i: number) => `${listboxId}-opt-${i}`;
    const shownText = open ? query : selected ? universityLabel(selected) : '';

    return (
        <div className={`relative ${className}`}>
            <label htmlFor={id} className={hideLabel ? 'sr-only' : 'block text-sm font-medium text-slate-700 mb-1'}>
                {label}
            </label>
            {name && <input type="hidden" name={name} value={value} />}
            <div className="relative">
                <input
                    ref={inputRef}
                    id={id}
                    type="text"
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={open}
                    aria-controls={listboxId}
                    aria-activedescendant={open && options.length > 0 ? optionId(activeIndex) : undefined}
                    autoComplete="off"
                    spellCheck={false}
                    value={shownText}
                    placeholder={selected ? universityLabel(selected) : allLabel || placeholder}
                    onFocus={openList}
                    onClick={() => !open && openList()}
                    onChange={(e) => {
                        setQuery(e.target.value);
                        setOpen(true);
                        setActiveIndex(0);
                    }}
                    onBlur={() => {
                        setOpen(false);
                        setQuery('');
                    }}
                    onKeyDown={onKeyDown}
                    className="tap w-full rounded-xl border border-slate-300 bg-white pl-3 pr-12 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
                />
                {selected && !open ? (
                    <button
                        type="button"
                        onClick={() => {
                            choose(null);
                            inputRef.current?.focus();
                        }}
                        className="absolute inset-y-0 right-0 min-w-11 px-2 text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                        <X aria-hidden="true" className="size-4" />
                        <span className="sr-only">Quitar la universidad elegida</span>
                    </button>
                ) : (
                    <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-500">
                        ▾
                    </span>
                )}
            </div>

            {open && (
                <ul
                    id={listboxId}
                    role="listbox"
                    aria-label={label}
                    className="absolute z-40 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
                >
                    {options.length === 0 ? (
                        <li className="px-3 py-2.5 text-sm text-slate-600">No hay ninguna universidad con «{query.trim()}».</li>
                    ) : (
                        options.map((u, i) => {
                            const isSelected = u ? u.id === value : value === '';
                            return (
                                <li
                                    key={u?.id ?? 'all'}
                                    id={optionId(i)}
                                    role="option"
                                    aria-selected={isSelected}
                                    // mousedown: elegir antes de que el campo pierda el foco
                                    onMouseDown={(e) => {
                                        e.preventDefault();
                                        choose(u);
                                    }}
                                    onMouseEnter={() => setActiveIndex(i)}
                                    className={`flex min-h-11 cursor-pointer items-center gap-2 px-3 py-2 text-sm ${
                                        i === activeIndex ? 'bg-brand-50 text-brand-900' : 'text-slate-800'
                                    }`}
                                >
                                    <span aria-hidden="true" className="w-4 shrink-0 text-brand-600">
                                        {isSelected && <Check className="size-4" />}
                                    </span>
                                    {u ? (
                                        <span>
                                            {u.acronym && <strong className="font-semibold">{u.acronym}</strong>}
                                            {u.acronym ? ' — ' : ''}
                                            {u.name}
                                        </span>
                                    ) : (
                                        <span className="font-medium">{allLabel}</span>
                                    )}
                                </li>
                            );
                        })
                    )}
                </ul>
            )}
        </div>
    );
}
