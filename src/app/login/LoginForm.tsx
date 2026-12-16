'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { ChevronDown, GraduationCap } from 'lucide-react';
import { login, signup } from './actions';
import GoogleSignInButton from '@/components/GoogleSignInButton';
import Alert from '@/components/Alert';
import SubmitButton from '@/components/SubmitButton';
import { buttonClass } from '@/components/ui/button';
import PasswordInput from '@/components/PasswordInput';
import UniversityCombobox from '@/components/UniversityCombobox';
import PrivacyConsent from '@/components/PrivacyConsent';
import { readRememberedEmail, saveRememberedEmail } from '@/lib/remembered-email';
import { TEXT_LIMITS } from '@/lib/text-limits';

const INPUT =
    'w-full min-h-11 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30';

export interface UniversityOption {
    id: string;
    name: string;
    acronym: string | null;
}

interface CampusCenterOption {
    id: string;
    name: string;
    centerType: string;
    municipality: string;
}

export default function LoginForm({
    universities,
    initialMode = 'login',
    errorMessage,
    noticeMessage,
    next,
    clearRememberedEmail = false,
}: {
    universities: UniversityOption[];
    initialMode?: 'login' | 'signup';
    errorMessage?: string;
    noticeMessage?: string;
    /** Página a la que volver tras entrar (p. ej. el QR de cierre, Hito 6.5) */
    next?: string;
    /** Tras borrar la cuenta: olvidar el correo recordado en este dispositivo */
    clearRememberedEmail?: boolean;
}) {
    const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
    const [selectedUniversityId, setSelectedUniversityId] = useState('');
    const [loadedCenters, setLoadedCenters] = useState<{
        universityId: string;
        centers: CampusCenterOption[];
    } | null>(null);
    const [selectedCenterId, setSelectedCenterId] = useState('');
    const emailRef = useRef<HTMLInputElement>(null);
    const rememberRef = useRef<HTMLInputElement>(null);

    // «Recordar mi correo» (Hito 6.3): se rellena al cargar, sin estado de React
    // (los campos no están controlados), así no hay diferencias de hidratación.
    // Si la cuenta se acaba de borrar, se olvida también el correo guardado.
    useEffect(() => {
        if (mode !== 'login') return;
        if (clearRememberedEmail) {
            saveRememberedEmail(null);
            return;
        }
        const stored = readRememberedEmail();
        if (stored && emailRef.current && rememberRef.current && !emailRef.current.value) {
            emailRef.current.value = stored;
            rememberRef.current.checked = true;
        }
    }, [mode, clearRememberedEmail]);


    // Centros cargados junto con la universidad a la que pertenecen: la lista y
    // el estado «cargando» se derivan de ahí, sin cambiar estado dentro del efecto.
    const centers = loadedCenters?.universityId === selectedUniversityId ? loadedCenters.centers : [];
    const loadingCenters = !!selectedUniversityId && loadedCenters?.universityId !== selectedUniversityId;

    useEffect(() => {
        if (!selectedUniversityId) return;

        let cancelled = false;
        const store = (list: CampusCenterOption[]) => {
            if (!cancelled) setLoadedCenters({ universityId: selectedUniversityId, centers: list });
        };

        fetch(`/api/universities/${selectedUniversityId}/centers`)
            .then((res) => res.json())
            .then((data) => store(Array.isArray(data.centers) ? data.centers : []))
            .catch(() => store([]));

        return () => {
            cancelled = true;
        };
    }, [selectedUniversityId]);

    return (
        <div className="w-full max-w-md rounded-3xl border border-line bg-white p-5 sm:p-8 shadow-lift space-y-6">
            <h1 className="text-balance text-center text-2xl font-extrabold tracking-tight text-ink">
                {mode === 'login' ? 'Entra en ChronoShare' : 'Crea tu cuenta y recibe 5 horas'}
            </h1>
            <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl text-sm font-semibold">
                <button
                    type="button"
                    onClick={() => setMode('login')}
                    aria-pressed={mode === 'login'}
                    className={`tap py-2 rounded-lg transition cursor-pointer ${mode === 'login'
                        ? 'bg-white text-brand-700 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                        }`}
                >
                    Iniciar sesión
                </button>
                <button
                    type="button"
                    onClick={() => setMode('signup')}
                    aria-pressed={mode === 'signup'}
                    className={`tap py-2 rounded-lg transition cursor-pointer ${mode === 'signup'
                        ? 'bg-white text-brand-700 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                        }`}
                >
                    Crear cuenta (+5h)
                </button>
            </div>

            {noticeMessage && <Alert variant="success">{noticeMessage}</Alert>}

            {errorMessage && (
                <Alert variant="error">
                    {errorMessage}
                </Alert>
            )}

            <div className="space-y-4">
                <GoogleSignInButton
                    label={
                        mode === 'signup'
                            ? 'Registrarse con Google (+5h)'
                            : 'Continuar con Google'
                    }
                />

                <div className="relative flex items-center justify-center">
                    <div className="border-t border-slate-200 w-full" />
                    <span className="bg-white px-3 text-xs text-slate-500 uppercase tracking-wider whitespace-nowrap">
                        o con correo
                    </span>
                    <div className="border-t border-slate-200 w-full" />
                </div>
            </div>

            {mode === 'login' ? (
                <form
                    action={login}
                    onSubmit={() => {
                        const email = emailRef.current?.value.trim() ?? '';
                        saveRememberedEmail(rememberRef.current?.checked && email ? email : null);
                    }}
                    className="space-y-4"
                >
                    {next && <input type="hidden" name="next" value={next} />}
                    <div>
                        <label htmlFor="login-email" className="block text-sm font-semibold text-slate-800 mb-1">
                            Correo electrónico
                        </label>
                        <input
                            ref={emailRef}
                            id="login-email"
                            name="email"
                            type="email"
                            required
                            placeholder="tu.correo@universidad.es"
                            autoComplete="username"
                            autoCapitalize="none"
                            spellCheck={false}
                            className={INPUT}
                        />
                    </div>

                    <div>
                        <label htmlFor="login-password" className="block text-sm font-semibold text-slate-800 mb-1">
                            Contraseña
                        </label>
                        <PasswordInput
                            id="login-password"
                            name="password"
                            required
                            placeholder="••••••••"
                            autoComplete="current-password"
                            className={INPUT}
                        />
                        <Link
                            href="/recuperar-contrasena"
                            className="tap mt-1.5 inline-block text-sm font-medium text-brand-700 underline hover:text-brand-800"
                        >
                            ¿Has olvidado tu contraseña?
                        </Link>
                    </div>

                    <div className="flex items-center gap-2.5">
                        <input
                            ref={rememberRef}
                            id="login-remember"
                            type="checkbox"
                            className="size-4 shrink-0 accent-brand-600 cursor-pointer"
                        />
                        <label htmlFor="login-remember" className="tap-area text-sm text-slate-700 cursor-pointer">
                            Recordar mi correo en este dispositivo
                        </label>
                    </div>

                    <SubmitButton
                        pendingLabel="Entrando…"
                        className={buttonClass('cta', 'lg', 'w-full')}
                    >
                        Entrar en ChronoShare
                    </SubmitButton>
                </form>
            ) : (
                <form action={signup} className="space-y-4">
                    <div>
                        <label htmlFor="signup-name" className="block text-sm font-semibold text-slate-800 mb-1">
                            Nombre completo *
                        </label>
                        <input
                            id="signup-name"
                            name="name"
                            type="text"
                            required
                            maxLength={TEXT_LIMITS.name}
                            autoComplete="name"
                            placeholder="Ej. Laura García"
                            className={INPUT}
                        />
                    </div>

                    <div>
                        <label htmlFor="signup-email" className="block text-sm font-semibold text-slate-800 mb-1">
                            Correo electrónico *
                        </label>
                        <input
                            id="signup-email"
                            name="email"
                            type="email"
                            required
                            placeholder="laura@alumno.uned.es"
                            autoComplete="email"
                            autoCapitalize="none"
                            spellCheck={false}
                            className={INPUT}
                        />
                    </div>

                    <div>
                        <label htmlFor="signup-password" className="block text-sm font-semibold text-slate-800 mb-1">
                            Contraseña *
                        </label>
                        <PasswordInput
                            id="signup-password"
                            name="password"
                            required
                            minLength={6}
                            aria-describedby="signup-password-hint"
                            autoComplete="new-password"
                            placeholder="••••••••"
                            className={INPUT}
                        />
                        <p id="signup-password-hint" className="mt-1 text-xs text-slate-600">
                            Al menos 6 caracteres.
                        </p>
                    </div>

                    {/* Afiliación opcional, plegada para que el registro sea corto (Hito 5, L-02) */}
                    <details className="group rounded-xl border border-slate-200">
                        <summary className="tap-area cursor-pointer list-none flex min-h-11 items-center justify-between gap-3 px-3.5 py-2.5 text-sm font-medium text-slate-800">
                            <GraduationCap aria-hidden="true" className="size-5 shrink-0 text-brand-700" />
                            <span className="flex-1">
                                Añadir mi universidad o comunidad{' '}
                                <span className="text-xs font-normal text-slate-600">(opcional, puedes hacerlo después)</span>
                            </span>
                            <ChevronDown aria-hidden="true" className="size-5 shrink-0 text-slate-500 transition-transform group-open:rotate-180" />
                        </summary>
                    <div className="px-3.5 pb-3.5 pt-1 space-y-3">
                        <div>
                            <UniversityCombobox
                                id="signup-university"
                                label="Universidad"
                                name="universityId"
                                universities={universities}
                                value={selectedUniversityId}
                                allLabel="Ninguna (comunidad no universitaria)"
                                onChange={(id) => {
                                    setSelectedUniversityId(id);
                                    setSelectedCenterId('');
                                }}
                            />
                        </div>

                        <div>
                            <label htmlFor="signup-campuscenterid" className="block text-sm font-semibold text-slate-800 mb-1">
                                Centro / Facultad / Campus
                            </label>
                            <select
                                id="signup-campuscenterid"
                                name="campusCenterId"
                                value={selectedCenterId}
                                onChange={(e) => setSelectedCenterId(e.target.value)}
                                disabled={!selectedUniversityId || loadingCenters}
                                className={`${INPUT} disabled:bg-slate-100 disabled:text-slate-500`}
                            >
                                <option value="">
                                    {!selectedUniversityId
                                        ? 'Primero elige una universidad'
                                        : loadingCenters
                                            ? 'Cargando centros oficiales...'
                                            : `— Selecciona un centro (${centers.length} disponibles) —`}
                                </option>
                                {centers.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name} ({c.municipality})
                                    </option>
                                ))}
                            </select>
                        </div>

                        {!selectedUniversityId && (
                            <div>
                                <label htmlFor="signup-universityorarea" className="block text-xs font-medium text-slate-600 mb-1">
                                    ¿No perteneces a una universidad? Indica tu barrio, asociación o centro
                                </label>
                                <input
                                    id="signup-universityorarea"
                                    name="universityOrArea"
                                    type="text"
                                    maxLength={TEXT_LIMITS.area}
                                    placeholder="Ej. Asociación Vecinal Centro, Escuela de Idiomas..."
                                    className={INPUT}
                                />
                            </div>
                        )}
                    </div>
                    </details>

                    <PrivacyConsent id="signup-privacy" />

                    <SubmitButton
                        pendingLabel="Creando tu cuenta…"
                        className={buttonClass('cta', 'lg', 'w-full')}
                    >
                        Registrarse y recibir 5 horas
                    </SubmitButton>
                </form>
            )}
        </div>
    );
}