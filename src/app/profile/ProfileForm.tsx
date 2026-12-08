'use client';

import { useState, useMemo } from 'react';
import { updateProfile } from './actions';
import Alert from '@/components/Alert';
import { formatHours, formatRating } from '@/lib/format';
import SubmitButton from '@/components/SubmitButton';
import HoursExplainer from '@/components/HoursExplainer';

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
    availableHours: number;
    heldHours: number;
    ratingAvg: number;
    ratingCount: number;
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
    const [uniFilter, setUniFilter] = useState('');
    const [selectedUniversityId, setSelectedUniversityId] = useState(profile.universityId);
    const [centers, setCenters] = useState<CampusCenterOption[]>(initialCenters);
    const [selectedCenterId, setSelectedCenterId] = useState(profile.campusCenterId);
    const [loadingCenters, setLoadingCenters] = useState(false);

    const filteredUniversities = useMemo(() => {
        const q = uniFilter.trim().toLowerCase();
        if (!q) return universities;
        return universities.filter(
            (u) =>
                u.name.toLowerCase().includes(q) ||
                (u.acronym && u.acronym.toLowerCase().includes(q))
        );
    }, [universities, uniFilter]);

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
        <div className="space-y-6">
            {/* Tarjeta resumen de saldo y reputación */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
                    <p className="text-xs font-medium text-slate-500">Saldo disponible</p>
                    <p className="text-2xl font-bold text-indigo-600 mt-1">
                        {formatHours(profile.availableHours)}
                    </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
                    <p className="text-xs font-medium text-slate-500">Horas reservadas</p>
                    <p className="text-2xl font-bold text-amber-700 mt-1">
                        {formatHours(profile.heldHours)}
                    </p>
                    <HoursExplainer id="profile" label="¿Qué son?" />
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
                    <p className="text-xs font-medium text-slate-500">Reputación</p>
                    <p className="text-2xl font-bold text-slate-900 mt-1">
                        {profile.ratingCount > 0
                            ? `⭐ ${formatRating(profile.ratingAvg)} (${profile.ratingCount})`
                            : 'Sin valoraciones'}
                    </p>
                </div>
            </div>

            {/* Formulario de edición */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-2xs space-y-6">
                <div>
                    <h2 className="text-lg font-bold text-slate-900">Datos personales y afiliación</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                        Esta información se muestra en tus servicios publicados y ayuda a coordinar intercambios presenciales.
                    </p>
                </div>

                {saved && (
                    <Alert variant="success">
                        ✓ Tus cambios se han guardado correctamente.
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
                                defaultValue={profile.name}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                            />
                        </div>

                        <div>
                            <label htmlFor="profile-correo-electronico" className="block text-sm font-medium text-slate-700 mb-1">
                                Correo electrónico
                            </label>
                            <input
                                id="profile-correo-electronico"
                                type="email"
                                disabled
                                value={profile.email}
                                className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500 cursor-not-allowed"
                            />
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
                            defaultValue={profile.bio}
                            placeholder="Cuéntale a la comunidad qué estudias, qué se te da bien o qué te gustaría aprender..."
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                        />
                    </div>

                    {/* Bloque de Universidad y Centro */}
                    <div className="pt-4 border-t border-slate-100 space-y-4">
                        <h3 className="text-sm font-semibold text-slate-800">
                            Afiliación académica o comunidad
                        </h3>

                        <div>
                            <label htmlFor="profile-university" className="block text-sm font-medium text-slate-700 mb-1">
                                Universidad
                            </label>
                            <input type="hidden" name="universityId" value={selectedUniversityId} />
                            <input
                                aria-label="Filtrar la lista de universidades por nombre o siglas"
                                type="text"
                                value={uniFilter}
                                onChange={(e) => setUniFilter(e.target.value)}
                                placeholder="🔍 Filtrar universidad por nombre o siglas (ej. UCM, UNED, UPM)..."
                                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs mb-1.5 focus:bg-white focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                            />
                            <select
                                id="profile-university"
                                value={selectedUniversityId}
                                onChange={(e) => handleUniversityChange(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                            >
                                <option value="">
                                    — Ninguna / Comunidad no universitaria ({filteredUniversities.length} disponibles) —
                                </option>
                                {filteredUniversities.map((u) => (
                                    <option key={u.id} value={u.id}>
                                        {u.acronym ? `${u.acronym} — ${u.name}` : u.name}
                                    </option>
                                ))}
                            </select>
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
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100 disabled:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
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
                                <label htmlFor="profile-universityorarea" className="block text-xs font-medium text-slate-600 mb-1">
                                    Barrio, asociación o centro no universitario
                                </label>
                                <input
                                    id="profile-universityorarea"
                                    name="universityOrArea"
                                    type="text"
                                    defaultValue={profile.universityOrArea}
                                    placeholder="Ej. Asociación Vecinal Centro, Escuela Oficial de Idiomas..."
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                                />
                            </div>
                        )}
                    </div>

                    <div className="pt-2 flex justify-end">
                        <SubmitButton
                            pendingLabel="Guardando…"
                            className="tap bg-indigo-600 text-white py-2.5 px-6 rounded-lg text-sm font-semibold hover:bg-indigo-700 transition cursor-pointer"
                        >
                            Guardar cambios
                        </SubmitButton>
                    </div>
                </form>
            </div>
        </div>
    );
}