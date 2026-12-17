import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(
    _request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id } = await params;

    if (!id) {
        return NextResponse.json({ centers: [] });
    }

    try {
        const centers = await prisma.campusCenter.findMany({
            where: { universityId: id },
            select: {
                id: true,
                name: true,
                centerType: true,
                municipality: true,
            },
            orderBy: { name: 'asc' },
        });

        return NextResponse.json({ centers });
    } catch (error) {
        console.error('Error cargando centros de universidad:', error);
        return NextResponse.json(
            { error: 'No se pudieron cargar los centros.' },
            { status: 500 }
        );
    }
}