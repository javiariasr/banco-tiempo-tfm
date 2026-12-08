'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { NotificationType } from '@prisma/client';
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

const TYPE_ICONS: Record<NotificationType, string> = {
    EXCHANGE_REQUESTED: '⏳',
    EXCHANGE_ACCEPTED: '🤝',
    EXCHANGE_COMPLETED: '✅',
    EXCHANGE_CANCELLED: '❌',
    EXCHANGE_SCHEDULED: '📅',
    EXCHANGE_DISPUTED: '⚠️',
    DISPUTE_RESOLVED: '⚖️',
    EXCHANGE_PENDING_REMINDER: '⌛',
    NEW_MESSAGE: '💬',
    NEW_REVIEW: '⭐',
    HELP_OFFER_RECEIVED: '🙋',
    HELP_OFFER_ACCEPTED: '🎉',
    HELP_OFFER_NOT_SELECTED: '📭',
    REPORT_CREATED: '⚑',
    REPORT_RESOLVED: '🛡️',
    CONTENT_REMOVED: '🚫',
    WORKSHOP_BOOKED: '👥',
    WORKSHOP_CANCELLED: '📭',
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
                type="button"
                onClick={handleToggle}
                aria-label="Notificaciones"
                aria-expanded={isOpen}
                className="relative inline-flex items-center justify-center w-11 h-11 lg:w-9 lg:h-9 rounded-lg text-slate-600 hover:text-indigo-600 hover:bg-slate-100 transition cursor-pointer"
            >
                <span className="text-lg leading-none">🔔</span>
                {unreadCount > 0 && (
                    <span
                        title={`${unreadCount} ${unreadCount === 1 ? 'notificación sin leer' : 'notificaciones sin leer'}`}
                        className="absolute -top-0.5 -right-0.5 inline-flex items-center justify-center min-w-4.5 h-4.5 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold leading-none ring-2 ring-white"
                    >
                        {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                )}
            </button>

            {isOpen && (
                <div className="fixed inset-x-2 top-[4.25rem] sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-96 bg-white rounded-2xl border border-slate-200 shadow-xl z-50 overflow-hidden">
                    <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50/70">
                        <div className="flex items-center gap-2">
                            <h3 className="text-sm font-bold text-slate-900">
                                Notificaciones
                            </h3>
                            {unreadCount > 0 && (
                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                                    {unreadCount} nuevas
                                </span>
                            )}
                        </div>

                        {unreadCount > 0 && (
                            <button
                                type="button"
                                disabled={isPending}
                                onClick={handleMarkAllRead}
                                className="text-xs font-medium text-indigo-600 hover:text-indigo-700 disabled:opacity-50 cursor-pointer"
                            >
                                Marcar todas leídas
                            </button>
                        )}
                    </div>

                    <div className="max-h-[min(24rem,calc(100dvh-10rem))] overflow-y-auto overscroll-contain divide-y divide-slate-100">
                        {notifications.length === 0 ? (
                            <div className="px-4 py-8 text-center text-xs text-slate-400">
                                No tienes notificaciones todavía.
                            </div>
                        ) : (
                            notifications.map((item) => (
                                <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => handleNotificationClick(item)}
                                    className={`w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-slate-50 transition cursor-pointer ${
                                        item.isRead ? 'bg-white' : 'bg-indigo-50/40'
                                    }`}
                                >
                                    <span className="text-base mt-0.5 shrink-0">
                                        {TYPE_ICONS[item.type] ?? '🔔'}
                                    </span>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center justify-between gap-2">
                                            <p
                                                className={`text-xs truncate ${
                                                    item.isRead
                                                        ? 'font-medium text-slate-700'
                                                        : 'font-bold text-slate-900'
                                                }`}
                                            >
                                                {item.title}
                                            </p>
                                            <span className="text-[10px] text-slate-400 shrink-0">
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
                                            className="w-2 h-2 rounded-full bg-indigo-600 mt-1.5 shrink-0"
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
