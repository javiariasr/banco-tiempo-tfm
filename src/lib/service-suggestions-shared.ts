import { SERVICE_CATEGORIES, SERVICE_LIMITS } from '@/lib/service-form';

/**
 * Ideas de servicio en 1 clic (Hito 7.1). Tipos, ideas de reserva y enlace de
 * «Editar antes de publicar». Sin acceso a la base de datos, para poder
 * importarlo desde el cliente.
 */
export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number];

export type ServiceSuggestion = {
    title: string;
    description: string;
    category: ServiceCategory;
};

/** Las ideas siempre se publican con esta duración y en línea */
export const SUGGESTION_HOURS = 1;
export const SUGGESTION_COUNT = 3;
export const SUGGESTION_DESCRIPTION_MAX = 400;

/** Quita tildes y pasa a minúsculas para comparar palabras clave */
export function normalizeText(text: string): string {
    return text
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase();
}

/** Comprueba que una idea cumple las reglas del formulario de servicio */
export function isValidSuggestion(s: Partial<ServiceSuggestion> | null | undefined): s is ServiceSuggestion {
    if (!s || typeof s.title !== 'string' || typeof s.description !== 'string') return false;
    const title = s.title.trim();
    const description = s.description.trim();
    return (
        title.length >= SERVICE_LIMITS.titleMin &&
        title.length <= SERVICE_LIMITS.titleMax &&
        description.length >= SERVICE_LIMITS.descriptionMin &&
        description.length <= SERVICE_LIMITS.descriptionMax &&
        (SERVICE_CATEGORIES as readonly string[]).includes(String(s.category))
    );
}

/** Enlace a /services/new con el formulario relleno con la idea */
export function prefillHref(s: ServiceSuggestion): string {
    const params = new URLSearchParams({
        title: s.title,
        description: s.description,
        category: s.category,
        hoursCost: String(SUGGESTION_HOURS),
    });
    return `/services/new?${params.toString()}`;
}

/* ------------------------------------------------------------------ */
/* Ideas de reserva (sin Gemini): por palabras clave del centro y la bio */
/* ------------------------------------------------------------------ */

type Pool = { keywords: string[]; ideas: ServiceSuggestion[] };

const POOLS: Pool[] = [
    {
        keywords: ['informatic', 'telecomunic', 'software', 'computac', 'datos', 'programa', 'ingenieria', 'tecnolog', 'sistemas'],
        ideas: [
            {
                title: 'Primeros pasos con Python',
                description: 'Te ayudo a instalar Python y a escribir tus primeros programas: variables, bucles y funciones, con ejemplos sencillos adaptados a lo que necesites.',
                category: 'Tecnología',
            },
            {
                title: 'Resolver dudas de Git y GitHub',
                description: 'Repasamos juntos cómo crear un repositorio, hacer commits, trabajar con ramas y resolver conflictos, para que puedas usarlo en tus prácticas.',
                category: 'Tecnología',
            },
            {
                title: 'Configurar tu portátil para clase',
                description: 'Te echo una mano a dejar listo tu ordenador: editor de código, copias de seguridad, cuenta de la universidad y programas básicos para el curso.',
                category: 'Tecnología',
            },
        ],
    },
    {
        keywords: ['filolog', 'traduc', 'idioma', 'lengua', 'linguist', 'ingles', 'frances', 'aleman', 'italiano', 'letras', 'humanidades'],
        ideas: [
            {
                title: 'Conversación en inglés para ganar soltura',
                description: 'Una hora de conversación relajada en inglés sobre temas cotidianos o de tu carrera. Te corrijo con calma y te doy expresiones útiles.',
                category: 'Idiomas',
            },
            {
                title: 'Revisión de textos y trabajos escritos',
                description: 'Reviso la ortografía, la gramática y la claridad de tu trabajo o tu carta de motivación, y te explico cada corrección para que aprendas.',
                category: 'Idiomas',
            },
            {
                title: 'Preparar una presentación oral en otro idioma',
                description: 'Ensayamos tu exposición: pronunciación, estructura y respuestas a posibles preguntas, para que llegues con seguridad el día de la presentación.',
                category: 'Idiomas',
            },
        ],
    },
    {
        keywords: ['matemat', 'fisica', 'quimica', 'ciencias', 'estadist', 'economi', 'empresa', 'finanz', 'contab', 'administracion'],
        ideas: [
            {
                title: 'Repaso de matemáticas de primer curso',
                description: 'Resolvemos juntos ejercicios de cálculo, álgebra o estadística de primero. Traes tus dudas y las trabajamos paso a paso hasta que queden claras.',
                category: 'Académico',
            },
            {
                title: 'Ayuda con hojas de cálculo',
                description: 'Te enseño a sacar partido a Excel o Google Sheets: fórmulas, tablas dinámicas y gráficos para tus prácticas o tu presupuesto personal.',
                category: 'Tecnología',
            },
            {
                title: 'Organizar el estudio antes de los exámenes',
                description: 'Preparamos juntos un plan de estudio realista para tus exámenes, con técnicas de repaso que me han funcionado y un calendario que puedas seguir.',
                category: 'Académico',
            },
        ],
    },
    {
        keywords: ['educacion', 'magisterio', 'pedagog', 'psicolog', 'social', 'enfermer', 'medicina', 'salud', 'trabajo social'],
        ideas: [
            {
                title: 'Técnicas de estudio y concentración',
                description: 'Te cuento técnicas sencillas para concentrarte mejor, tomar apuntes útiles y repasar sin agobios. Las adaptamos a tu forma de estudiar.',
                category: 'Académico',
            },
            {
                title: 'Apoyo escolar para primaria o ESO',
                description: 'Ayudo con los deberes y el repaso de asignaturas de primaria o ESO, con paciencia y explicaciones adaptadas a cada edad.',
                category: 'Académico',
            },
            {
                title: 'Ensayar una entrevista de prácticas',
                description: 'Simulamos una entrevista de prácticas o de trabajo: preguntas habituales, cómo presentarte y cómo hablar de tus puntos fuertes con naturalidad.',
                category: 'Otros',
            },
        ],
    },
    {
        keywords: ['arquitect', 'bellas artes', 'diseno', 'arte', 'comunicacion', 'periodismo', 'audiovisual', 'musica'],
        ideas: [
            {
                title: 'Diseñar un cartel o una presentación',
                description: 'Te ayudo a dar un aspecto cuidado a tu cartel, póster o presentación: tipografía, colores y composición, con herramientas gratuitas.',
                category: 'Tecnología',
            },
            {
                title: 'Editar fotos con el móvil',
                description: 'Aprende a mejorar tus fotos con aplicaciones gratuitas del móvil: encuadre, luz y color, para redes sociales o trabajos de clase.',
                category: 'Tecnología',
            },
            {
                title: 'Hablar en público sin nervios',
                description: 'Practicamos tu presentación y te doy trucos para controlar los nervios, usar la voz y mantener la atención de quien te escucha.',
                category: 'Otros',
            },
        ],
    },
];

