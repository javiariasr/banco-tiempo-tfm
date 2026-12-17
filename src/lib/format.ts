/**
 * Formato único de cifras para toda la interfaz (Hito 5, G-08).
 *
 * Convención española (coma decimal) y una sola forma de escribir las horas:
 * número, espacio y «h» («1 h», «1,5 h», «0,34 h»). «horas» completo solo en
 * frases, con formatNumber («Se reservarán 2 horas de tu saldo»).
 */
const numberFormat = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });
const ratingFormat = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** 1.5 → «1,5»; 2 → «2»; 0.336 → «0,34» */
export function formatNumber(value: number): string {
    return numberFormat.format(value);
}

/** 1.5 → «1,5 h» */
export function formatHours(hours: number): string {
    return `${formatNumber(hours)} h`;
}

/** Nota media de valoraciones: 4.75 → «4,8» */
export function formatRating(value: number): string {
    return ratingFormat.format(value);
}

/** Para frases: 1 → «1 hora»; 1.5 → «1,5 horas» */
export function formatHoursLong(hours: number): string {
    return `${formatNumber(hours)} ${hours === 1 ? 'hora' : 'horas'}`;
}
