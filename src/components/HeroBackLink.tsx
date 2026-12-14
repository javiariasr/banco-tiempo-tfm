import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

/** Enlace de vuelta sobre una cabecera de degradado (Hito 8) */
export default function HeroBackLink({ href, label }: { href: string; label: string }) {
    return (
        <Link
            href={href}
            className="tap group inline-flex items-center gap-2 rounded-full bg-ink/25 py-1 pl-1.5 pr-3.5 text-xs font-semibold ring-1 ring-white/30 transition hover:bg-white hover:text-brand-700"
        >
            <span aria-hidden="true" className="grid size-6 place-items-center rounded-full bg-white text-brand-700">
                <ArrowLeft className="size-3.5" />
            </span>
            {label}
        </Link>
    );
}
