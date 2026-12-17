'use client';

import { useState } from 'react';
import { updateProfile } from './actions';
import Alert from '@/components/Alert';
import SubmitButton from '@/components/SubmitButton';
import { buttonClass } from '@/components/ui/button';
import UniversityCombobox from '@/components/UniversityCombobox';
import { TEXT_LIMITS } from '@/lib/text-limits';

export interface UniversityOption {
    id: string;
    name: string;
    acronym: string | null;
}

export interface CampusCenterOption {
    id: string;
    name: string;
    centerType: string;
    municipality: string;
}

interface InitialProfileData {
    email: string;
    name: string;
    bio: string;
    universityId: string;
    campusCenterId: string;
    universityOrArea: string;
}

export default function ProfileForm({
    profile,
    universities,
    initialCenters,
    saved,
    errorMessage,
}: {
    profile: InitialProfileData;
    universities: UniversityOption[];
    initialCenters: CampusCenterOption[];
    saved?: boolean;
    errorMessage?: string;
}) {
    const [selectedUniversityId, setSelectedUniversityId] = useState(profile.universityId);
    const [centers, setCenters] = useState<CampusCenterOption[]>(initialCenters);
    const [selectedCenterId, setSelectedCenterId] = useState(profile.campusCenterId);
    const [loadingCenters, setLoadingCenters] = useState(false);


    const handleUniversityChange = async (newUniversityId: string) => {
        setSelectedUniversityId(newUniversityId);
        setSelectedCenterId('');

        if (!newUniversityId) {
            setCenters([]);
            return;
        }

        setLoadingCenters(true);
        try {
            const res = await fetch(`/api/universities/${newUniversityId}/centers`);
            const data = await res.json();
            setCenters(Array.isArray(data.centers) ? data.centers : []);
        } catch {
            setCenters([]);
        } finally {
            setLoadingCenters(false);
        }
    };

    return (
        <div className="min-w-0 space-y-6">
            {/* Formulario de edición */}
            <div className="bg-white rounded-3xl border border-line p-6 sm:p-8 shadow-card space-y-6">
                <div>
                    <h2 className="text-lg font-bold tracking-tight text-ink">Datos personales y afiliación</h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                        Esta información se muestra en tus servicios publicados y ayuda a coordinar intercambios presenciales.
                    </p>
                </div>

                {saved && (
                    <Alert variant="success">
                        Tus cambios se han guardado correctamente.
                    </Alert>
                )}

                {errorMessage && (
                    <Alert variant="error">
                        {errorMessage}
                    </Alert>
                )}

                <form action={updateProfile} className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label htmlFor="profile-name" className="block text-sm font-medium text-slate-700 mb-1">
                                Nombre completo *
                            </label>
                            <input
                                id="profile-name"
                                name="name"
                                type="text"
                                required
                                maxLength={TEXT_LIMITS.name}
                                defaultValue={profile.name}
                                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
                            />
                        </div>

                        <div>
                            <label htmlFor="profile-correo-electronico" className="block text-sm font-medium text-slate-700 mb-1">
                                Correo electrónico
                            </label>
                            <input
                                id="profile-correo-electronico"
                                type="email"
                                readOnly
                                value={profile.email}
                                aria-describedby="profile-email-hint"
                                className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-700"
                            />
                            {/* Hito 5, P-03: se puede leer y copiar; se explica por qué no se edita */}
                            <p id="profile-email-hint" className="mt-1 text-xs text-slate-600">
                                Es tu usuario de acceso y no se puede cambiar.
                            </p>
                        </div>
                    </div>

                    <div>
                        <label htmlFor="profile-bio" className="block text-sm font-medium text-slate-700 mb-1">
                            Sobre mí / Biografía
                        </label>
                        <textarea
                            id="profile-bio"
                            name="bio"
                            rows={3}
                            maxLength={TEXT_LIMITS.bio}
                            defaultValue={profile.bio}
                            placeholder="Cuéntale a la comunidad qué estudias, qué se te da bien o qué te gustaría aprender..."
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
                        />
                    </div>

                    {/* Bloque de Universidad y Centro */}
                    <div className="pt-4 border-t border-line space-y-4">
                        <h3 className="text-sm font-semibold text-slate-800">
                            Afiliación académica o comunidad
                        </h3>

                        <div>
                            <UniversityCombobox
                                id="profile-university"
                                label="Universidad"
                                name="universityId"
                                universities={universities}
                                value={selectedUniversityId}
                                allLabel="Ninguna / comunidad no universitaria"
                                onChange={handleUniversityChange}
                            />
                        </div>

                        <div>
                            <label htmlFor="profile-centro-facultad-campus" className="block text-sm font-medium text-slate-700 mb-1">
                                Centro / Facultad / Campus
                            </label>
                            <input type="hidden" name="campusCenterId" value={selectedCenterId} />
                            <select
                                id="profile-centro-facultad-campus"
                                value={selectedCenterId}
                                onChange={(e) => setSelectedCenterId(e.target.value)}
                                disabled={!selectedUniversityId || loadingCenters}
                                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100 disabled:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
                            >
                                <option value="">
                                    {!selectedUniversityId
                                        ? 'Selecciona primero una universidad'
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
                                <label htmlFor="profile-universityorarea" className="block text-sm font-medium text-slate-700 mb-1">
                                    Barrio, asociación o centro no universitario
                                </label>
                                <input
                                    id="profile-universityorarea"
                                    name="universityOrArea"
                                    type="text"
                                    maxLength={TEXT_LIMITS.area}
                                    defaultValue={profile.universityOrArea}
                                    placeholder="Ej. Asociación Vecinal Centro, Escuela Oficial de Idiomas..."
                                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
                                />
                            </div>
                        )}
                    </div>

                    <div className="pt-2 flex justify-end">
                        <SubmitButton
                            pendingLabel="Guardando…"
                            className={buttonClass('primary', 'md', 'max-sm:w-full')}
                        >
                            Guardar cambios
                        </SubmitButton>
                    </div>
                </form>
            </div>
        </div>
    );
}