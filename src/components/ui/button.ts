/**
 * Estilo común de los botones y enlaces con forma de botón (Hito 8). Es una
 * función y no un componente porque se usa en <button>, <Link>, SubmitButton y
 * ConfirmButton.
 *
 * - cta:       degradado de la marca. Solo para publicar o para la acción
 *              principal de una cabecera.
 * - primary:   acción principal de un formulario o una tarjeta.
 * - secondary: alternativa, con borde.
 * - ghost:     acción discreta, sin borde.
 * - success / danger: confirmar horas / acciones que no se deshacen.
 */
export type ButtonVariant = 'cta' | 'primary' | 'secondary' | 'ghost' | 'success' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANTS: Record<ButtonVariant, string> = {
    cta: 'bg-gradient-brand text-white shadow-glow hover:brightness-110 motion-safe:hover:-translate-y-0.5',
    primary: 'bg-brand-600 text-white hover:bg-brand-700',
    secondary: 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 hover:border-brand-300',
    ghost: 'text-slate-700 hover:bg-brand-50 hover:text-brand-700',
    success: 'bg-emerald-700 text-white hover:bg-emerald-800',
    danger: 'border border-red-200 bg-white text-red-700 hover:bg-red-50',
};

const SIZES: Record<ButtonSize, string> = {
    sm: 'px-3.5 py-2 text-xs rounded-lg',
    md: 'px-4 py-2.5 text-sm rounded-xl',
    lg: 'px-5 py-3 text-base rounded-xl',
};

export function buttonClass(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', extra = ''): string {
    return `tap inline-flex items-center justify-center gap-2 font-semibold transition cursor-pointer ${VARIANTS[variant]} ${SIZES[size]} ${extra}`.trim();
}
