import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

function parseCsvLine(line: string): string[] {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
            if (inQuotes && line[i + 1] === '"') {
                current += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (char === ',' && !inQuotes) {
            result.push(current.trim());
            current = '';
        } else {
            current += char;
        }
    }
    result.push(current.trim());
    return result;
}

async function main() {
    const csvPath = path.join(process.cwd(), 'prisma', 'data', 'listacentros.csv');

    if (!fs.existsSync(csvPath)) {
        throw new Error(`No se encontró el archivo CSV en: ${csvPath}`);
    }

    const rawContent = fs.readFileSync(csvPath, 'utf-8').replace(/^\uFEFF/, '');
    const lines = rawContent.split(/\r?\n/).filter((l) => l.trim().length > 0);

    const headers = parseCsvLine(lines[0]);
    const idx = {
        centerCode: headers.indexOf('Código Centro'),
        centerName: headers.indexOf('Nombre Centro'),
        uniName: headers.indexOf('Universidad'),
        uniCode: headers.indexOf('Código Universidad'),
        uniAcronym: headers.indexOf('Acrónimo Universidad'),
        centerType: headers.indexOf('Tipo de Centro'),
        municipality: headers.indexOf('Municipio'),
        province: headers.indexOf('Provincia'),
    };

    if (Object.values(idx).some((v) => v === -1)) {
        throw new Error('Las cabeceras del CSV no coinciden con el formato RUCT esperado.');
    }

    const universitiesMap = new Map<
        string,
        { code: string; name: string; acronym: string | null }
    >();

    const centersList: Array<{
        code: string;
        name: string;
        centerType: string;
        municipality: string;
        province: string;
        uniCode: string;
    }> = [];

    for (let i = 1; i < lines.length; i++) {
        const cols = parseCsvLine(lines[i]);
        if (cols.length < headers.length) continue;

        const uniCode = cols[idx.uniCode];
        const uniName = cols[idx.uniName];
        const uniAcronym = cols[idx.uniAcronym] || null;
        const centerCode = cols[idx.centerCode];
        const centerName = cols[idx.centerName];
        const centerType = cols[idx.centerType];
        const municipality = cols[idx.municipality];
        const province = cols[idx.province];

        if (!uniCode || !centerCode) continue;

        if (!universitiesMap.has(uniCode)) {
            universitiesMap.set(uniCode, {
                code: uniCode,
                name: uniName,
                acronym: uniAcronym,
            });
        }

        centersList.push({
            code: centerCode,
            name: centerName,
            centerType,
            municipality,
            province,
            uniCode,
        });
    }

    console.log(`📚 Importando ${universitiesMap.size} universidades oficiales...`);

    const uniIdByCode = new Map<string, string>();
    for (const uni of universitiesMap.values()) {
        const saved = await prisma.university.upsert({
            where: { code: uni.code },
            update: { name: uni.name, acronym: uni.acronym },
            create: { code: uni.code, name: uni.name, acronym: uni.acronym },
        });
        uniIdByCode.set(uni.code, saved.id);
    }

    console.log(`🏛️  Importando ${centersList.length} centros y campus...`);

    // Inserción por lotes para optimizar las conexiones contra Supabase
    const BATCH_SIZE = 100;
    for (let i = 0; i < centersList.length; i += BATCH_SIZE) {
        const batch = centersList.slice(i, i + BATCH_SIZE);
        await prisma.$transaction(
            batch.map((c) => {
                const universityId = uniIdByCode.get(c.uniCode)!;
                return prisma.campusCenter.upsert({
                    where: { code: c.code },
                    update: {
                        name: c.name,
                        centerType: c.centerType,
                        municipality: c.municipality,
                        province: c.province,
                        universityId,
                    },
                    create: {
                        code: c.code,
                        name: c.name,
                        centerType: c.centerType,
                        municipality: c.municipality,
                        province: c.province,
                        universityId,
                    },
                });
            })
        );
        console.log(`   ✔ Procesados ${Math.min(i + BATCH_SIZE, centersList.length)} / ${centersList.length}`);
    }

    console.log('✅ Catálogo RUCT importado correctamente.');
}

main()
    .catch((e) => {
        console.error('❌ Error importando catálogo RUCT:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });