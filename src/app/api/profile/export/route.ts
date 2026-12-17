import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { buildAccountExport } from '@/lib/account-export';

/**
 * «Descargar mis datos» (Hito 6.4, arts. 15 y 20 RGPD): devuelve como archivo
 * JSON todo lo asociado a la cuenta del usuario autenticado. Solo los datos
 * propios: el identificador sale de la sesión, nunca de la URL.
 */
export async function GET() {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const data = await buildAccountExport(user.id);
    if (!data) {
        return NextResponse.json({ error: 'Cuenta no encontrada' }, { status: 404 });
    }

    const date = new Date().toISOString().slice(0, 10);
    return new NextResponse(JSON.stringify(data, null, 2), {
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Disposition': `attachment; filename="chronoshare-mis-datos-${date}.json"`,
            'Cache-Control': 'private, no-store',
        },
    });
}
