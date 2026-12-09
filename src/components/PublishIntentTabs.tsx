import Link from 'next/link';
import { HandHelping, Lightbulb, Users } from 'lucide-react';

/**
 * Selector del flujo unificado «+ Publicar»: el usuario elige si ofrece su
 * tiempo (servicio) o si necesita ayuda (petición del tablón «Busco ayuda»).
 */
export default function PublishIntentTabs({ active }: { active: 'offer' | 'request' | 'workshop' }) {
    const tabs = [
        { key: 'offer', href: '/services/new', label: 'Ofrezco mi tiempo', icon: Lightbulb },
        { key: 'request', href: '/help-requests/new', label: 'Necesito ayuda', icon: HandHelping },
        { key: 'workshop', href: '/workshops/new', label: 'Organizo un taller', icon: Users },
    ] as const;

    return (
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
            {tabs.map((tab) => (
                <Link
                    key={tab.key}
                    href={tab.href}
                    aria-current={active === tab.key ? 'page' : undefined}
                    className={`tap flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 text-center leading-tight px-2 py-2 rounded-lg transition ${active === tab.key
                            ? 'bg-white text-indigo-700 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                >
                    <tab.icon aria-hidden="true" className="size-4 shrink-0" />
                    {tab.label}
                </Link>
            ))}
        </div>
    );
}
