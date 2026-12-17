import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import QRCode from 'qrcode';
import { CERTIFICATE_LOGO_PNG } from '@/lib/certificate-logo';
import type { CategoryLine } from '@/lib/certificates';
import { formatHours, formatRating } from '@/lib/format';

/**
 * PDF del Pasaporte de Competencias (Hito 6.2), A4 y sin dependencias de
 * navegador (pdf-lib), para que funcione igual en local y en serverless.
 *
 * Usa las fuentes estándar del PDF (Helvetica, codificación WinAnsi): admiten
 * tildes, eñes y «·», pero no emojis, así que aquí no hay ninguno.
 */
export interface CertificatePdfData {
    verificationCode: string;
    verifyUrl: string;
    issuedAt: Date;
    snapshotName: string;
    snapshotUniversity: string | null;
    snapshotCenter: string | null;
    isVerifiedStudent: boolean;
    totalHoursProvided: number;
    totalExchangesCount: number;
    totalWorkshopsCount: number;
    inPersonVerifiedCount: number;
    ratingAvg: number;
    ratingCount: number;
    categoryBreakdown: CategoryLine[];
}

const BRAND = rgb(0.145, 0.388, 0.922); // brand-600
const VIOLET = rgb(0.486, 0.227, 0.929); // violet-600, el otro extremo del degradado
const PANEL = rgb(0.973, 0.976, 0.992); // canvas
const SLATE_900 = rgb(0.059, 0.09, 0.165); // ink
const SLATE_600 = rgb(0.28, 0.33, 0.41);
const SLATE_200 = rgb(0.914, 0.925, 0.953); // line
const EMERALD = rgb(0.02, 0.47, 0.34); // emerald-700

const A4 = { w: 595.28, h: 841.89 };
const MARGIN = 56;

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let line = '';
    for (const word of words) {
        const next = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(next, size) > maxWidth && line) {
            lines.push(line);
            line = word;
        } else {
            line = next;
        }
    }
    if (line) lines.push(line);
    return lines;
}

function text(page: PDFPage, value: string, x: number, y: number, font: PDFFont, size: number, color = SLATE_900) {
    page.drawText(value, { x, y, font, size, color });
}

/** Franja con el degradado de la marca: pdf-lib no los dibuja, así que se pinta a tramos */
function gradientBand(page: PDFPage, x: number, y: number, width: number, height: number) {
    const steps = 120;
    const step = width / steps;
    for (let i = 0; i < steps; i++) {
        const t = i / (steps - 1);
        const mix = (a: number, b: number) => a + (b - a) * t;
        page.drawRectangle({
            x: x + i * step,
            y,
            width: step + 0.5, // solape para que no se vean líneas entre tramos
            height,
            color: rgb(mix(BRAND.red, VIOLET.red), mix(BRAND.green, VIOLET.green), mix(BRAND.blue, VIOLET.blue)),
        });
    }
}

