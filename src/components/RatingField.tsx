'use client';

import { useState } from 'react';
import { Star } from 'lucide-react';

const LABELS = ['Mala experiencia', 'Mejorable', 'Correcto', 'Muy bien', 'Excelente'];

/**
 * Puntuación de 1 a 5 con estrellas (Hito 8). Por debajo son casillas de opción
 * normales: funcionan con las flechas del teclado y con el lector de pantalla.
 */
export default function RatingField({ name, defaultValue = 5 }: { name: string; defaultValue?: number }) {
    const [value, setValue] = useState(defaultValue);
    return (
        <fieldset>
            <legend className="text-sm font-medium text-slate-700">Puntuación</legend>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                <div className="flex">
                    {LABELS.map((label, i) => {
                        const n = i + 1;
                        return (
                            <label
                                key={n}
                                className="grid size-11 cursor-pointer place-items-center rounded-xl transition hover:bg-amber-50 has-focus-visible:ring-2 has-focus-visible:ring-brand-500"
                            >
                                <input
                                    type="radio"
                                    name={name}
                                    value={n}
                                    checked={value === n}
                                    onChange={() => setValue(n)}
                                    className="sr-only"
                                />
                                <Star
                                    aria-hidden="true"
                                    className={`size-7 ${n <= value ? 'fill-amber-500 text-amber-500' : 'text-slate-400'}`}
                                />
                                <span className="sr-only">
                                    {n} de 5: {label}
                                </span>
                            </label>
                        );
                    })}
                </div>
                <span aria-hidden="true" className="text-sm font-semibold text-slate-700">
                    {LABELS[value - 1]}
                </span>
            </div>
        </fieldset>
    );
}
