import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import PageShell from '@/components/PageShell';
import PageHero from '@/components/PageHero';
import { buttonClass } from '@/components/ui/button';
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
        <PageShell width="form" allowPendingWelcome className="space-y-6">
            <PageHero
                title="Verificar un certificado"
                description="Comprueba sin necesidad de cuenta que un Pasaporte de Competencias es auténtico."
                showDescription
            />
            <section className="rounded-3xl border border-line bg-white p-5 sm:p-8 shadow-card space-y-5">
                    <p className="text-sm text-slate-700">
                        Escribe el código que aparece arriba a la derecha del Pasaporte de Competencias (por ejemplo,{' '}
                        <span className="font-mono">CS-2026-7KQ4M9XA</span>) o escanea su código QR.
                    </p>
                <form action={goToCode} className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="flex-1">
                        <label htmlFor="verify-code" className="block text-sm font-semibold text-slate-800 mb-1">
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
                            className="w-full min-h-11 rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono uppercase focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
                        />
                    </div>
                    <SubmitButton
                        pendingLabel="Comprobando…"
                        className={buttonClass('primary')}
                    >
                        Comprobar
                    </SubmitButton>
                </form>
            </section>
        </PageShell>
    );
}
