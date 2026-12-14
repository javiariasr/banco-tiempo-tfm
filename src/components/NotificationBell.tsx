'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { NotificationType } from '@prisma/client';
import {
    AlertTriangle,
    Ban,
    Bell,
    CalendarClock,
    CalendarDays,
    CalendarOff,
    CalendarX,
    CheckCircle2,
    Clock,
    Flag,
    Gift,
    Handshake,
    HandHelping,
    Hourglass,
    Inbox,
    MessageCircle,
    PartyPopper,
    Scale,
    ShieldCheck,
    Star,
    Users,
    XCircle,
    type LucideIcon,
} from 'lucide-react';
import { createClient } from '@/utils/supabase/client';
import {
    markAllNotificationsRead,
    markNotificationRead,
} from '@/app/notifications/actions';

export interface NotificationItem {
    id: string;
    type: NotificationType;
    title: string;
    body: string;
    link: string | null;
    isRead: boolean;
    createdAt: string;
}

// Iconos SVG por tipo de aviso, con currentColor (Hito 5, G-13)
const TYPE_ICONS: Record<NotificationType, LucideIcon> = {
    EXCHANGE_REQUESTED: Clock,
    EXCHANGE_ACCEPTED: Handshake,
    EXCHANGE_COMPLETED: CheckCircle2,
    EXCHANGE_CANCELLED: XCircle,
    EXCHANGE_SCHEDULED: CalendarDays,
    EXCHANGE_DISPUTED: AlertTriangle,
    DISPUTE_RESOLVED: Scale,
    EXCHANGE_PENDING_REMINDER: Hourglass,
    NEW_MESSAGE: MessageCircle,
    NEW_REVIEW: Star,
    HELP_OFFER_RECEIVED: HandHelping,
    HELP_OFFER_ACCEPTED: PartyPopper,
    HELP_OFFER_NOT_SELECTED: Inbox,
    REPORT_CREATED: Flag,
    REPORT_RESOLVED: ShieldCheck,
    CONTENT_REMOVED: Ban,
    WORKSHOP_BOOKED: Users,
    WORKSHOP_CANCELLED: CalendarX,
    HOURS_RECEIVED: Gift,
    SCHEDULE_PROPOSED: CalendarClock,
    SCHEDULE_DECLINED: CalendarOff,
};

function formatRelativeTime(isoDate: string, nowMs: number): string {
    const diffMs = nowMs - new Date(isoDate).getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return 'Ahora';
    if (diffMin < 60) return `Hace ${diffMin} min`;
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return `Hace ${diffHours} h`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `Hace ${diffDays} d`;
    return new Intl.DateTimeFormat('es-ES', {
        day: '2-digit',
        month: 'short',
    }).format(new Date(isoDate));
}

