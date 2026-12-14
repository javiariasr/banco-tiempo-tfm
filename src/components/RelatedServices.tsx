import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { ServiceStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getBadgesForUsers } from '@/lib/badges';
import ServiceCard, { authorCardSelect } from '@/app/_marketplace/ServiceCard';

const MAX = 4;

/**
 * «También te puede interesar» (Hito 8): servicios activos de la misma
 * categoría y, si no llegan a cuatro, los más recientes del resto. Nunca los de
 * quien mira, porque no los puede solicitar.
 */
export default async function RelatedServices({
    serviceId,
    category,
    viewerId,
}: {
    serviceId: string;
    category: string;
    viewerId?: string;
}) {
    const base = {
        status: ServiceStatus.ACTIVE,
        id: { not: serviceId },
        ...(viewerId && { providerId: { not: viewerId } }),
    };
    const query = { include: { provider: { select: authorCardSelect } }, orderBy: { createdAt: 'desc' as const }, take: MAX };
    const [same, others] = await Promise.all([
        prisma.service.findMany({ ...query, where: { ...base, category } }),
        prisma.service.findMany({ ...query, where: { ...base, category: { not: category } } }),
    ]);
    const services = [...same, ...others].slice(0, MAX);
    if (services.length === 0) return null;
    const badges = await getBadgesForUsers([...new Set(services.map((s) => s.providerId))]);

    return (
        <section className="space-y-4 pt-2">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <h2 className="text-lg font-bold tracking-tight text-ink">También te puede interesar</h2>
                <Link href="/" className="tap inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">
                    Ver todos <ArrowRight aria-hidden="true" className="size-4" />
                </Link>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {services.map((service) => (
                    <ServiceCard key={service.id} service={service} badges={badges.get(service.providerId) ?? []} />
                ))}
            </div>
        </section>
    );
}
