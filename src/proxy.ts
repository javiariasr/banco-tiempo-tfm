import { NextResponse, type NextRequest } from 'next/server';

/**
 * Portada rápida para visitantes (Hito 5, M-01).
 *
 * Sin cookie de sesión de Supabase, «/» se sirve internamente con
 * /inicio-visitante: la misma URL, pero con la explicación del producto en el
 * HTML estático (no espera a comprobar la sesión). Con cookie, la portada
 * normal decide y muestra el saludo. Solo mira si la cookie existe; la sesión
 * se valida después, al renderizar (como hasta ahora).
 */
export function proxy(request: NextRequest) {
    if (request.nextUrl.pathname !== '/') return NextResponse.next();

    const hasSessionCookie = request.cookies.getAll().some((c) => c.name.startsWith('sb-') && c.name.includes('auth-token'));
    if (hasSessionCookie) return NextResponse.next();

    const url = request.nextUrl.clone();
    url.pathname = '/inicio-visitante';
    return NextResponse.rewrite(url);
}

export const config = {
    // Solo la portada (el código comprueba además la ruta exacta)
    matcher: '/',
};
