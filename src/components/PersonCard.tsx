import Link from 'next/link';
import { ArrowRight, Building2, GraduationCap, MapPin, type LucideIcon } from 'lucide-react';
import AvailableTodayBadge from '@/components/AvailableTodayBadge';
import BadgeIcons from '@/components/BadgeIcons';
import Avatar from '@/components/ui/Avatar';
import Rating from '@/components/ui/Rating';
import type { UserBadge } from '@/lib/badges';

/** Quién ofrece, pide o imparte (columna lateral de las fichas, Hito 8) */
export default function PersonCard({
    heading,
    person,
    badges,
    uid,
}: {
    heading: string;
    person: {
        id: string;
        name: string;
        bio: string | null;
        ratingAvg: number;
        ratingCount: number;
        universityOrArea: string | null;
        availableTodayUntil?: Date | null;
        university: { name: string; acronym: string | null } | null;
        campusCenter?: { name: string; municipality: string | null } | null;
    };
    badges: UserBadge[];
    /** Único en la página: lo usan las ventanas de las insignias */
    uid: string;
}) {
    const { university, campusCenter } = person;
    return (
        <section className="space-y-5 rounded-3xl border border-line bg-white p-6 shadow-card">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">{heading}</h2>

            <div className="flex items-center gap-3">
                <Avatar name={person.name} size="lg" />
                <div className="min-w-0">
                    <Link
                        href={`/users/${person.id}`}
                        className="tap-area break-words text-lg font-bold leading-tight tracking-tight text-ink transition hover:text-brand-700"
                    >
                        {person.name}
                    </Link>
                    <p className="mt-0.5 text-sm text-slate-600">
                        <Rating average={person.ratingAvg} count={person.ratingCount} />
                    </p>
                </div>
            </div>

            <AvailableTodayBadge until={person.availableTodayUntil} size="xs" />

            {(university || person.universityOrArea) && (
                <ul className="space-y-3 text-sm">
                    {university ? (
                        <Place icon={GraduationCap} name={university.name} detail={university.acronym} />
                    ) : (
                        <Place icon={MapPin} name={person.universityOrArea ?? ''} />
                    )}
                    {university && campusCenter && (
                        <Place icon={Building2} name={campusCenter.name} detail={campusCenter.municipality} />
                    )}
                </ul>
            )}

            {badges.some((b) => b.earned) && <BadgeIcons badges={badges} uid={uid} withNames />}

            {person.bio && (
                <p className="whitespace-pre-line border-t border-line pt-4 text-sm leading-relaxed text-slate-600">{person.bio}</p>
            )}

            <Link
                href={`/users/${person.id}`}
                className="group flex min-h-11 items-center justify-between gap-2 rounded-2xl bg-brand-50 px-4 py-3 text-sm font-semibold text-brand-700 transition hover:bg-brand-100"
            >
                Ver perfil y reseñas
                <ArrowRight aria-hidden="true" className="size-4 shrink-0 transition group-hover:translate-x-1" />
            </Link>
        </section>
    );
}

export function Place({ icon: Icon, name, detail }: { icon: LucideIcon; name: string; detail?: string | null }) {
    return (
        <li className="flex items-center gap-3">
            <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                <Icon className="size-4.5" />
            </span>
            <span className="min-w-0 leading-snug">
                <span className="block font-semibold text-ink">{name}</span>
                {detail && <span className="text-slate-600">{detail}</span>}
            </span>
        </li>
    );
}
