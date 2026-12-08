import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { prisma } from '@/lib/prisma';
import LoginForm from './LoginForm';

async function LoginContent({
    searchParams,
}: {
    searchParams: Promise<{ error?: string; mode?: string }>;
}) {
    await connection();
    const { error, mode } = await searchParams;

    const universities = await prisma.university.findMany({
        select: {
            id: true,
            name: true,
            acronym: true,
        },
        orderBy: { name: 'asc' },
    });

    return (
        <LoginForm
            universities={universities}
            initialMode={mode === 'signup' ? 'signup' : 'login'}
            errorMessage={error}
        />
    );
}

export default function LoginPage({
    searchParams,
}: {
    searchParams: Promise<{ error?: string; mode?: string }>;
}) {
    return (
        <main
            id="main"
            tabIndex={-1}
            className="min-h-screen bg-slate-50 flex flex-col items-center justify-center px-4 py-12"
        >
            <div className="mb-6 text-center space-y-1">
                <Link href="/" className="tap text-2xl font-extrabold text-indigo-600 tracking-tight">
                    ⏳ ChronoShare
                </Link>
                <p className="text-xs text-slate-500">
                    Comunidad universitaria y vecinal de intercambio de tiempo
                </p>
            </div>

            <Suspense fallback={<div className="text-sm text-slate-500">Cargando acceso...</div>}>
                <LoginContent searchParams={searchParams} />
            </Suspense>

            <Link href="/" className="tap mt-6 text-sm font-medium text-slate-600 hover:text-indigo-600 transition">
                ← Volver al marketplace
            </Link>
        </main>
    );
}