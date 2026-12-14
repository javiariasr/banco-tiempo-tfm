'use client';

import { useEffect, useState, type ReactNode } from 'react';

/**
 * Barra fija de acción en móvil (Hito 5, S-01). Se esconde mientras la tarjeta
 * con el botón de verdad está a la vista, para no enseñar dos botones iguales.
 */
export default function StickyActionBar({ targetId, className, children }: { targetId: string; className: string; children: ReactNode }) {
    const [targetVisible, setTargetVisible] = useState(false);

    useEffect(() => {
        const target = document.getElementById(targetId);
        if (!target) return;
        const observer = new IntersectionObserver(([entry]) => setTargetVisible(entry.isIntersecting), { threshold: 0.5 });
        observer.observe(target);
        return () => observer.disconnect();
    }, [targetId]);

    return (
        <div id="sticky-action-bar" className={`${className} ${targetVisible ? 'invisible' : ''}`}>
            {children}
        </div>
    );
}