export default function NotificationBell({
    userId,
    initialNotifications,
    initialUnreadCount,
}: {
    userId: string;
    initialNotifications: NotificationItem[];
    initialUnreadCount: number;
}) {
    const router = useRouter();
    const containerRef = useRef<HTMLDivElement>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const [isOpen, setIsOpen] = useState(false);
    const [openedAtMs, setOpenedAtMs] = useState(0);
    const [isPending, startTransition] = useTransition();

    const ssrVersion = `${initialUnreadCount}:${initialNotifications[0]?.id ?? 'empty'}`;
    const [polledState, setPolledState] = useState<{
        notifications: NotificationItem[];
        unreadCount: number;
        baseVersion: string;
    } | null>(null);
    const [realtimeItems, setRealtimeItems] = useState<NotificationItem[]>([]);
    const [optimisticReadIds, setOptimisticReadIds] = useState<string[]>([]);

    const baseNotifications =
        polledState && polledState.baseVersion === ssrVersion
            ? polledState.notifications
            : initialNotifications;
    const baseUnreadCount =
        polledState && polledState.baseVersion === ssrVersion
            ? polledState.unreadCount
            : initialUnreadCount;

    const { notifications, unreadCount } = useMemo(() => {
        const readSet = new Set(optimisticReadIds);
        const existingIds = new Set(baseNotifications.map((item) => item.id));
        const extraItems = realtimeItems.filter((item) => !existingIds.has(item.id));
        const merged = [...extraItems, ...baseNotifications].slice(0, 15).map((item) =>
            readSet.has(item.id) ? { ...item, isRead: true } : item
        );

        const extraUnread = extraItems.filter(
            (item) => !item.isRead && !readSet.has(item.id)
        ).length;
        const newlyReadFromBase = baseNotifications.filter(
            (item) => !item.isRead && readSet.has(item.id)
        ).length;

        return {
            notifications: merged,
            unreadCount: Math.max(0, baseUnreadCount + extraUnread - newlyReadFromBase),
        };
    }, [baseNotifications, baseUnreadCount, realtimeItems, optimisticReadIds]);

    const syncNotifications = useCallback(async () => {
        try {
            const res = await fetch('/api/notifications', { cache: 'no-store' });
            if (!res.ok) return;
            const data = (await res.json()) as {
                notifications?: NotificationItem[];
                unreadCount?: number;
            };
            if (Array.isArray(data.notifications) && typeof data.unreadCount === 'number') {
                setOpenedAtMs(Date.now());
                setPolledState({
                    notifications: data.notifications,
                    unreadCount: data.unreadCount,
                    baseVersion: ssrVersion,
                });
                setRealtimeItems([]);
            }
        } catch {
            // Silencioso: la sincronización es un respaldo no bloqueante
        }
    }, [ssrVersion]);

    // Suscripción en tiempo real con Supabase Realtime
    useEffect(() => {
        const supabase = createClient();
        const channel = supabase
            .channel(`notifications:${userId}`)
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'Notification',
                    filter: `userId=eq.${userId}`,
                },
                (payload) => {
                    const row = payload.new as NotificationItem;
                    if (!row?.id) return;

                    setRealtimeItems((prev) => {
                        if (prev.some((item) => item.id === row.id)) return prev;
                        return [row, ...prev].slice(0, 15);
                    });
                    setOpenedAtMs(Date.now());
                }
            )
            .on(
                'postgres_changes',
                {
                    event: 'UPDATE',
                    schema: 'public',
                    table: 'Notification',
                    filter: `userId=eq.${userId}`,
                },
                () => {
                    void syncNotifications();
                }
            )
            .subscribe();

        return () => {
            void supabase.removeChannel(channel);
        };
    }, [userId, syncNotifications]);

    // Cerrar popover al hacer clic fuera o pulsar Escape
    useEffect(() => {
        if (!isOpen) return;

        function handleClickOutside(event: MouseEvent) {
            if (
                containerRef.current &&
                !containerRef.current.contains(event.target as Node)
            ) {
                setIsOpen(false);
            }
        }

        function handleEscape(event: KeyboardEvent) {
            if (event.key === 'Escape') {
                setIsOpen(false);
                buttonRef.current?.focus();
            }
        }

        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleEscape);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleEscape);
        };
    }, [isOpen]);

    function handleToggle() {
        const nextOpen = !isOpen;
        setIsOpen(nextOpen);
        if (nextOpen) {
            setOpenedAtMs(Date.now());
            void syncNotifications();
        }
    }

    function handleNotificationClick(item: NotificationItem) {
        if (!item.isRead) {
            setOptimisticReadIds((prev) =>
                prev.includes(item.id) ? prev : [...prev, item.id]
            );
            startTransition(async () => {
                await markNotificationRead(item.id);
            });
        }

        setIsOpen(false);
        if (item.link) {
            router.push(item.link);
        }
    }

    function handleMarkAllRead() {
        if (unreadCount === 0) return;
        const unreadIds = notifications.filter((n) => !n.isRead).map((n) => n.id);
        setOptimisticReadIds((prev) => Array.from(new Set([...prev, ...unreadIds])));
        startTransition(async () => {
            await markAllNotificationsRead();
        });
    }

    return (
        <div ref={containerRef} className="relative">
            <button
                ref={buttonRef}
                type="button"
                onClick={handleToggle}
                aria-label={unreadCount > 0 ? `Notificaciones, ${unreadCount} sin leer` : 'Notificaciones'}
                aria-expanded={isOpen}
                className="relative inline-flex items-center justify-center size-11 rounded-full text-slate-600 hover:text-brand-700 hover:bg-brand-50 transition cursor-pointer"
            >
                <Bell aria-hidden="true" className="size-5" />
                {unreadCount > 0 && (
                    <span
                        aria-hidden="true"
                        className="absolute top-0 right-0 inline-flex items-center justify-center min-w-5 h-5 px-1 rounded-full bg-violet-600 text-white text-xs font-bold leading-none ring-2 ring-white"
                    >
                        {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                )}
            </button>

            {isOpen && (
                <div className="fixed inset-x-2 top-[4.25rem] sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-96 bg-white rounded-2xl border border-line shadow-lift z-50 overflow-hidden">
                    <div className="flex items-center justify-between px-4 py-3 border-b border-line bg-canvas">
                        <div className="flex items-center gap-2">
                            <h3 className="text-sm font-bold text-slate-900">
                                Notificaciones
                            </h3>
                            {unreadCount > 0 && (
                                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-brand-100 text-brand-700">
                                    {unreadCount} {unreadCount === 1 ? 'nueva' : 'nuevas'}
                                </span>
                            )}
                        </div>

                        {unreadCount > 0 && (
                            <button
                                type="button"
                                disabled={isPending}
                                onClick={handleMarkAllRead}
                                className="tap text-xs font-semibold text-brand-700 hover:underline disabled:opacity-50 cursor-pointer"
                            >
                                Marcar todas leídas
                            </button>
                        )}
                    </div>

                    <div className="max-h-[min(24rem,calc(100dvh-10rem))] overflow-y-auto overscroll-contain divide-y divide-line">
                        {notifications.length === 0 ? (
                            <div className="px-4 py-8 text-center text-xs text-slate-500">
                                No tienes notificaciones todavía.
                            </div>
                        ) : (
                            notifications.map((item) => (
                                <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => handleNotificationClick(item)}
                                    className={`w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-slate-50 transition cursor-pointer ${
                                        item.isRead ? 'bg-white' : 'bg-brand-50/40'
                                    }`}
                                >
                                    {(() => {
                                        const Icon = TYPE_ICONS[item.type] ?? Bell;
                                        return (
                                            <span
                                                aria-hidden="true"
                                                className={`grid size-9 shrink-0 place-items-center rounded-full ${item.isRead ? 'bg-slate-100 text-slate-500' : 'bg-brand-100 text-brand-700'}`}
                                            >
                                                <Icon className="size-4.5" />
                                            </span>
                                        );
                                    })()}
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center justify-between gap-2">
                                            <p
                                                className={`text-sm truncate ${
                                                    item.isRead
                                                        ? 'font-medium text-slate-700'
                                                        : 'font-bold text-slate-900'
                                                }`}
                                            >
                                                {item.title}
                                            </p>
                                            <span className="text-xs text-slate-500 shrink-0">
                                                {formatRelativeTime(item.createdAt, openedAtMs)}
                                            </span>
                                        </div>
                                        <p className="text-xs text-slate-600 line-clamp-2 mt-0.5">
                                            {item.body}
                                        </p>
                                    </div>
                                    {!item.isRead && (
                                        <span
                                            aria-label="Sin leer"
                                            className="w-2 h-2 rounded-full bg-brand-600 mt-1.5 shrink-0"
                                        />
                                    )}
                                </button>
                            ))
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
