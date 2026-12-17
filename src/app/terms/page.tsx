import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPage from '@/components/LegalPage';

export const metadata: Metadata = {
    title: 'Condiciones de Uso · ChronoShare',
    description: 'Cómo funcionan las horas, qué se espera de cada persona y cómo se resuelven los problemas en ChronoShare.',
};

/**
 * Condiciones de Uso (Hito 6.4). Mismo vocabulario de las horas que la
 * interfaz (Hito 5, G-03): reservadas, pagadas y devueltas; nunca «Escrow».
 */
export default function TermsPage() {
    return (
        <LegalPage
            title="Condiciones de Uso"
            current="/terms"
            intro={
                <p>
                    ChronoShare es un banco de tiempo: la comunidad intercambia conocimientos y ayuda pagando con horas, no
                    con dinero. Al crear una cuenta aceptas estas condiciones.
                </p>
            }
        >
            <h2 id="horas">1. Las horas</h2>
            <ul>
                <li>
                    <strong>Una hora vale una hora</strong>, sea cual sea el servicio. Las horas no son dinero: no se
                    compran, no se venden y no se pueden cambiar por euros.
                </li>
                <li>Al crear la cuenta recibes 5 h de regalo para tu primer intercambio.</li>
                <li>
                    Cuando solicitas un servicio, sus horas quedan <strong>reservadas</strong>: salen de tu saldo
                    disponible pero todavía no las cobra nadie.
                </li>
                <li>
                    Se <strong>pagan</strong> a quien te ayudó cuando confirmas que el servicio se ha hecho, y se te{' '}
                    <strong>devuelven</strong> si el intercambio se cancela o se rechaza.
                </li>
                <li>
                    En los talleres, parte de las horas puede ir al <Link href="/impact#fondo-comunitario">Fondo
                    Comunitario</Link>, como se explica al reservar.
                </li>
            </ul>

            <h2 id="conducta">2. Normas de la comunidad</h2>
            <ul>
                <li>Trata a los demás con respeto y cumple lo que acuerdas, o avisa con tiempo si no puedes.</li>
                <li>Publica solo servicios que sepas hacer y describe con honestidad lo que ofreces.</li>
                <li>
                    No está permitido ofrecer nada ilegal o peligroso, pedir dinero a cambio de un servicio ni usar la
                    plataforma para publicidad o spam.
                </li>
                <li>No compartas datos personales de otras personas sin su permiso.</li>
            </ul>

            <h2 id="moderacion">3. Moderación y disputas</h2>
            <p>
                Puedes denunciar cualquier anuncio. La moderación puede retirar contenidos que incumplan estas normas. Si
                un intercambio no sale bien, cualquiera de las partes puede abrir una disputa: las horas quedan
                reservadas hasta que la moderación decida si se pagan, se devuelven o se reparten.
            </p>

            <h2 id="responsabilidad">4. Responsabilidad</h2>
            <p>
                ChronoShare pone en contacto a las personas y lleva la cuenta de las horas, pero no presta los servicios ni
                garantiza su resultado. Es un proyecto académico que se ofrece tal cual, sin garantías de disponibilidad.
            </p>

            <h2 id="baja">5. Borrar tu cuenta</h2>
            <p>
                Puedes borrar tu cuenta cuando quieras desde <Link href="/profile#privacidad">Mi Perfil</Link>, una vez
                cerrados tus intercambios en curso. Las horas que te queden no se pueden recuperar ni traspasar. Qué datos
                se eliminan y cuáles se conservan anonimizados se explica en la{' '}
                <Link href="/privacy#conservacion">Política de Privacidad</Link>.
            </p>

            <h2 id="cambios">6. Cambios en estas condiciones</h2>
            <p>Si cambian, lo indicaremos en la plataforma con la nueva fecha de actualización.</p>
        </LegalPage>
    );
}
