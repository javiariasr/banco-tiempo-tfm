import { describe, expect, it } from 'vitest';
import {
    type MatchRequest,
    type MatchService,
    type MatchUser,
    findBestChain,
    keywords,
    normalize,
    recommendForUser,
} from '@/lib/matching-core';

function user(id: string, extra: Partial<MatchUser> = {}): MatchUser {
    return { id, name: id, universityId: null, campusCenterId: null, availableToday: false, ...extra };
}

let seq = 0;
function service(providerId: string, category: string, title: string, extra: Partial<MatchService> = {}): MatchService {
    return { id: `s${++seq}`, title, description: '', category, modality: 'ONLINE', hoursCost: 1, providerId, ...extra };
}
function request(requesterId: string, category: string, title: string, extra: Partial<MatchRequest> = {}): MatchRequest {
    return { id: `r${++seq}`, title, description: '', category, modality: 'ONLINE', hoursOffered: 1, requesterId, ...extra };
}

describe('Palabras clave', () => {
    it('quita acentos y mayúsculas (también la tilde de la ñ, igual en los dos textos que se comparan)', () => {
        expect(normalize('Matemáticas ÑANDÚ')).toBe('matematicas nandu');
        expect(keywords('Diseño')).toEqual(keywords('diseno'));
    });

    it('descarta palabras cortas y vacías, salvo siglas técnicas', () => {
        expect([...keywords('Clases de Python y SQL básico para principiantes')]).toEqual([
            'python',
            'sql',
            'principiant',
        ]);
        expect(keywords('Ayuda con CSS e iOS').has('css')).toBe(true);
        expect(keywords('Ayuda con CSS e iOS').has('ios')).toBe(true);
        expect(keywords('Necesito ayuda, una hora, por favor').has('ayuda')).toBe(false);
    });

    it('iguala singulares y plurales', () => {
        expect(keywords('Montar muebles')).toEqual(keywords('montar mueble'));
        expect(keywords('Inglés')).toEqual(new Set(['ingl']));
        expect(keywords('Matemáticas')).toEqual(keywords('matematica'));
    });
});

describe('Cadena de tres personas', () => {
    // U ayuda a B con Python, B ayuda a C con inglés y C ayuda a U con muebles
    const users = [user('U'), user('B'), user('C')];
    const services = [
        service('U', 'Académico', 'Clases de Python'),
        service('B', 'Idiomas', 'Conversación en inglés'),
        service('C', 'Hogar', 'Montar muebles'),
    ];
    const requests = [
        request('B', 'Académico', 'Aprender Python'),
        request('C', 'Idiomas', 'Practicar inglés'),
        request('U', 'Hogar', 'Montar muebles de cocina'),
    ];

    it('encuentra U → B → C → U y la puntúa por palabras en común', () => {
        const chain = findBestChain('U', users, services, requests);
        expect(chain).not.toBeNull();
        expect(chain!.steps.map((s) => [s.helperId, s.helpedId])).toEqual([
            ['U', 'B'],
            ['B', 'C'],
            ['C', 'U'],
        ]);
        expect(chain!.steps.map((s) => s.sharedWords)).toEqual([['python'], ['ingl'], ['montar', 'muebl']]);
        expect(chain!.score).toBe(4);
        // Las palabras indexadas no salen del motor
        expect(chain!.steps[0].service).not.toHaveProperty('words');
        expect(chain!.steps[0].request).not.toHaveProperty('words');
    });

    it('no hay cadena si la persona no ofrece o no pide nada', () => {
        expect(findBestChain('U', users, services, requests.filter((r) => r.requesterId !== 'U'))).toBeNull();
        expect(findBestChain('U', users, services.filter((s) => s.providerId !== 'U'), requests)).toBeNull();
    });

    it('no cuenta un intercambio de ida y vuelta entre dos personas como cadena', () => {
        const two = findBestChain(
            'U',
            [user('U'), user('B')],
            [service('U', 'Académico', 'Clases de Python'), service('B', 'Hogar', 'Montar muebles')],
            [request('B', 'Académico', 'Aprender Python'), request('U', 'Hogar', 'Montar muebles')]
        );
        expect(two).toBeNull();
    });

    it('exige la misma categoría', () => {
        const other = requests.map((r) => (r.requesterId === 'C' ? { ...r, category: 'Tecnología' } : r));
        expect(findBestChain('U', users, services, other)).toBeNull();
    });

    it('si los dos son presenciales, exige la misma universidad y lo premia', () => {
        const inPerson = (list: (MatchService | MatchRequest)[]) =>
            list.map((x) => (x.category === 'Hogar' ? { ...x, modality: 'IN_PERSON' as const } : x));
        const s = inPerson(services) as MatchService[];
        const r = inPerson(requests) as MatchRequest[];

        const otherUniversities = [user('U', { universityId: 'uni-1' }), user('B'), user('C', { universityId: 'uni-2' })];
        expect(findBestChain('U', otherUniversities, s, r)).toBeNull();

        const sameUniversity = [user('U', { universityId: 'uni-1' }), user('B'), user('C', { universityId: 'uni-1' })];
        expect(findBestChain('U', sameUniversity, s, r)?.score).toBe(4 + 2);

        const sameCenter = [
            user('U', { universityId: 'uni-1', campusCenterId: 'centro-1' }),
            user('B'),
            user('C', { universityId: 'uni-1', campusCenterId: 'centro-1' }),
        ];
        expect(findBestChain('U', sameCenter, s, r)?.score).toBe(4 + 3);
    });

    it('elige la cadena con más puntos', () => {
        const more = [...users, user('D')];
        const s = [...services, service('D', 'Hogar', 'Montar muebles y estanterías de cocina')];
        const r = [...requests, request('D', 'Idiomas', 'Conversación en inglés')];
        // B también puede ayudar a D (conversacion + ingl) y D a U (montar, muebl, cocina)
        const chain = findBestChain('U', more, s, r);
        expect(chain!.steps.map((x) => x.helperId)).toEqual(['U', 'B', 'D']);
        expect(chain!.score).toBe(1 + 2 + 3);
    });
});

