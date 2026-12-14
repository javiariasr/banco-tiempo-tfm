import type { ReactNode } from 'react';
import Link from 'next/link';
import Logo from '@/components/Logo';
import NavLink from '@/components/NavLink';
import UserMenu from '@/components/UserMenu';
import { buttonClass } from '@/components/ui/button';
import { connection } from 'next/server';
import { redirect } from 'next/navigation';
import { DisputeStatus, HelpOfferStatus, HelpRequestStatus, ReportStatus, UserRole } from '@prisma/client';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { signout } from '@/app/login/actions';
import NotificationBell from '@/components/NotificationBell';
import MobileTabBar from '@/components/MobileTabBar';
import { ArrowLeftRight, BarChart3, Clock, LogOut, Plus, ShieldCheck, UserRound } from 'lucide-react';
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

    const moderationBadge = moderationCount > 0 && (
        <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-red-600 text-white text-xs font-bold leading-none">
            {moderationCount}
        </span>
    );
    const menuItem = 'flex items-center gap-3 rounded-xl px-3 py-3 font-medium transition hover:bg-brand-50 hover:text-brand-700';

    // En móvil y tableta (< lg) con sesión solo se ven logo, campana y menú; el resto va
    // a la barra inferior (MobileTabBar) y al menú. Así la cabecera cabe en 320 px.
    return (
        <>
            <NavbarFrame>
                <nav aria-label="Principal" className="flex items-center gap-1 max-sm:ml-1 lg:ml-4">
                    <NavLink
                        href="/impact"
                        title="Impacto de la comunidad"
                        className={dbUser ? 'hidden lg:inline-flex' : 'inline-flex'}
                    >
                        <BarChart3 aria-hidden="true" className="size-4 shrink-0" />
                        <span className={dbUser ? '' : 'sr-only sm:not-sr-only'}>Impacto</span>
                    </NavLink>
                    {dbUser && (
                        <NavLink href="/exchanges" className="hidden lg:inline-flex">
                            Mis intercambios
                            {pendingActionsCount > 0 && (
                                <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-amber-400 text-amber-950 text-xs font-bold leading-none">
                                    {pendingActionsCount}
                                    <span className="sr-only">
                                        {pendingActionsCount === 1 ? ' acción pendiente' : ' acciones pendientes'}
                                    </span>
                                </span>
                            )}
                        </NavLink>
                    )}
                    {dbUser?.role === UserRole.ADMIN && (
                        <NavLink
                            href={moderationHref}
                            section="/admin"
                            title="Moderación: disputas, denuncias y auditoría"
                            className="hidden lg:inline-flex"
                        >
                            <ShieldCheck aria-hidden="true" className="size-4 shrink-0" />
                            <span className="sr-only xl:not-sr-only">Moderación</span>
                            {moderationBadge}
                        </NavLink>
                    )}
                </nav>

                <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
                    {dbUser ? (
                        <>
                            <Link
                                href="/exchanges"
                                title="Tu monedero de horas"
                                className="border-gradient-brand hidden lg:flex items-center gap-2.5 whitespace-nowrap rounded-full py-1 pl-1 pr-4 text-sm text-slate-600 transition hover:shadow-card"
                            >
                                <span className="bg-gradient-brand grid size-7 place-items-center rounded-full text-white">
                                    <Clock aria-hidden="true" className="size-4" />
                                </span>
                                <span>
                                    <strong className="text-brand-700">{formatHours(dbUser.availableHours)}</strong> disponibles
                                </span>
                                {dbUser.heldHours > 0 && (
                                    <span className="hidden xl:inline border-l border-line pl-2.5">
                                        <strong className="text-amber-700">{formatHours(dbUser.heldHours)}</strong> reservadas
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

                            <Link
                                href="/services/new"
                                className={buttonClass('cta', 'md', 'max-lg:hidden whitespace-nowrap !rounded-full')}
                            >
                                <Plus aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.5} />
                                Publicar
                            </Link>

                            <UserMenu
                                name={dbUser.name}
                                alert={moderationCount > 0}
                                alertLabel={`${moderationCount} en moderación`}
                            >
                                <div className="rounded-xl bg-canvas p-3">
                                    <p className="truncate font-bold text-ink">{dbUser.name}</p>
                                    <dl className="mt-2 grid grid-cols-2 gap-2">
                                        <div>
                                            <dt className="text-xs text-slate-600">Disponibles</dt>
                                            <dd className="text-lg font-extrabold text-brand-700">{formatHours(dbUser.availableHours)}</dd>
                                        </div>
                                        <div>
                                            <dt className="text-xs text-slate-600">Reservadas</dt>
                                            <dd className="text-lg font-extrabold text-amber-700">{formatHours(dbUser.heldHours)}</dd>
                                        </div>
                                    </dl>
                                </div>
                                <div className="pt-1">
                                    <Link href="/profile" className={menuItem}>
                                        <UserRound aria-hidden="true" className="size-4 shrink-0" /> Mi perfil
                                    </Link>
                                    <Link href="/exchanges" className={menuItem}>
                                        <ArrowLeftRight aria-hidden="true" className="size-4 shrink-0" /> Mis intercambios
                                    </Link>
                                    {dbUser.role === UserRole.ADMIN && (
                                        <Link href={moderationHref} className={menuItem}>
                                            <ShieldCheck aria-hidden="true" className="size-4 shrink-0" />
                                            <span className="flex-1">Moderación</span>
                                            {moderationBadge}
                                        </Link>
                                    )}
                                </div>
                                <form action={signout} className="mt-1 border-t border-line pt-1">
                                    <SubmitButton
                                        pendingLabel="Saliendo…"
                                        className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left font-medium text-red-700 transition hover:bg-red-50 cursor-pointer"
                                    >
                                        <LogOut aria-hidden="true" className="size-4 shrink-0" /> Cerrar sesión
                                    </SubmitButton>
                                </form>
                            </UserMenu>
                        </>
                    ) : pendingWelcome ? (
                        <Link href="/bienvenida" className={buttonClass('primary', 'md', 'whitespace-nowrap !rounded-full')}>
                            Terminar registro
                        </Link>
                    ) : (
                        <Link href="/login" className={buttonClass('primary', 'md', 'whitespace-nowrap !rounded-full')}>
                            <span>
                                Entrar<span className="max-sm:hidden"> o registrarse</span>
                            </span>
                        </Link>
                    )}
                </div>
            </NavbarFrame>
            {dbUser && <MobileTabBar pendingActionsCount={pendingActionsCount} />}
        </>
    );
}

/**
 * Cabecera con el logo. PageShell la usa también mientras se comprueba la
 * sesión, para que el logo no aparezca de golpe después que la página.
 */
export function NavbarFrame({ children }: { children?: ReactNode }) {
    return (
        <header className="sticky top-0 z-30 border-b border-line bg-white/90 px-4 backdrop-blur">
            <div className="container-list flex h-16 items-center gap-1 sm:gap-2">
                <Link href="/" className="flex min-h-11 shrink-0 items-center">
                    <Logo />
                </Link>
                {children}
            </div>
        </header>
    );
}
