'use client';

import ServiceForm from '@/components/ServiceForm';
import type { ServiceFormValues } from '@/lib/service-form';
import { createService } from './actions';

/** Alta de servicio: el formulario común con el asistente de IA (Hito 5, S-05) */
const EMPTY: ServiceFormValues = { title: '', description: '', category: 'Tecnología', hoursCost: '1', modality: 'ONLINE' };

export default function NewServiceForm({ initialValues = EMPTY }: { initialValues?: ServiceFormValues }) {
    return (
        <ServiceForm
            action={createService}
            initialValues={initialValues}
            submitLabel="Publicar servicio"
            pendingLabel="Publicando…"
            cancelHref="/"
            withAssistant
        />
    );
}