describe('Recomendaciones', () => {
    const base = {
        userId: 'U',
        searchedCategories: [] as string[],
        excludeIds: [] as string[],
    };

    it('no recomienda un servicio solo por estar cerca', () => {
        const users = [user('U', { campusCenterId: 'c1' }), user('A', { campusCenterId: 'c1' })];
        const services = [service('A', 'Idiomas', 'Clases de alemán')];
        expect(recommendForUser({ ...base, users, services, requests: [] })).toEqual([]);
    });

    it('suma cercanía, categorías buscadas y «disponible hoy»', () => {
        const users = [
            user('U', { universityId: 'u1', campusCenterId: 'c1' }),
            user('A', { universityId: 'u1', campusCenterId: 'c1', availableToday: true }),
            user('B', { universityId: 'u1' }),
            user('C'),
        ];
        const a = service('A', 'Idiomas', 'Clases de alemán');
        const b = service('B', 'Idiomas', 'Clases de francés');
        const c = service('C', 'Idiomas', 'Clases de italiano');
        const result = recommendForUser({ ...base, users, services: [c, b, a], requests: [], searchedCategories: ['Idiomas'] });
        expect(result.map((r) => [r.item.id, r.score, r.reasons])).toEqual([
            [a.id, 3 + 2 + 1, ['center', 'searched', 'availableToday']],
            [b.id, 2 + 2, ['university', 'searched']],
            [c.id, 2, ['searched']],
        ]);
    });

    it('excluye lo propio, lo que ya está en curso y lo de personas desconocidas', () => {
        const users = [user('U'), user('A')];
        const own = service('U', 'Idiomas', 'Clases de ruso');
        const inProgress = service('A', 'Idiomas', 'Clases de chino');
        const unknown = service('X', 'Idiomas', 'Clases de griego');
        const ok = service('A', 'Idiomas', 'Clases de japonés');
        const result = recommendForUser({
            ...base,
            users,
            services: [own, inProgress, unknown, ok],
            requests: [],
            searchedCategories: ['Idiomas'],
            excludeIds: [inProgress.id],
        });
        expect(result.map((r) => r.item.id)).toEqual([ok.id]);
    });

    it('solo recomienda peticiones que la persona puede cubrir con sus servicios', () => {
        const users = [user('U'), user('A'), user('B')];
        const services = [service('U', 'Tecnología', 'Programación en Python y bases SQL')];
        const fits = request('A', 'Tecnología', 'Consultas SQL en Python');
        const otherTopic = request('B', 'Tecnología', 'Arreglar impresora');
        const otherCategory = request('B', 'Académico', 'Estadística con Python');
        const result = recommendForUser({ ...base, users, services, requests: [fits, otherTopic, otherCategory] });
        expect(result).toEqual([
            { kind: 'request', item: fits, score: 2 + 2, reasons: ['canHelp'] },
        ]);
    });

    it('devuelve como mucho cuatro, de más a menos puntos', () => {
        const users = [user('U'), ...['A', 'B', 'C', 'D', 'E'].map((id) => user(id, { availableToday: id === 'E' }))];
        const services = ['A', 'B', 'C', 'D', 'E'].map((id) => service(id, 'Hogar', `Ayuda en casa ${id}`));
        const result = recommendForUser({ ...base, users, services, requests: [], searchedCategories: ['Hogar'] });
        expect(result).toHaveLength(4);
        expect(result[0]).toMatchObject({ kind: 'service', item: { providerId: 'E' } });
        expect(recommendForUser({ ...base, users, services, requests: [], searchedCategories: ['Hogar'], limit: 2 })).toHaveLength(2);
    });
});
