import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    // Buscar dos universidades reales importadas del RUCT (ej. UCM y UPM)
    const ucm = await prisma.university.findFirst({
        where: { acronym: 'UCM' },
        include: { centers: { take: 1, orderBy: { name: 'asc' } } },
    });

    const upm = await prisma.university.findFirst({
        where: { acronym: 'UPM' },
        include: { centers: { take: 1, orderBy: { name: 'asc' } } },
    });

    if (ucm) {
        const center = ucm.centers[0] ?? null;
        await prisma.user.updateMany({
            where: { email: 'susanatorio@gmail.com' },
            data: {
                universityId: ucm.id,
                campusCenterId: center?.id ?? null,
                universityOrArea: center
                    ? `${ucm.acronym} · ${center.name}`
                    : `${ucm.acronym} - ${ucm.name}`,
            },
        });
        console.log(`✔ susanatorio@gmail.com vinculada a ${ucm.name}${center ? ` (${center.name})` : ''}`);
    }

    if (upm) {
        const center = upm.centers[0] ?? null;
        await prisma.user.updateMany({
            where: { email: 'carmelocoton@gmail.com' },
            data: {
                universityId: upm.id,
                campusCenterId: center?.id ?? null,
                universityOrArea: center
                    ? `${upm.acronym} · ${center.name}`
                    : `${upm.acronym} - ${upm.name}`,
            },
        });
        console.log(`✔ carmelocoton@gmail.com vinculado a ${upm.name}${center ? ` (${center.name})` : ''}`);
    }
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });