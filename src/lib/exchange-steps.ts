import type { ExchangeStatus } from '@prisma/client';
import { formatHours } from '@/lib/format';

/**
 * Pasos de un intercambio y «próximo paso» según el rol (Hito 5, X-01).
 * Funciones puras: la sala y el listado de intercambios usan las mismas.
 *
 * Nielsen n.º 1 (Visibilidad del estado del sistema) y n.º 6 (Reconocer antes
 * que recordar): el usuario no tiene que deducir qué le toca hacer.
 */

export type StepState = 'done' | 'current' | 'upcoming' | 'stopped';
export type TimelineStep = { key: string; label: string; state: StepState };

export type ExchangeContext = {
    status: ExchangeStatus;
    hoursAmount: number;
    scheduledAt: Date | null;
    isRequester: boolean;
    otherName: string;
    isWorkshop: boolean;
    workshopStarted: boolean;
    /** Más de 72 h pendiente (solo se recuerda; nunca caduca) */
    stalePendingLabel?: string | null;
    hasMyReview?: boolean;
    now?: Date;
};

export function getExchangeTimeline(ctx: ExchangeContext): TimelineStep[] {
    const { status, isWorkshop } = ctx;

    // Estados que cortan el flujo: se muestra de dónde viene y dónde se ha parado
    if (status === 'CANCELLED' || status === 'DISPUTED') {
        return [
            { key: 'requested', label: isWorkshop ? 'Plaza reservada' : 'Solicitado', state: 'done' },
            {
                key: status === 'CANCELLED' ? 'cancelled' : 'disputed',
                label: status === 'CANCELLED' ? 'Cancelado' : 'Incidencia en revisión',
                state: 'stopped',
            },
        ];
    }

    const reached = isWorkshop
        ? [
              { key: 'booked', label: 'Plaza reservada', done: true },
              { key: 'held', label: 'Taller celebrado', done: ctx.workshopStarted || status === 'COMPLETED' },
              { key: 'completed', label: 'Asistencia confirmada', done: status === 'COMPLETED' },
          ]
        : [
              { key: 'requested', label: 'Solicitado', done: true },
              { key: 'accepted', label: 'Aceptado', done: status === 'ACCEPTED' || status === 'COMPLETED' },
              { key: 'scheduled', label: 'Sesión acordada', done: Boolean(ctx.scheduledAt) || status === 'COMPLETED' },
              { key: 'completed', label: 'Completado', done: status === 'COMPLETED' },
          ];

    const firstPending = reached.findIndex((s) => !s.done);
    return reached.map((s, i) => ({
        key: s.key,
        label: s.label,
        state: s.done ? 'done' : i === firstPending ? 'current' : 'upcoming',
    }));
}

export type NextStep = {
    /** action: te toca a ti · wait: le toca a la otra persona · done / stopped: terminado */
    tone: 'action' | 'wait' | 'done' | 'stopped';
    title: string;
    body: string;
};

const shortDate = (d: Date) =>
    new Intl.DateTimeFormat('es-ES', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Europe/Madrid',
    }).format(d);

export function getNextStep(ctx: ExchangeContext): NextStep {
    const { status, isRequester, otherName, isWorkshop, workshopStarted, scheduledAt } = ctx;
    const h = formatHours(ctx.hoursAmount);
    const now = ctx.now ?? new Date();
    const stale = ctx.stalePendingLabel ? ` Lleva ${ctx.stalePendingLabel} sin respuesta.` : '';

    switch (status) {
        case 'PENDING':
            return isRequester
                ? {
                      tone: 'wait',
                      title: `Esperando la respuesta de ${otherName}`,
                      body: `Hemos reservado ${h} de tu saldo mientras tanto.${stale} La solicitud no caduca: puedes esperar o cancelar y recuperarlas.`,
                  }
                : {
                      tone: 'action',
                      title: 'Te toca: acepta o rechaza la solicitud',
                      body: `Si aceptas, acordad fecha y hora. Cobrarás ${h} cuando ${otherName} confirme que la sesión se ha hecho.${stale}`,
                  };

        case 'ACCEPTED':
            if (isWorkshop) {
                if (!isRequester) {
                    return {
                        tone: 'wait',
                        title: `Esperando a que ${otherName} confirme su asistencia`,
                        body: 'Cobrarás tu parte cuando cada asistente confirme, después del taller, que se ha celebrado.',
                    };
                }
                return workshopStarted
                    ? {
                          tone: 'action',
                          title: 'Te toca: confirma tu asistencia',
                          body: `Si el taller se ha celebrado, confírmalo para pagar las horas reservadas (${h}).`,
                      }
                    : {
                          tone: 'wait',
                          title: scheduledAt ? `El taller es el ${shortDate(scheduledAt)}` : 'Tienes plaza en el taller',
                          body: `Después del taller podrás confirmar tu asistencia y pagar las horas reservadas (${h}). Hasta que empiece puedes cancelar y recuperarlas.`,
                      };
            }
            if (!scheduledAt) {
                return {
                    tone: 'action',
                    title: 'Te toca: acordar fecha y hora',
                    body: isRequester
                        ? `Usad el chat y guardad la fecha en la agenda. Después de la sesión, confirma la entrega para pagar ${h} a ${otherName}.`
                        : `Usad el chat y guardad la fecha en la agenda. Cobrarás ${h} cuando ${otherName} confirme que la sesión se ha hecho.`,
                };
            }
            if (scheduledAt > now) {
                return {
                    tone: 'wait',
                    title: `Sesión el ${shortDate(scheduledAt)}`,
                    body: isRequester
                        ? `Después de la sesión, confirma la entrega para pagar ${h} a ${otherName}.`
                        : `Cobrarás ${h} cuando ${otherName} confirme que la sesión se ha hecho.`,
                };
            }
            return isRequester
                ? {
                      tone: 'action',
                      title: 'Te toca: confirma la entrega',
                      body: `La sesión ya debería haberse celebrado. Si ha ido bien, confírmalo para pagar ${h} a ${otherName}. Si hubo un problema, abre una incidencia abajo.`,
                  }
                : {
                      tone: 'wait',
                      title: `Esperando a que ${otherName} confirme la entrega`,
                      body: `Cuando lo confirme recibirás ${h}. Podéis hablarlo por el chat.`,
                  };

        case 'COMPLETED':
            return ctx.hasMyReview
                ? { tone: 'done', title: 'Intercambio completado', body: `Pagado: ${h}. ¡Gracias por participar!` }
                : {
                      tone: 'action',
                      title: `Te toca: valora a ${otherName}`,
                      body: `El intercambio se completó (pagado: ${h}). Tu valoración ayuda a la comunidad a confiar.`,
                  };

        case 'CANCELLED':
            return {
                tone: 'stopped',
                title: 'Intercambio cancelado',
                body: isRequester
                    ? `Las horas reservadas (${h}) volvieron a tu saldo.`
                    : `Las horas reservadas (${h}) volvieron al saldo de ${otherName}.`,
            };

        case 'DISPUTED':
            return {
                tone: 'stopped',
                title: 'Incidencia en revisión',
                body: `Las horas reservadas (${h}) están congeladas hasta que la moderación decida. Te avisaremos con la resolución.`,
            };
    }
}

