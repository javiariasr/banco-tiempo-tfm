import Link from 'next/link';
import BadgeMark from '@/components/BadgeMark';
import type { UserBadge } from '@/lib/badges';

/**
 * Insignias conseguidas en formato compacto, para tarjetas y fichas.
 * - Por defecto: solo el dibujo.
 * - `withNames`: etiquetas con dibujo y nombre, para fichas con más espacio.
 *
 * Cada insignia es un botón que abre una pequeña ventana explicativa con la API
 * nativa `popover` del navegador: funciona igual con el dedo que con el ratón,
 * se cierra al tocar fuera y, al mostrarse en la capa superior, no la recorta el
 * `truncate`/`overflow` de la tarjeta. El `title` se conserva como atajo al pasar
 * el ratón en escritorio.
 *
 * `uid` debe ser único en la página (p. ej. el id de la tarjeta), porque un mismo
 * usuario puede aparecer en varias tarjetas.
 */
export default function BadgeIcons({
    badges,
    uid,
    withNames = false,
}: {
    badges: UserBadge[];
    uid: string;
    withNames?: boolean;
}) {
    const earned = badges.filter((b) => b.earned);
    if (earned.length === 0) {
        return null;
    }

    return (
        <span className={withNames ? 'inline-flex flex-wrap items-center gap-1.5' : 'inline-flex items-center gap-1 align-middle'}>
            {earned.map((badge) => {
                const popoverId = `badge-${uid}-${badge.key}`;
                return (
                    <span key={badge.key} className="contents">
                        <button
                            type="button"
                            popoverTarget={popoverId}
                            title={`${badge.name}\n${badge.summary}`}
                            aria-label={`Insignia ${badge.name}: ${badge.summary}`}
                            className={
                                withNames
                                    ? 'tap-area inline-flex items-center gap-1 text-xs font-semibold py-1 pl-1 pr-2.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100 cursor-pointer'
                                    : // Zona táctil más grande que el dibujo (mínimo ~24 px)
                                    'tap-area inline-flex items-center justify-center min-w-6 min-h-6 -my-1 rounded-full leading-none hover:bg-amber-50 cursor-pointer'
                            }
                        >
                            <BadgeMark badge={badge.key} size={withNames ? 'xs' : 'sm'} />
                            {withNames && badge.name}
                        </button>

                        <span
                            id={popoverId}
                            popover="auto"
                            role="dialog"
                            aria-label={badge.name}
                            className="m-auto w-[min(20rem,calc(100vw-2rem))] rounded-3xl border border-line bg-white p-5 text-left text-ink shadow-lift backdrop:bg-slate-900/30 whitespace-normal"
                        >
                            <span className="flex items-center gap-2">
                                <BadgeMark badge={badge.key} size="lg" />
                                <span className="text-base font-bold text-slate-900">{badge.name}</span>
                            </span>
                            <span className="block text-sm text-slate-700 mt-2">{badge.summary}</span>
                            <span className="flex items-center justify-between gap-3 mt-4">
                                <Link
                                    href="/impact#insignias"
                                    className="text-xs font-medium text-brand-600 hover:underline"
                                >
                                    ¿Cómo se consiguen las insignias?
                                </Link>
                                <button
                                    type="button"
                                    popoverTarget={popoverId}
                                    popoverTargetAction="hide"
                                    className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
                                >
                                    Cerrar
                                </button>
                            </span>
                        </span>
                    </span>
                );
            })}
        </span>
    );
}
