import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { formatHours } from '@/lib/format';

/**
 * Cabecera de la portada con sesión (Hito 5, M-01): una línea con el saldo
 * para que el catálogo quede arriba.
 *
 * El título es estático (forma parte del HTML inicial y se pinta al momento,
 * LCP); solo el saludo con el saldo llega después, en una línea con su hueco
 * reservado para no mover nada (CLS). A los visitantes sin cookie de sesión
 * src/proxy.ts les sirve /inicio-visitante.
 */
export default function HomeHero() {
    return (
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
            <div className="space-y-1 min-w-0">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">¿Qué quieres aprender o enseñar hoy?</h1>
                <Suspense fallback={<p className="h-5 w-64 max-w-full rounded bg-slate-100 animate-pulse" aria-hidden="true" />}>
                    <MemberBalance />
                </Suspense>
            </div>
            <Link
                href="/services/new"
                className="tap shrink-0 inline-flex items-center justify-center bg-indigo-600 text-white px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-indigo-700 transition"
            >
                + Publicar
            </Link>
        </section>
    );
}

async function MemberBalance() {
    // Solo en cada petición: el cliente de Supabase lee la hora (caducidad del
    // token) y con cacheComponents eso no puede ocurrir en un prerenderizado.
    await connection();
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    const dbUser = user
        ? await prisma.user.findUnique({
              where: { id: user.id },
              select: { name: true, availableHours: true, heldHours: true },
          })
        : null;

    // Cookie caducada o sin perfil: invitación a entrar en lugar del saldo
    if (!dbUser) {
        return (
            <p className="text-sm text-slate-600">
                <Link href="/login" className="font-semibold text-indigo-700 hover:underline">
                    Entra
                </Link>{' '}
                para ver tu saldo y solicitar servicios.
            </p>
        );
    }

    return (
        <p className="text-sm text-slate-600">
            Hola, {dbUser.name.split(' ')[0]}: tienes{' '}
            <strong className="text-indigo-700">{formatHours(dbUser.availableHours)} disponibles</strong>
            {dbUser.heldHours > 0 && (
                <>
                    {' '}
                    y <strong className="text-amber-800">{formatHours(dbUser.heldHours)} reservadas</strong>
                </>
            )}
            .
        </p>
    );
}