/** Ideas que sirven a cualquiera, para completar si faltan */
const GENERAL_IDEAS: ServiceSuggestion[] = [
    {
        title: 'Resolver dudas de ofimática',
        description: 'Te ayudo con Word, PowerPoint o Google Docs: formato de trabajos, índices automáticos, citas y presentaciones que se vean bien.',
        category: 'Tecnología',
    },
    {
        title: 'Organizar tu semana y tus tareas',
        description: 'Repasamos tus tareas y compromisos y montamos juntos un calendario semanal sencillo con una aplicación gratuita o en papel.',
        category: 'Otros',
    },
    {
        title: 'Conversación en español para estudiantes de intercambio',
        description: 'Charlamos en español sobre la vida en la ciudad y la universidad. Ideal si acabas de llegar de intercambio y quieres ganar confianza.',
        category: 'Idiomas',
    },
    {
        title: 'Consejos para tu primer piso compartido',
        description: 'Te cuento lo que he aprendido viviendo en piso compartido: reparto de gastos, limpieza, contrato y convivencia, para que empieces con buen pie.',
        category: 'Hogar',
    },
    {
        title: 'Ayuda con trámites de la universidad',
        description: 'Te explico cómo moverte por la sede electrónica: matrícula, becas, convalidaciones y solicitudes, según mi experiencia.',
        category: 'Académico',
    },
];

/**
 * Ideas de reserva cuando Gemini no está disponible. Deterministas: mismas
 * entradas, mismas ideas. Primero las de los temas que encajan con el centro,
 * la bio o el área; luego las generales. Se saltan los títulos de `exclude`
 * (ideas ya vistas o servicios que la persona ya tiene).
 */
export function fallbackSuggestions(profileText: string, exclude: string[] = []): ServiceSuggestion[] {
    const text = normalizeText(profileText);
    const excluded = new Set(exclude.map(normalizeText));
    const matched = POOLS.filter((p) => p.keywords.some((k) => text.includes(k))).flatMap((p) => p.ideas);
    const rest = POOLS.filter((p) => !p.keywords.some((k) => text.includes(k))).flatMap((p) => p.ideas);

    const ordered = [...matched, ...GENERAL_IDEAS, ...rest];
    const fresh = ordered.filter((s) => !excluded.has(normalizeText(s.title)));
    // Si ya se han visto todas, se vuelve a empezar por las más afines
    return (fresh.length >= SUGGESTION_COUNT ? fresh : ordered).slice(0, SUGGESTION_COUNT);
}
