import { describe, expect, it } from 'vitest';
import { SERVICE_HOUR_OPTIONS, parseServiceForm } from '@/lib/service-form';
import { parseHelpRequestForm } from '@/lib/help-request-form';
import { parseWorkshopForm } from '@/lib/workshop-form';
import { parseTransferForm } from '@/lib/peer-transfer-shared';
import { parseProposalSlots, proposalSummary } from '@/lib/schedule-proposal-shared';
import { PRIVACY_FIELD, hasAcceptedPrivacy } from '@/lib/privacy';

function form(values: Record<string, string>): FormData {
    const fd = new FormData();
    for (const [k, v] of Object.entries(values)) fd.set(k, v);
    return fd;
}

const validText = {
    title: 'Repaso de cálculo',
    description: 'Repasamos derivadas e integrales con ejercicios.',
    category: 'Académico',
    modality: 'ONLINE',
};

describe('Formulario de servicio', () => {
    it('acepta un servicio válido, quita espacios y redondea a medias horas', () => {
        const { data, errors } = parseServiceForm(form({ ...validText, title: '  Repaso de cálculo  ', hoursCost: '1.3' }));
        expect(errors).toEqual({});
        expect(data).toEqual({ ...validText, hoursCost: 1.5 });
    });

    it('da un error por cada campo no válido', () => {
        const { data, errors } = parseServiceForm(
            form({ title: 'Hola', description: 'corta', category: 'Deportes', modality: 'HIBRIDO', hoursCost: '11' })
        );
        expect(data).toBeUndefined();
        expect(errors).toEqual({
            title: 'El título debe tener entre 5 y 100 caracteres (ahora tiene 4).',
            description: 'La descripción debe tener entre 15 y 1500 caracteres (ahora tiene 5).',
            category: 'Elige una de las categorías de la lista.',
            hoursCost: 'La duración debe estar entre 0,5 h y 10 h.',
            modality: 'Indica si el servicio es online o presencial.',
        });
    });

    it('rechaza la duración vacía, no numérica o por debajo de media hora', () => {
        for (const hoursCost of ['', 'dos', '0.25']) {
            expect(parseServiceForm(form({ ...validText, hoursCost })).errors.hoursCost).toBeDefined();
        }
        expect(parseServiceForm(form(validText)).errors.hoursCost).toBeDefined();
    });

    it('acepta los límites exactos de texto', () => {
        const { errors } = parseServiceForm(
            form({ ...validText, title: 'a'.repeat(100), description: 'b'.repeat(1500), hoursCost: '10' })
        );
        expect(errors).toEqual({});
        expect(parseServiceForm(form({ ...validText, title: 'a'.repeat(101), hoursCost: '1' })).errors.title).toBeDefined();
    });

    it('ofrece duraciones de 0,5 h a 10 h de media en media hora', () => {
        expect(SERVICE_HOUR_OPTIONS[0]).toBe(0.5);
        expect(SERVICE_HOUR_OPTIONS.at(-1)).toBe(10);
        expect(SERVICE_HOUR_OPTIONS).toHaveLength(20);
    });
});

describe('Formulario «Busco ayuda»', () => {
    it('acepta una petición válida y redondea las horas ofrecidas', () => {
        const { data, errors } = parseHelpRequestForm(form({ ...validText, modality: 'IN_PERSON', hoursOffered: '2.2' }));
        expect(errors).toEqual({});
        expect(data).toEqual({ ...validText, modality: 'IN_PERSON', hoursOffered: 2 });
    });

    it('usa sus propios mensajes para horas y modalidad', () => {
        const { errors } = parseHelpRequestForm(form({ ...validText, modality: '', hoursOffered: '0' }));
        expect(errors).toEqual({
            hoursOffered: 'Las horas ofrecidas deben estar entre 0,5 h y 10 h.',
            modality: 'Indica si la ayuda es online o presencial.',
        });
    });
});

describe('Formulario de taller', () => {
    const now = Date.parse('2026-12-16T10:00:00Z');
    const valid = {
        ...validText,
        durationHours: '1.5',
        maxParticipants: '12',
        scheduledAtIso: '2026-12-20T17:00:00.000Z',
    };

    it('acepta un taller válido', () => {
        const { data, errors } = parseWorkshopForm(form(valid), now);
        expect(errors).toEqual({});
        expect(data).toEqual({
            ...validText,
            durationHours: 1.5,
            maxParticipants: 12,
            scheduledAt: new Date('2026-12-20T17:00:00.000Z'),
        });
    });

    it('exige duración en tramos de media hora entre 0,5 y 4 horas', () => {
        for (const durationHours of ['1.25', '0', '4.5', 'x']) {
            expect(parseWorkshopForm(form({ ...valid, durationHours }), now).errors.durationHours).toBe(
                'La duración debe estar entre 0.5 y 4 horas, en tramos de media hora.'
            );
        }
        expect(parseWorkshopForm(form({ ...valid, durationHours: '4' }), now).errors).toEqual({});
    });

    it('exige un número entero de plazas entre 2 y 30', () => {
        for (const maxParticipants of ['1', '31', '2.5', '']) {
            expect(parseWorkshopForm(form({ ...valid, maxParticipants }), now).errors.maxParticipants).toBe(
                'Las plazas deben estar entre 2 y 30.'
            );
        }
    });

    it('exige al menos 60 minutos de antelación', () => {
        const at = (iso: string) => parseWorkshopForm(form({ ...valid, scheduledAtIso: iso }), now).errors.scheduledAt;
        expect(at('2026-12-16T10:59:00.000Z')).toBe('Elige una fecha futura, con al menos 60 minutos de antelación.');
        expect(at('2026-12-16T11:00:00.000Z')).toBeUndefined();
        expect(at('')).toBe('Indica la fecha y la hora de inicio.');
    });
});