export async function buildCertificatePdf(data: CertificatePdfData): Promise<Uint8Array> {
    const pdf = await PDFDocument.create();
    pdf.setTitle(`Pasaporte de Competencias — ${data.snapshotName}`);
    pdf.setAuthor('ChronoShare — Banco de Tiempo Universitario');
    pdf.setSubject(`Certificado verificable ${data.verificationCode}`);
    pdf.setLanguage('es-ES');
    pdf.setCreationDate(data.issuedAt);

    const page = pdf.addPage([A4.w, A4.h]);
    const regular = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const width = A4.w - MARGIN * 2;
    const dateLabel = new Intl.DateTimeFormat('es-ES', { dateStyle: 'long', timeZone: 'Europe/Madrid' }).format(data.issuedAt);

    // Cabecera
    gradientBand(page, 0, A4.h - 10, A4.w, 10);
    let y = A4.h - MARGIN - 4;
    const logo = await pdf.embedPng(CERTIFICATE_LOGO_PNG);
    const logoW = 44;
    page.drawImage(logo, { x: MARGIN, y: y - 20, width: logoW, height: (logoW * logo.height) / logo.width });
    const brandX = MARGIN + logoW + 10;
    text(page, 'Chrono', brandX, y, bold, 20);
    text(page, 'Share', brandX + bold.widthOfTextAtSize('Chrono', 20), y, bold, 20, VIOLET);
    text(page, 'Banco de Tiempo Universitario', brandX, y - 16, regular, 10, SLATE_600);
    const codeWidth = bold.widthOfTextAtSize(data.verificationCode, 10);
    text(page, 'Código de verificación', A4.w - MARGIN - regular.widthOfTextAtSize('Código de verificación', 8), y + 2, regular, 8, SLATE_600);
    text(page, data.verificationCode, A4.w - MARGIN - codeWidth, y - 12, bold, 10);

    y -= 70;
    text(page, 'PASAPORTE DE COMPETENCIAS', MARGIN, y, bold, 11, BRAND);
    y -= 30;
    text(page, 'Se certifica que', MARGIN, y, regular, 11, SLATE_600);
    y -= 30;
    for (const line of wrap(data.snapshotName, bold, 24, width)) {
        text(page, line, MARGIN, y, bold, 24);
        y -= 28;
    }
    const affiliation = [data.snapshotUniversity, data.snapshotCenter].filter(Boolean).join(' · ');
    if (affiliation) {
        for (const line of wrap(affiliation, regular, 11, width)) {
            text(page, line, MARGIN, y, regular, 11, SLATE_600);
            y -= 15;
        }
    }
    if (data.isVerifiedStudent) {
        text(page, 'Campus verificado con correo institucional', MARGIN, y, bold, 10, EMERALD);
        y -= 15;
    }

    y -= 12;
    const sentence =
        `ha dedicado ${formatHours(data.totalHoursProvided)} de su tiempo a ayudar a otras personas de la comunidad ` +
        `ChronoShare, en ${data.totalExchangesCount} ${data.totalExchangesCount === 1 ? 'intercambio' : 'intercambios'}` +
        (data.totalWorkshopsCount > 0
            ? ` y ${data.totalWorkshopsCount} ${data.totalWorkshopsCount === 1 ? 'taller impartido' : 'talleres impartidos'}`
            : '') +
        ', según el registro de horas de la plataforma a fecha de ' +
        dateLabel +
        '.';
    for (const line of wrap(sentence, regular, 12, width)) {
        text(page, line, MARGIN, y, regular, 12);
        y -= 17;
    }

    // Cifras destacadas
    y -= 18;
    const boxes: [string, string][] = [
        [formatHours(data.totalHoursProvided), 'horas de ayuda'],
        [String(data.totalExchangesCount + data.totalWorkshopsCount), 'sesiones'],
        [data.ratingCount > 0 ? `${formatRating(data.ratingAvg)} / 5` : '—', data.ratingCount > 0 ? `valoración (${data.ratingCount})` : 'sin valoraciones'],
        [String(data.inPersonVerifiedCount), 'confirmadas en persona'],
    ];
    const gap = 10;
    const boxW = (width - gap * 3) / 4;
    boxes.forEach(([value, label], i) => {
        const x = MARGIN + i * (boxW + gap);
        page.drawRectangle({ x, y: y - 52, width: boxW, height: 58, color: PANEL, borderColor: SLATE_200, borderWidth: 1 });
        text(page, value, x + 10, y - 22, bold, 16, BRAND);
        text(page, label, x + 10, y - 40, regular, 8.5, SLATE_600);
    });
    y -= 84;

    // Desglose por categoría
    text(page, 'Horas por área', MARGIN, y, bold, 12);
    y -= 8;
    const cols = [MARGIN, MARGIN + width * 0.55, MARGIN + width * 0.8];
    y -= 16;
    text(page, 'Área', cols[0], y, bold, 9, SLATE_600);
    text(page, 'Sesiones', cols[1], y, bold, 9, SLATE_600);
    text(page, 'Horas', cols[2], y, bold, 9, SLATE_600);
    y -= 6;
    page.drawLine({ start: { x: MARGIN, y }, end: { x: MARGIN + width, y }, thickness: 1, color: SLATE_200 });
    for (const line of data.categoryBreakdown) {
        y -= 18;
        text(page, line.category, cols[0], y, regular, 11);
        text(page, String(line.sessions), cols[1], y, regular, 11);
        text(page, formatHours(line.hours), cols[2], y, regular, 11);
        y -= 6;
        page.drawLine({ start: { x: MARGIN, y }, end: { x: MARGIN + width, y }, thickness: 0.5, color: SLATE_200 });
    }

    // Verificación con QR
    const qrPng = await QRCode.toBuffer(data.verifyUrl, { type: 'png', margin: 1, width: 300, errorCorrectionLevel: 'M' });
    const qr = await pdf.embedPng(qrPng);
    const qrSize = 92;
    const footY = MARGIN + 20;
    page.drawImage(qr, { x: MARGIN, y: footY, width: qrSize, height: qrSize });
    const tx = MARGIN + qrSize + 16;
    const tw = width - qrSize - 16;
    let fy = footY + qrSize - 10;
    text(page, 'Comprueba que este certificado es auténtico', tx, fy, bold, 10);
    fy -= 15;
    for (const line of wrap(
        `Escanea el código QR o entra en ${data.verifyUrl}. La página muestra los datos tal y como se emitieron el ${dateLabel}.`,
        regular,
        9,
        tw
    )) {
        text(page, line, tx, fy, regular, 9, SLATE_600);
        fy -= 12;
    }
    fy -= 4;
    for (const line of wrap(
        'Las horas proceden del registro contable de la plataforma: cuentan solo los intercambios completados y confirmados por la persona que recibió la ayuda.',
        regular,
        8,
        tw
    )) {
        text(page, line, tx, fy, regular, 8, SLATE_600);
        fy -= 11;
    }

    text(page, 'ChronoShare · Proyecto académico (Trabajo Fin de Máster) · 1 hora = 1 hora', MARGIN, MARGIN - 12, regular, 8, SLATE_600);

    return pdf.save();
}
