import Link from 'next/link';
import { connection } from 'next/server';
import { redirect } from 'next/navigation';
import { DisputeStatus, HelpOfferStatus, HelpRequestStatus, ReportStatus, UserRole } from '@prisma/client';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { signout } from '@/app/login/actions';
import NotificationBell from '@/components/NotificationBell';
import MobileTabBar from '@/components/MobileTabBar';
import { BarChart3, Clock, LogOut, Menu, Plus, ShieldCheck, UserRound } from 'lucide-react';
import { formatHours } from '@/lib/format';
import SubmitButton from '@/components/SubmitButton';

/**
 * allowPendingWelcome: en las páginas que deben poder leerse antes de aceptar la
 * privacidad (textos legales, que se abren desde /bienvenida, y /verify), una
 * sesión de Google sin cuenta no se redirige; se ofrece «Terminar registro».
 */
export default async function Navbar({ allowPendingWelcome = false }: { allowPendingWelcome?: boolean } = {}) {
    await connection();
    const supabase = await createClient();
    const {
        data: { user: authUser },
    } = await supabase.auth.getUser();

    const [dbUser, pendingExchangesCount, pendingHelpOffersCount, notifications, unreadNotificationsCount] = authUser
        ? await Promise.all([
            prisma.user.findUnique({
                where: { id: authUser.id },
                select: { name: true, role: true, availableHours: true, heldHours: true },
            }),
            prisma.exchange.count({
                where: {
                    OR: [
                        // 1. Solicitudes recibidas pendientes de aceptar/rechazar
                        { providerId: authUser.id, status: 'PENDING' },
                        // 2. Intercambios activos en curso
                        {
                            status: 'ACCEPTED',
                            OR: [{ requesterId: authUser.id }, { providerId: authUser.id }],
                        },
                        // 3. Intercambios completados pendientes de valorar por el usuario
                        {
                            status: 'COMPLETED',
                            OR: [{ requesterId: authUser.id }, { providerId: authUser.id }],
                            reviews: { none: { authorId: authUser.id } },
                        },
                    ],
                },
            }),
            // 4. Ofertas de ayuda pendientes de decidir en mis peticiones abiertas
            prisma.helpOffer.count({
                where: {
                    status: HelpOfferStatus.PENDING,
                    request: { requesterId: authUser.id, status: HelpRequestStatus.OPEN },
                },
            }),
            prisma.notification.findMany({
                where: { userId: authUser.id },
                orderBy: { createdAt: 'desc' },
                take: 15,
            }),
            prisma.notification.count({
                where: { userId: authUser.id, isRead: false },
            }),
        ])
        : [null, 0, 0, [], 0];

    // Sesión de Google sin cuenta creada (Hito 6.4): falta aceptar la privacidad
    const pendingWelcome = Boolean(authUser && !dbUser);
    if (pendingWelcome && !allowPendingWelcome) redirect('/bienvenida');

    const pendingActionsCount = pendingExchangesCount + pendingHelpOffersCount;

    // Moderación pendiente (solo administradores): disputas abiertas + denuncias abiertas
    const [openDisputesCount, openReportsCount] =
        dbUser?.role === UserRole.ADMIN
            ? await Promise.all([
                prisma.dispute.count({ where: { status: DisputeStatus.OPEN } }),
                prisma.report.count({ where: { status: ReportStatus.OPEN } }),
            ])
            : [0, 0];
    const moderationCount = openDisputesCount + openReportsCount;
    const moderationHref = openReportsCount > 0 && openDisputesCount === 0 ? '/admin/reports' : '/admin/disputes';

    // En móvil y tableta (< lg) con sesión solo se ven logo, campana y menú ☰; el resto va
    // a la barra inferior (MobileTabBar) y al menú. Así la cabecera cabe en 360 px.
    const desktopOnly = 'hidden lg:inline-flex';

    return (
        <>
        <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-slate-200">
            <div className="container-list px-4 h-16 flex items-center justify-between gap-4">
                <Link href="/" className="flex items-center gap-2 font-bold text-xl text-slate-900 min-h-11">
                    <span>ChronoShare</span>
                    <span className="text-indigo-600">⏳</span>
                </Link>

                <nav className="flex items-center gap-2 lg:gap-4">
                    <Link
                        href="/impact"
                        title="Impacto de la comunidad"
                        className={`${dbUser ? desktopOnly : 'inline-flex'} tap items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-indigo-600 transition px-2 py-1`}
                    >
                        <BarChart3 aria-hidden="true" className="size-4 shrink-0" />
                        <span className="sr-only lg:hidden">Impacto</span>
                        <span className="hidden lg:inline">Impacto</span>
                    </Link>
                    {dbUser ? (
                        <>
                            <div className="hidden lg:flex items-center gap-2 bg-indigo-50 whitespace-nowrap text-indigo-800 px-3 py-1.5 rounded-full text-xs font-semibold border border-indigo-100">
                                <span className="inline-flex items-center gap-1"><Clock aria-hidden="true" className="size-3.5 shrink-0" /> {formatHours(dbUser.availableHours)} disponibles</span>
                                {dbUser.heldHours > 0 && (
                                    <span className="text-amber-800">· {formatHours(dbUser.heldHours)} reservadas</span>
                                )}
                            </div>

                            <Link
                                href="/exchanges"
                                className="hidden lg:inline-flex items-center whitespace-nowrap gap-1.5 text-sm font-medium text-slate-700 hover:text-indigo-600 transition px-2 py-1"
                            >
                                <span>Mis intercambios</span>
                                {pendingActionsCount > 0 && (
                                    <span
                                        title={`${pendingActionsCount} ${pendingActionsCount === 1 ? 'acción pendiente' : 'acciones pendientes'}`}
                                        className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-amber-400 text-amber-950 text-xs font-bold leading-none"
                                    >
                                        {pendingActionsCount}
                                    </span>
                                )}
                            </Link>

                            <NotificationBell
                                userId={authUser!.id}
                                initialNotifications={notifications.map((n) => ({
                                    ...n,
                                    createdAt: n.createdAt.toISOString(),
                                }))}
                                initialUnreadCount={unreadNotificationsCount}
                            />

                            {dbUser.role === UserRole.ADMIN && (
                                <Link
                                    href={moderationHref}
                                    title="Moderación: disputas, denuncias y auditoría"
                                    className="hidden lg:inline-flex items-center whitespace-nowrap gap-1.5 text-sm font-medium text-slate-700 hover:text-indigo-600 transition px-2 py-1"
                                >
                                    <ShieldCheck aria-hidden="true" className="size-4 shrink-0" />
                                    <span className="hidden lg:inline">Moderación</span>
                                    {moderationCount > 0 && (
                                        <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-red-600 text-white text-xs font-bold leading-none">
                                            {moderationCount}
                                        </span>
                                    )}
                                </Link>
                            )}

                            <Link
                                href="/services/new"
                                className="hidden lg:inline-flex items-center gap-1 whitespace-nowrap bg-indigo-600 text-white px-3.5 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition"
                            >
                                <Plus aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.5} />
                                Publicar
                            </Link>

                            <Link
                                href="/profile"
                                title="Editar mi perfil"
                                className="hidden lg:flex items-center gap-1.5 whitespace-nowrap text-sm text-slate-700 hover:text-indigo-600 font-medium px-2 py-1 rounded-lg hover:bg-slate-50 transition"
                            >
                                <UserRound aria-hidden="true" className="size-4 shrink-0" />
                                <span className="sr-only xl:not-sr-only xl:whitespace-nowrap">{dbUser.name}</span>
                            </Link>
                            <form action={signout} className="hidden lg:block">
                                <SubmitButton
                                    pendingLabel="Saliendo…"
                                    className="text-sm text-slate-500 hover:text-red-600 transition px-2 py-1 cursor-pointer"
                                >
                                    Salir
                                </SubmitButton>
                            </form>

                            {/* Menú ☰ (solo móvil): ventana emergente nativa, se cierra tocando fuera */}
                            <button
                                type="button"
                                popoverTarget="mobile-menu"
                                aria-label="Abrir menú"
                                className="lg:hidden relative inline-flex items-center justify-center w-11 h-11 rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                                <Menu aria-hidden="true" className="size-6" />
                                {moderationCount > 0 && (
                                    <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-red-600 ring-2 ring-white" />
                                )}
                            </button>
                            <div
                                id="mobile-menu"
                                popover="auto"
                                className="lg:hidden m-0 inset-auto top-[4.25rem] right-2 w-[min(18rem,calc(100vw-1rem))] rounded-2xl border border-slate-200 bg-white p-2 shadow-xl text-sm text-slate-700"
                            >
                                <div className="px-3 py-2.5 border-b border-slate-100">
                                    <p className="font-semibold text-slate-900 truncate">{dbUser.name}</p>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        <Clock aria-hidden="true" className="inline size-3.5 -mt-0.5" />{' '}<strong className="text-indigo-700">{formatHours(dbUser.availableHours)}</strong> disponibles
                                        {dbUser.heldHours > 0 && (
                                            <>
                                                {' · '}
                                                <span className="text-amber-800">{formatHours(dbUser.heldHours)} reservadas</span>
                                            </>
                                        )}
                                    </p>
                                </div>
                                <Link href="/profile" className="flex items-center gap-3 px-3 py-3 rounded-lg hover:bg-slate-50">
                                    <UserRound aria-hidden="true" className="size-4 shrink-0" /> Mi perfil
                                </Link>
                                {dbUser.role === UserRole.ADMIN && (
                                    <Link href={moderationHref} className="flex items-center gap-3 px-3 py-3 rounded-lg hover:bg-slate-50">
                                        <ShieldCheck aria-hidden="true" className="size-4 shrink-0" />
                                        <span className="flex-1">Moderación</span>
                                        {moderationCount > 0 && (
                                            <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-red-600 text-white text-xs font-bold leading-none">
                                                {moderationCount}
                                            </span>
                                        )}
                                    </Link>
                                )}
                                <form action={signout} className="border-t border-slate-100 mt-1 pt-1">
                                    <SubmitButton
                                        pendingLabel="Saliendo…"
                                        className="w-full flex items-center gap-3 px-3 py-3 rounded-lg text-left text-red-700 hover:bg-red-50 cursor-pointer"
                                    >
                                        <LogOut aria-hidden="true" className="size-4 shrink-0" /> Cerrar sesión
                                    </SubmitButton>
                                </form>
                            </div>
                        </>
                    ) : pendingWelcome ? (
                        <Link
                            href="/bienvenida"
                            className="tap whitespace-nowrap bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition"
                        >
                            Terminar registro
                        </Link>
                    ) : (
                        <Link
                            href="/login"
                            className="tap whitespace-nowrap bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition"
                        >
                            <span className="sm:hidden">Entrar</span>
                            <span className="hidden sm:inline">Entrar / Registrarse</span>
                        </Link>
                    )}
                </nav>
            </div>
        </header>
        {dbUser && <MobileTabBar pendingActionsCount={pendingActionsCount} />}
        </>
    );
}