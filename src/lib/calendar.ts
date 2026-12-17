import { ServiceModality } from '@prisma/client';
import { formatHours } from '@/lib/format';

export interface ExchangeCalendarDetails {
    exchangeId: string;
    serviceTitle: string;
    modality: ServiceModality;
    hoursAmount: number;
    scheduledAt: Date;
    otherUserName: string;
    roomUrl?: string;
}

/**
 * Formatea una fecha en UTC al formato básico ISO 8601 exigido por Google Calendar y RFC 5545.
 */
export function formatCalendarUtc(date: Date): string {
    return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function getCalendarBounds(scheduledAt: Date, hoursAmount: number) {
    const start = scheduledAt;
    const end = new Date(scheduledAt.getTime() + hoursAmount * 60 * 60 * 1000);
    return { start, end };
}

function getModalityLocation(modality: ServiceModality): string {
    return modality === ServiceModality.ONLINE
        ? 'Online (ChronoShare)'
        : 'Presencial (acordado en ChronoShare)';
}

function buildEventDescription(details: ExchangeCalendarDetails): string {
    const modalityLabel =
        details.modality === ServiceModality.ONLINE ? 'Online' : 'Presencial';
    const lines = [
        `Intercambio de banco de tiempo en ChronoShare (${formatHours(details.hoursAmount)}).`,
        `Con: ${details.otherUserName}`,
        `Modalidad: ${modalityLabel}`,
    ];
    if (details.roomUrl) {
        lines.push(`Sala del intercambio: ${details.roomUrl}`);
    }
    return lines.join('\n');
}

/**
 * Genera el enlace directo para crear el evento en Google Calendar.
 */
export function buildGoogleCalendarUrl(details: ExchangeCalendarDetails): string {
    const { start, end } = getCalendarBounds(details.scheduledAt, details.hoursAmount);
    const params = new URLSearchParams({
        action: 'TEMPLATE',
        text: `[ChronoShare] ${details.serviceTitle}`,
        dates: `${formatCalendarUtc(start)}/${formatCalendarUtc(end)}`,
        details: buildEventDescription(details),
        location: getModalityLocation(details.modality),
    });

    return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function escapeIcsText(value: string): string {
    return value
        .replace(/\\/g, '\\\\')
        .replace(/\r?\n/g, '\\n')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,');
}

/**
 * Genera el contenido RFC 5545 (.ics) para importar la sesión en cualquier calendario.
 */
export function buildExchangeIcs(details: ExchangeCalendarDetails): string {
    const { start, end } = getCalendarBounds(details.scheduledAt, details.hoursAmount);
    const summary = escapeIcsText(`[ChronoShare] ${details.serviceTitle}`);
    const description = escapeIcsText(buildEventDescription(details));
    const location = escapeIcsText(getModalityLocation(details.modality));

    return [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//ChronoShare//Banco de Tiempo Universitario//ES',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'BEGIN:VEVENT',
        `UID:exchange-${details.exchangeId}@chronoshare.local`,
        `DTSTAMP:${formatCalendarUtc(new Date())}`,
        `DTSTART:${formatCalendarUtc(start)}`,
        `DTEND:${formatCalendarUtc(end)}`,
        `SUMMARY:${summary}`,
        `DESCRIPTION:${description}`,
        `LOCATION:${location}`,
        'STATUS:CONFIRMED',
        'END:VEVENT',
        'END:VCALENDAR',
        '',
    ].join('\r\n');
}
