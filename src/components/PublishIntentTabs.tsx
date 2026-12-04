import Link from 'next/link';

/**
 * Selector del flujo unificado «+ Publicar»: el usuario elige si ofrece su
 * tiempo (servicio) o si necesita ayuda (petición del tablón «Busco ayuda»).
 */
export default function PublishIntentTabs({ active }: { active: 'offer' | 'request' }) {
    const tabs = [
        { key: 'offer', href: '/services/new', label: '💡 Ofrezco mi tiempo' },
        { key: 'request', href: '/help-requests/new', label: '🙋 Necesito ayuda' },
    ] as const;

    return (
        <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
            {tabs.map((tab) => (
                <Link
                    key={tab.key}
                    href={tab.href}
                    aria-current={active === tab.key ? 'page' : undefined}
                    className={`text-center px-3 py-2 rounded-lg transition ${active === tab.key
                            ? 'bg-white text-indigo-700 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                >
                    {tab.label}
                </Link>
            ))}
        </div>
    );
}
