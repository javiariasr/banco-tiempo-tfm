/**
 * Motor de emparejamiento (Hito 7.4), sin acceso a la base de datos para poder
 * probarlo con datos inventados. matching.ts carga los datos y lo llama.
 *
 * «X puede ayudar a Y»: un servicio activo de X y una solicitud abierta de Y
 * con la misma categoría y al menos una palabra en común en el título o la
 * descripción. Si los dos son presenciales, tienen que ser de la misma
 * universidad.
 */

export type MatchUser = {
    id: string;
    name: string;
    universityId: string | null;
    campusCenterId: string | null;
    availableToday: boolean;
};

export type MatchService = {
    id: string;
    title: string;
    description: string;
    category: string;
    modality: 'ONLINE' | 'IN_PERSON';
    hoursCost: number;
    providerId: string;
};

export type MatchRequest = {
    id: string;
    title: string;
    description: string;
    category: string;
    modality: 'ONLINE' | 'IN_PERSON';
    hoursOffered: number;
    requesterId: string;
};

/** Un paso de la cadena: `helper` ayuda a `helped` con `service` (cubre `request`) */
export type ChainStep = {
    helperId: string;
    helpedId: string;
    service: MatchService;
    request: MatchRequest;
    sharedWords: string[];
};

export type Chain = { steps: [ChainStep, ChainStep, ChainStep]; score: number };

export type RecommendationReason = 'center' | 'university' | 'searched' | 'canHelp' | 'availableToday';

export type Recommendation =
    | { kind: 'service'; item: MatchService; score: number; reasons: RecommendationReason[] }
    | { kind: 'request'; item: MatchRequest; score: number; reasons: RecommendationReason[] };

/* ------------------------------------------------------------------ */
/* Palabras clave                                                      */
/* ------------------------------------------------------------------ */

/** Palabras que no dicen nada del tema (y las genéricas de un banco de tiempo) */
const STOPWORDS = new Set(
    `para como pero porque sobre entre desde hasta este esta estos estas aquel cada todo toda todos todas
    otro otra otros otras mucho mucha muchos muchas poco poca algo alguien nada nadie donde cuando quien
    tambien solo sola mismo misma muy mas menos bien mejor peor tengo tienes tiene tenemos quiero quieres
    puedo puedes puede podemos necesito necesitas necesita ayuda ayudar ayudo ayudarte echar mano hacer
    clase clases sesion sesiones hora horas minutos dudas duda curso cursos basico basica basicos basicas
    nivel primeros pasos inicial iniciacion introduccion persona personas alguna alguno algunos algunas
    gracias hola buscar busco alguien online linea presencial semana dias tarde tardes manana mananas
    estudiante estudiantes universidad campus facultad`.split(/\s+/)
);

export function normalize(text: string): string {
    return text
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase();
}

/** Raíz sencilla: igualar singulares y plurales (python/pythons, redes/red) */
function stem(word: string): string {
    let w = word;
    if (w.length > 4 && w.endsWith('s')) w = w.slice(0, -1);
    // «mueble»/«muebles» → «muebl»; «clase»/«clases» → «clas»
    if (w.length > 4 && w.endsWith('e')) w = w.slice(0, -1);
    return w;
}

