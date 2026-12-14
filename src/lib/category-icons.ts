import { CodeXml, GraduationCap, Hammer, Languages, Sparkles, type LucideIcon } from 'lucide-react';

/** Icono de cada categoría en los filtros del catálogo (Hito 8) */
const ICONS: Record<string, LucideIcon> = {
    Académico: GraduationCap,
    Idiomas: Languages,
    Tecnología: CodeXml,
    Hogar: Hammer,
};

export function categoryIcon(category: string): LucideIcon {
    return ICONS[category] ?? Sparkles;
}
