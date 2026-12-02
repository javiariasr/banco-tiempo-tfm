import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import Navbar from '@/components/Navbar';
import ProfileForm from './ProfileForm';

async function ProfileContent({
    searchParams,
}: {
    searchParams: Promise<{ saved?: string; error?: string }>;
}) {
    await connection();
    const { saved, error } = await searchParams;

    const supabase = await createClient();
    const {
        data: { user: authUser },
    } = await supabase.auth.getUser();

    if (!authUser) {
        redirect('/login');
    }

    const [dbUser, universities] = await Promise.all([
        prisma.user.findUnique({
            where: { id: authUser.id },
            select: {
                email: true,
                name: true,
                bio: true,
                universityId: true,
                campusCenterId: true,
                universityOrArea: true,
                availableHours: true,
                heldHours: true,
                ratingAvg: true,
                ratingCount: true,
            },
        }),
        prisma.university.findMany({
            select: {
                id: true,
                name: true,
                acronym: true,
            },
            orderBy: { name: 'asc' },
        }),
    ]);

    if (!dbUser) {
        redirect('/login');
    }

    const initialCenters = dbUser.universityId
        ? await prisma.campusCenter.findMany({
            where: { universityId: dbUser.universityId },
            select: {
                id: true,
                name: true,
                centerType: true,
                municipality: true,
            },
            orderBy: { name: 'asc' },
        })
        : [];

    return (
        <ProfileForm
            profile={{
                email: dbUser.email,
                name: dbUser.name,
                bio: dbUser.bio || '',
                universityId: dbUser.universityId || '',
                campusCenterId: dbUser.campusCenterId || '',
                universityOrArea: !dbUser.universityId ? dbUser.universityOrArea || '' : '',
                availableHours: dbUser.availableHours,
                heldHours: dbUser.heldHours,
                ratingAvg: dbUser.ratingAvg,
                ratingCount: dbUser.ratingCount,
            }}
            universities={universities}
            initialCenters={initialCenters}
            saved={saved === '1'}
            errorMessage={error}
        />
    );
}

export default function ProfilePage({
    searchParams,
}: {
    searchParams: Promise<{ saved?: string; error?: string }>;
}) {
    return (
        <div className="min-h-screen bg-slate-50">
            <Suspense fallback={<div className="h-16 bg-white border-b border-slate-200" />}>
                <Navbar />
            </Suspense>

            <main className="max-w-3xl mx-auto px-4 py-8 space-y-6">
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900">Mi Perfil</h1>
                        <p className="text-sm text-slate-500">
                            Gestiona tu información pública y tu centro universitario
                        </p>
                    </div>
                    <Link href="/" className="text-sm text-indigo-600 hover:underline">
                        ← Volver al Marketplace
                    </Link>
                </div>

                <Suspense fallback={<div className="text-sm text-slate-500">Cargando perfil...</div>}>
                    <ProfileContent searchParams={searchParams} />
                </Suspense>
            </main>
        </div>
    );
}