/** Palabras con significado de un texto: 4 letras o más, sin vacías, con raíz */
export function keywords(text: string): Set<string> {
    const words = normalize(text).match(/[a-z0-9ñ+#]+/g) ?? [];
    const out = new Set<string>();
    for (const w of words) {
        if (w.length < 4 && !/^(sql|css|ios|r|c\+\+|c#)$/.test(w)) continue;
        if (STOPWORDS.has(w)) continue;
        out.add(stem(w));
    }
    return out;
}

/* ------------------------------------------------------------------ */
/* Aristas «X puede ayudar a Y»                                        */
/* ------------------------------------------------------------------ */

type Indexed<T> = T & { words: Set<string> };

function sharedWords(a: Set<string>, b: Set<string>): string[] {
    const out: string[] = [];
    for (const w of a) if (b.has(w)) out.push(w);
    return out;
}

function modalityCompatible(service: MatchService, request: MatchRequest, users: Map<string, MatchUser>): boolean {
    if (service.modality === 'ONLINE' || request.modality === 'ONLINE') return true;
    const a = users.get(service.providerId)?.universityId;
    const b = users.get(request.requesterId)?.universityId;
    return Boolean(a && b && a === b);
}

/** Mejor paso posible entre un servicio y una solicitud, o null si no encajan */
function matchStep(
    service: Indexed<MatchService>,
    request: Indexed<MatchRequest>,
    users: Map<string, MatchUser>
): ChainStep | null {
    if (service.providerId === request.requesterId) return null;
    if (service.category !== request.category) return null;
    if (!modalityCompatible(service, request, users)) return null;
    const shared = sharedWords(service.words, request.words);
    if (shared.length === 0) return null;
    return {
        helperId: service.providerId,
        helpedId: request.requesterId,
        service: withoutWords(service),
        request: withoutWords(request),
        sharedWords: shared,
    };
}

/** Puntos por cercanía entre dos personas: mismo centro +3, misma universidad +2 */
function proximity(a: MatchUser | undefined, b: MatchUser | undefined): number {
    if (!a || !b) return 0;
    if (a.campusCenterId && a.campusCenterId === b.campusCenterId) return 3;
    if (a.universityId && a.universityId === b.universityId) return 2;
    return 0;
}

function withoutWords<T>(item: Indexed<T>): T {
    const copy: Partial<Indexed<T>> = { ...item };
    delete copy.words;
    return copy as T;
}

function index<T extends { title: string; description: string }>(items: T[]): Indexed<T>[] {
    return items.map((i) => ({ ...i, words: keywords(`${i.title} ${i.description}`) }));
}

/* ------------------------------------------------------------------ */
/* Cadena de 3 personas                                                */
/* ------------------------------------------------------------------ */

/**
 * Mejor cadena U → B → C → U para `userId`: U ayuda a B, B ayuda a C y C
 * ayuda a U, con tres personas distintas. Puntuación: palabras en común de
 * los tres pasos más la cercanía de cada pareja. null si no hay ninguna.
 */
export function findBestChain(
    userId: string,
    usersList: MatchUser[],
    servicesList: MatchService[],
    requestsList: MatchRequest[]
): Chain | null {
    const users = new Map(usersList.map((u) => [u.id, u]));
    const services = index(servicesList.filter((s) => users.has(s.providerId)));
    const requests = index(requestsList.filter((r) => users.has(r.requesterId)));

    const servicesBy = groupBy(services, (s) => s.providerId);
    const requestsBy = groupBy(requests, (r) => r.requesterId);

    /** Mejor paso de `helper` hacia `helped` (o null) */
    const bestStep = (helper: string, helped: string): ChainStep | null => {
        let best: ChainStep | null = null;
        for (const s of servicesBy.get(helper) ?? []) {
            for (const r of requestsBy.get(helped) ?? []) {
                const step = matchStep(s, r, users);
                if (step && (!best || step.sharedWords.length > best.sharedWords.length)) best = step;
            }
        }
        return best;
    };

    const myServices = servicesBy.get(userId) ?? [];
    const myRequests = requestsBy.get(userId) ?? [];
    if (myServices.length === 0 || myRequests.length === 0) return null;

    // Primer paso: a quién puedo ayudar yo (B). Último paso: quién me puede ayudar (C).
    const firstSteps = new Map<string, ChainStep>();
    for (const b of requestsBy.keys()) {
        if (b === userId) continue;
        const step = bestStep(userId, b);
        if (step) firstSteps.set(b, step);
    }
    const lastSteps = new Map<string, ChainStep>();
    for (const c of servicesBy.keys()) {
        if (c === userId) continue;
        const step = bestStep(c, userId);
        if (step) lastSteps.set(c, step);
    }

    let best: Chain | null = null;
    for (const [b, first] of firstSteps) {
        for (const [c, last] of lastSteps) {
            if (c === b) continue;
            const middle = bestStep(b, c);
            if (!middle) continue;
            const me = users.get(userId);
            const score =
                first.sharedWords.length +
                middle.sharedWords.length +
                last.sharedWords.length +
                proximity(me, users.get(b)) +
                proximity(users.get(b), users.get(c)) +
                proximity(users.get(c), me);
            if (!best || score > best.score) best = { steps: [first, middle, last], score };
        }
    }
    return best;
}

/* ------------------------------------------------------------------ */
/* Recomendaciones                                                     */
/* ------------------------------------------------------------------ */

export type RecommendationInput = {
    userId: string;
    users: MatchUser[];
    services: MatchService[];
    requests: MatchRequest[];
    /** Categorías que ha pedido antes (sus solicitudes e intercambios como solicitante) */
    searchedCategories: string[];
    /** Servicios y solicitudes que ya tiene en curso o a los que ya se ha ofrecido */
    excludeIds: string[];
    limit?: number;
};

/**
 * Hasta `limit` servicios o solicitudes de otras personas con algún motivo
 * para interesarle. Cada uno lleva los motivos para mostrarlos en la tarjeta.
 */
export function recommendForUser(input: RecommendationInput): Recommendation[] {
    const { userId, searchedCategories, limit = 4 } = input;
    const users = new Map(input.users.map((u) => [u.id, u]));
    const me = users.get(userId);
    const exclude = new Set(input.excludeIds);
    const searched = new Set(searchedCategories);
    const myServices = index(input.services.filter((s) => s.providerId === userId));

    const place = (ownerId: string): { score: number; reasons: RecommendationReason[] } => {
        const p = proximity(me, users.get(ownerId));
        if (p === 3) return { score: 3, reasons: ['center'] };
        if (p === 2) return { score: 2, reasons: ['university'] };
        return { score: 0, reasons: [] };
    };

    const out: Recommendation[] = [];

    for (const s of input.services) {
        if (s.providerId === userId || exclude.has(s.id) || !users.has(s.providerId)) continue;
        const { score: base, reasons } = place(s.providerId);
        let score = base;
        if (searched.has(s.category)) {
            score += 2;
            reasons.push('searched');
        }
        if (users.get(s.providerId)?.availableToday) {
            score += 1;
            reasons.push('availableToday');
        }
        // Solo la cercanía no basta para recomendar un servicio
        if (reasons.some((r) => r !== 'center' && r !== 'university')) out.push({ kind: 'service', item: s, score, reasons });
    }

    for (const r of index(input.requests)) {
        if (r.requesterId === userId || exclude.has(r.id) || !users.has(r.requesterId)) continue;
        // Solo se recomiendan solicitudes que puede cubrir con sus servicios
        let shared = 0;
        for (const s of myServices) {
            const step = matchStep(s, r, users);
            if (step) shared = Math.max(shared, step.sharedWords.length);
        }
        if (shared === 0) continue;
        const { score: base, reasons } = place(r.requesterId);
        out.push({ kind: 'request', item: withoutWords(r), score: base + 2 + shared, reasons: [...reasons, 'canHelp'] });
    }

    return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
    const map = new Map<string, T[]>();
    for (const item of items) {
        const k = key(item);
        const list = map.get(k);
        if (list) list.push(item);
        else map.set(k, [item]);
    }
    return map;
}
