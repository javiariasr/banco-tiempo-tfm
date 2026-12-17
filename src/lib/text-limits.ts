/**
 * Longitud máxima de los textos libres que no tenían límite propio (Hito 11).
 * El formulario ya los corta con maxLength, pero el servidor vuelve a
 * comprobarlos: una petición hecha a mano puede saltarse el formulario.
 */
export const TEXT_LIMITS = {
    /** Nombre visible: en el alta, en el perfil y el que llega de Google */
    name: 80,
    bio: 500,
    /** «Universidad o zona» escrita a mano */
    area: 120,
    chatMessage: 2000,
    reviewComment: 1000,
    /** Idea que se envía al asistente de IA para redactar un servicio */
    aiIdea: 300,
} as const;
