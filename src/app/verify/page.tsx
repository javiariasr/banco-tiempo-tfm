import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import PageShell from '@/components/PageShell';
import SubmitButton from '@/components/SubmitButton';
import { normalizeVerificationCode } from '@/lib/certificates';

export const metadata: Metadata = {
    title: 'Verificar un certificado · ChronoShare',
    description: 'Comprueba si un Pasaporte de Competencias de ChronoShare es auténtico.',
};

async function goToCode(formData: FormData) {
    'use server';
    const code = normalizeVerificationCode(String(formData.get('code') || ''));
    redirect(code ? `/verify/${encodeURIComponent(code)}` : '/verify');
}

/**
 * Verificación pública de certificados (Hito 6.2): para una universidad, una
 * empresa o un tribunal que tenga el PDF y quiera comprobarlo sin cuenta.
 */
export default function VerifyPage() {
    return (
        <PageShell width="form" allowPendingWelcome>
            <section className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs space-y-5">
                <div className="space-y-2">
                    <h1 className="text-2xl font-bold text-slate-900">Verificar un certificado</h1>
                    <p className="text-sm text-slate-700">
                        Escribe el código que aparece arriba a la derecha del Pasaporte de Competencias (por ejemplo,{' '}
                        <span className="font-mono">CS-2026-7KQ4M9XA</span>) o escanea su código QR.
                    </p>
                </div>
                <form action={goToCode} className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="flex-1">
                        <label htmlFor="verify-code" className="block text-sm font-medium text-slate-800 mb-1">
                            Código de verificación
                        </label>
                        <input
                            id="verify-code"
                            name="code"
                            type="text"
                            required
                            autoCapitalize="characters"
                            autoComplete="off"
                            spellCheck={false}
                            placeholder="CS-2026-…"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                        />
                    </div>
                    <SubmitButton
                        pendingLabel="Comprobando…"
                        className="tap bg-indigo-600 text-white text-sm font-semibold px-4 py-2.5 rounded-lg hover:bg-indigo-700 transition cursor-pointer"
                    >
                        Comprobar
                    </SubmitButton>
                </form>
            </section>
        </PageShell>
    );
}
