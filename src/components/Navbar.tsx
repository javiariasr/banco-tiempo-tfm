import Link from 'next/link';
import { connection } from 'next/server';
import { DisputeStatus, HelpOfferStatus, HelpRequestStatus, ReportStatus, UserRole } from '@prisma/client';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { signout } from '@/app/login/actions';
import NotificationBell from '@/components/NotificationBell';

export default async function Navbar() {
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

    return (
        <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-slate-200">
            <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
                <Link href="/" className="flex items-center gap-2 font-bold text-xl text-slate-900">
                    <span>ChronoShare</span>
                    <span className="text-indigo-600">⏳</span>
                </Link>

                <nav className="flex items-center gap-4">
                    <Link
                        href="/impact"
                        title="Impacto de la comunidad"
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-indigo-600 transition px-2 py-1"
                    >
                        <span>📊</span>
                        <span className="hidden lg:inline">Impacto</span>
                    </Link>
                    {dbUser ? (
                        <>
                            <div className="hidden sm:flex items-center gap-2 bg-indigo-50 text-indigo-800 px-3 py-1.5 rounded-full text-xs font-semibold border border-indigo-100">
                                <span>⏱️ {dbUser.availableHours.toFixed(1)}h disp.</span>
                                {dbUser.heldHours > 0 && (
                                    <span className="text-amber-700">({dbUser.heldHours.toFixed(1)}h ret.)</span>
                                )}
                            </div>

                            <Link
                                href="/exchanges"
                                className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-indigo-600 transition px-2 py-1"
                            >
                                <span>Mis intercambios</span>
                                {pendingActionsCount > 0 && (
                                    <span
                                        title={`${pendingActionsCount} ${pendingActionsCount === 1 ? 'acción pendiente' : 'acciones pendientes'}`}
                                        className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-amber-500 text-white text-[11px] font-bold leading-none"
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
                                    href={openReportsCount > 0 && openDisputesCount === 0 ? '/admin/reports' : '/admin/disputes'}
                                    title="Moderación: disputas, denuncias y auditoría"
                                    className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-indigo-600 transition px-2 py-1"
                                >
                                    <span>🛡️</span>
                                    <span className="hidden lg:inline">Moderación</span>
                                    {moderationCount > 0 && (
                                        <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-red-600 text-white text-[11px] font-bold leading-none">
                                            {moderationCount}
                                        </span>
                                    )}
                                </Link>
                            )}

                            <Link
                                href="/services/new"
                                className="bg-indigo-600 text-white px-3.5 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition"
                            >
                                + Publicar
                            </Link>

                            <Link
                                href="/profile"
                                title="Editar mi perfil"
                                className="flex items-center gap-1.5 text-sm text-slate-700 hover:text-indigo-600 font-medium px-2 py-1 rounded-lg hover:bg-slate-50 transition"
                            >
                                <span>👤</span>
                                <span className="hidden md:inline">{dbUser.name}</span>
                            </Link>
                            <form action={signout}>
                                <button
                                    type="submit"
                                    className="text-sm text-slate-500 hover:text-red-600 transition px-2 py-1"
                                >
                                    Salir
                                </button>
                            </form>
                        </>
                    ) : (
                        <Link
                            href="/login"
                            className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition"
                        >
                            Entrar / Registrarse
                        </Link>
                    )}
                </nav>
            </div>
        </header>
    );
}