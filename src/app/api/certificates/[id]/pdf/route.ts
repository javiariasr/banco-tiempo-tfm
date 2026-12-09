import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { buildCertificatePdf } from '@/lib/certificate-pdf';
import { getAppOrigin } from '@/lib/app-url';
import type { CategoryLine } from '@/lib/certificates';

/**
 * Descarga el PDF de un Pasaporte de Competencias (Hito 6.2). Solo su titular:
 * para terceros está la página pública de verificación, que no da el PDF.
 * El PDF se genera a partir de la instantánea guardada, así que siempre dice
 * lo mismo que /verify/[código].
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;

    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
        return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const certificate = await prisma.competencyCertificate.findUnique({ where: { id } });
    if (!certificate || certificate.userId !== user.id) {
        return NextResponse.json({ error: 'Certificado no encontrado' }, { status: 404 });
    }

    const verifyUrl = `${await getAppOrigin()}/verify/${certificate.verificationCode}`;
    const bytes = await buildCertificatePdf({
        ...certificate,
        verifyUrl,
        categoryBreakdown: certificate.categoryBreakdown as unknown as CategoryLine[],
    });

    return new NextResponse(Buffer.from(bytes), {
        headers: {
            'Content-Type': 'application/pdf',
            'Content-Disposition': `attachment; filename="chronoshare-pasaporte-${certificate.verificationCode}.pdf"`,
            'Cache-Control': 'private, no-store',
        },
    });
}