describe('Formulario de transferencia entre compañeros', () => {
    it('acepta coma decimal y deja un solo espacio en el motivo', () => {
        const result = parseTransferForm(form({ amount: '1,5', reason: '  Gracias   por los apuntes  ' }));
        expect(result).toEqual({ data: { amount: 1.5, reason: 'Gracias por los apuntes' } });
    });

    it('solo admite de 0,5 h a 3 h en tramos de media hora', () => {
        for (const amount of ['0', '0.25', '1.2', '3.5', '-1', 'abc', '']) {
            expect(parseTransferForm(form({ amount, reason: 'Por la ayuda' })).errors?.amount).toBe(
                'Elige una cantidad entre 0,5 h y 3 h.'
            );
        }
        for (const amount of ['0.5', '3']) {
            expect(parseTransferForm(form({ amount, reason: 'Por la ayuda' })).data?.amount).toBe(Number(amount));
        }
    });

    it('exige un motivo de 5 a 140 caracteres', () => {
        expect(parseTransferForm(form({ amount: '1', reason: '  hola ' })).errors?.reason).toBe(
            'Escribe el motivo (al menos 5 caracteres).'
        );
        expect(parseTransferForm(form({ amount: '1', reason: 'x'.repeat(141) })).errors?.reason).toBe(
            'El motivo puede tener como mucho 140 caracteres.'
        );
        expect(parseTransferForm(form({ amount: '1', reason: 'x'.repeat(140) })).data).toBeDefined();
    });
});

describe('Propuesta de horario en el chat', () => {
    const now = new Date('2026-12-16T10:00:00Z');

    it('ordena los huecos y los redondea al minuto', () => {
        const result = parseProposalSlots(['2026-12-18T17:00:40Z', ' 2026-12-17T09:30:10Z '], now);
        expect(result).toEqual({ slots: [new Date('2026-12-17T09:30:00Z'), new Date('2026-12-18T17:00:00Z')] });
    });

    it('exige entre uno y tres huecos y descarta lo que no es texto', () => {
        expect(parseProposalSlots([], now)).toEqual({ error: 'Añade al menos un hueco.' });
        expect(parseProposalSlots([1, null, '  '], now)).toEqual({ error: 'Añade al menos un hueco.' });
        const four = ['2026-12-17T10:00Z', '2026-12-17T11:00Z', '2026-12-17T12:00Z', '2026-12-17T13:00Z'];
        expect(parseProposalSlots(four, now)).toEqual({ error: 'Puedes proponer como mucho 3 huecos.' });
    });

    it('exige entre 30 minutos y 90 días de antelación', () => {
        expect(parseProposalSlots(['2026-12-16T10:29:00Z'], now)).toEqual({
            error: 'Cada hueco tiene que ser dentro de 30 minutos como pronto.',
        });
        // 10:30:45 se redondea a 10:30, justo en el límite
        expect(parseProposalSlots(['2026-12-16T10:30:45Z'], now)).toEqual({
            slots: [new Date('2026-12-16T10:30:00Z')],
        });
        expect(parseProposalSlots(['2027-03-16T10:00:00Z'], now)).toEqual({
            slots: [new Date('2027-03-16T10:00:00Z')],
        });
        expect(parseProposalSlots(['2027-03-16T10:01:00Z'], now)).toEqual({
            error: 'Cada hueco tiene que ser dentro de los próximos 90 días.',
        });
    });

    it('rechaza fechas no válidas y huecos repetidos tras redondear', () => {
        expect(parseProposalSlots(['mañana por la tarde'], now)).toEqual({ error: 'Alguna fecha no es válida.' });
        expect(parseProposalSlots(['2026-12-17T11:00:10Z', '2026-12-17T11:00:50Z'], now)).toEqual({
            error: 'Hay dos huecos iguales.',
        });
    });

    it('resume la propuesta en hora de Madrid', () => {
        expect(proposalSummary([new Date('2026-12-17T16:00:00Z')])).toBe('Propuesta de horario: jue, 17 dic, 17:00');
    });
});

describe('Consentimiento de privacidad', () => {
    it('solo cuenta si la casilla llega marcada', () => {
        expect(hasAcceptedPrivacy(form({ [PRIVACY_FIELD]: 'on' }))).toBe(true);
        expect(hasAcceptedPrivacy(form({}))).toBe(false);
        expect(hasAcceptedPrivacy(form({ [PRIVACY_FIELD]: 'true' }))).toBe(false);
    });
});
