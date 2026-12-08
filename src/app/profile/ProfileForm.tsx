'use client';

import { useState, useEffect, useMemo } from 'react';
import { updateProfile } from './actions';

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

    // Sincronizar estado si cambian las props tras guardar
    useEffect(() => {
        setSelectedUniversityId(profile.universityId);
        setSelectedCenterId(profile.campusCenterId);
        setCenters(initialCenters);
    }, [profile.universityId, profile.campusCenterId, initialCenters]);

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
                        {profile.availableHours.toFixed(1)} h
                    </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
                    <p className="text-xs font-medium text-slate-500">Horas retenidas (Escrow)</p>
                    <p className="text-2xl font-bold text-amber-600 mt-1">
                        {profile.heldHours.toFixed(1)} h
                    </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
                    <p className="text-xs font-medium text-slate-500">Reputación</p>
                    <p className="text-2xl font-bold text-slate-900 mt-1">
                        {profile.ratingCount > 0
                            ? `⭐ ${profile.ratingAvg.toFixed(1)} (${profile.ratingCount})`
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
                    <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
                        ✓ Tus cambios se han guardado correctamente.
                    </div>
                )}

                {errorMessage && (
                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700">
                        {errorMessage}
                    </div>
                )}

                <form action={updateProfile} className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">
                                Nombre completo *
                            </label>
                            <input
                                name="name"
                                type="text"
                                required
                                defaultValue={profile.name}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">
                                Correo electrónico
                            </label>
                            <input
                                type="email"
                                disabled
                                value={profile.email}
                                className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500 cursor-not-allowed"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">
                            Sobre mí / Biografía
                        </label>
                        <textarea
                            name="bio"
                            rows={3}
                            defaultValue={profile.bio}
                            placeholder="Cuéntale a la comunidad qué estudias, qué se te da bien o qué te gustaría aprender..."
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                        />
                    </div>

                    {/* Bloque de Universidad y Centro */}
                    <div className="pt-4 border-t border-slate-100 space-y-4">
                        <h3 className="text-sm font-semibold text-slate-800">
                            Afiliación académica o comunidad
                        </h3>

                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">
                                Universidad
                            </label>
                            <input type="hidden" name="universityId" value={selectedUniversityId} />
                            <input
                                type="text"
                                value={uniFilter}
                                onChange={(e) => setUniFilter(e.target.value)}
                                placeholder="🔍 Filtrar universidad por nombre o siglas (ej. UCM, UNED, UPM)..."
                                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs mb-1.5 focus:bg-white focus:border-indigo-500 focus:outline-none"
                            />
                            <select
                                value={selectedUniversityId}
                                onChange={(e) => handleUniversityChange(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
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
                            <label className="block text-sm font-medium text-slate-700 mb-1">
                                Centro / Facultad / Campus
                            </label>
                            <input type="hidden" name="campusCenterId" value={selectedCenterId} />
                            <select
                                value={selectedCenterId}
                                onChange={(e) => setSelectedCenterId(e.target.value)}
                                disabled={!selectedUniversityId || loadingCenters}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100 disabled:text-slate-400 focus:border-indigo-500 focus:outline-none"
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
                                <label className="block text-xs font-medium text-slate-600 mb-1">
                                    Barrio, asociación o centro no universitario
                                </label>
                                <input
                                    name="universityOrArea"
                                    type="text"
                                    defaultValue={profile.universityOrArea}
                                    placeholder="Ej. Asociación Vecinal Centro, Escuela Oficial de Idiomas..."
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                                />
                            </div>
                        )}
                    </div>

                    <div className="pt-2 flex justify-end">
                        <button
                            type="submit"
                            className="tap bg-indigo-600 text-white py-2.5 px-6 rounded-lg text-sm font-semibold hover:bg-indigo-700 transition cursor-pointer"
                        >
                            Guardar cambios
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}