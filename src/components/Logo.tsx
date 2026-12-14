import Image from 'next/image';

/**
 * Logo de ChronoShare (Hito 8): símbolo y nombre. El símbolo es decorativo
 * (alt vacío) porque el nombre va escrito al lado.
 */
export default function Logo({ size = 'md', className = '' }: { size?: 'sm' | 'md' | 'lg'; className?: string }) {
    const { width, height, text } = {
        sm: { width: 29, height: 24, text: 'text-base' },
        md: { width: 39, height: 32, text: 'text-xl' },
        lg: { width: 53, height: 44, text: 'text-3xl' },
    }[size];
    return (
        <span className={`inline-flex items-center gap-2 font-extrabold tracking-tight text-ink ${text} ${className}`}>
            <Image src="/logo.svg" alt="" width={width} height={height} loading="eager" />
            <span>
                Chrono<span className="text-gradient">Share</span>
            </span>
        </span>
    );
}

/** Solo el símbolo, para páginas de error o sin contenido */
export function LogoMark({ width = 77, className = '' }: { width?: number; className?: string }) {
    return <Image src="/logo.svg" alt="" width={width} height={Math.round((width * 610) / 736)} className={className} />;
}
