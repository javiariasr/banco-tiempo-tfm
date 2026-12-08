'use client';

import ServiceForm from '@/components/ServiceForm';
import { createService } from './actions';

/** Alta de servicio: el formulario común con el asistente de IA (Hito 5, S-05) */
export default function NewServiceForm() {
    return (
        <ServiceForm
            action={createService}
            initialValues={{ title: '', description: '', category: 'Tecnología', hoursCost: '1', modality: 'ONLINE' }}
            submitLabel="Publicar servicio"
            pendingLabel="Publicando…"
            cancelHref="/"
            withAssistant
        />
    );
}
