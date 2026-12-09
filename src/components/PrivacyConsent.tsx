import Link from 'next/link';
import { PRIVACY_FIELD } from '@/lib/privacy';

/**
 * Casilla de consentimiento (Hito 6.4, art. 7 RGPD): desmarcada por defecto,
 * obligatoria y con los textos enlazados. Se usa en el registro con correo y
 * en la bienvenida del primer acceso con Google. El servidor vuelve a
 * comprobarla: `required` solo evita el envío en el navegador. Los enlaces
 * se abren en otra pestaña para no perder lo que ya se ha escrito.
 *
 * El texto es la etiqueta asociada (htmlFor) y también marca la casilla, así que la
 * zona táctil no es solo el cuadrado de 16 px.
 */
export default function PrivacyConsent({ id }: { id: string }) {
    return (
        <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <input
                id={id}
                name={PRIVACY_FIELD}
                type="checkbox"
                required
                className="mt-0.5 size-4 shrink-0 accent-indigo-600 cursor-pointer"
            />
            <label htmlFor={id} className="text-sm text-slate-700 leading-snug cursor-pointer">
                He leído y acepto la{' '}
                <Link href="/privacy" target="_blank" className="font-medium text-indigo-700 underline">
                    Política de Privacidad
                    <span className="sr-only"> (se abre en otra pestaña)</span>
                </Link>{' '}
                y las{' '}
                <Link href="/terms" target="_blank" className="font-medium text-indigo-700 underline">
                    Condiciones de Uso
                    <span className="sr-only"> (se abre en otra pestaña)</span>
                </Link>
                .
            </label>
        </div>
    );
}
