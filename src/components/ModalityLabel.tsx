import { MapPin, Monitor } from 'lucide-react';

/** Modalidad con icono SVG en lugar de emoji (Hito 5, G-13) */
export default function ModalityLabel({ modality }: { modality: string }) {
    const online = modality === 'ONLINE';
    const Icon = online ? Monitor : MapPin;
    return (
        <span className="inline-flex items-center gap-1">
            <Icon aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.25} />
            {online ? 'Online' : 'Presencial'}
        </span>
    );
}
