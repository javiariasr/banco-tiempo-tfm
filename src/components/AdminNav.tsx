import Link from 'next/link';
import { Flag, Scale, ScrollText } from 'lucide-react';
import { DisputeStatus, ReportStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';

/**
 * Pestañas comunes de la consola de administración. En móvil se desplazan en
 * horizontal en lugar de partirse en varias líneas.
 * Solo debe usarse en páginas ya protegidas con requireAdminUser().
 */
export default async function AdminNav({ active }: { active: 'disputes' | 'reports' | 'audit' }) {
    const [openDisputes, openReports] = await Promise.all([
        prisma.dispute.count({ where: { status: DisputeStatus.OPEN } }),
        prisma.report.count({ where: { status: ReportStatus.OPEN } }),
    ]);

    const tabs = [
        { key: 'disputes', href: '/admin/disputes', label: 'Disputas', icon: Scale, count: openDisputes },
        { key: 'reports', href: '/admin/reports', label: 'Denuncias', icon: Flag, count: openReports },
        { key: 'audit', href: '/admin/audit', label: 'Auditoría', icon: ScrollText, count: 0 },
    ] as const;

    return (
        <nav aria-label="Consola de administración" className="-mx-4 px-4 overflow-x-auto">
            <div className="grid grid-cols-3 sm:inline-flex sm:min-w-max rounded-xl bg-white border border-slate-200 p-1 text-xs sm:text-sm font-semibold shadow-2xs">
                {tabs.map((tab) => (
                    <Link
                        key={tab.key}
                        href={tab.href}
                        aria-current={active === tab.key ? 'page' : undefined}
                        className={`tap inline-flex items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-4 py-2 rounded-lg whitespace-nowrap transition ${active === tab.key
                                ? 'bg-indigo-600 text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                    >
                        <tab.icon aria-hidden="true" className="size-4 shrink-0" />
                        {tab.label}
                        {tab.count > 0 && (
                            <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-red-600 text-white text-xs font-bold leading-none">
                                {tab.count}
                            </span>
                        )}
                    </Link>
                ))}
            </div>
        </nav>
    );
}
