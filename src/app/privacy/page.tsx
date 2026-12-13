import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPage from '@/components/LegalPage';

export const metadata: Metadata = {
    title: 'Política de Privacidad · ChronoShare',
    description: 'Qué datos trata ChronoShare, para qué, durante cuánto tiempo y cómo ejercer tus derechos.',
};

/**
 * Política de Privacidad (Hito 6.4). Información del art. 13 del RGPD y de la
 * LOPDGDD en lenguaje llano. El responsable es genérico hasta la puesta en
 * producción (decisión del proyecto).
 */
export default function PrivacyPage() {
    return (
        <LegalPage
            title="Política de Privacidad"
            current="/privacy"
            intro={
                <p>
                    Te contamos qué datos tratamos, para qué y cómo puedes decidir sobre ellos. Lo esencial: solo pedimos
                    lo necesario para que funcione el banco de tiempo, no vendemos datos y puedes{' '}
                    <strong>descargarlos o borrar tu cuenta</strong> cuando quieras desde{' '}
                    <Link href="/profile#privacidad">tu perfil</Link>.
                </p>
            }
        >
            <h2 id="responsable">1. Responsable del tratamiento</h2>
            <p>
                ChronoShare es un <strong>proyecto académico</strong> (Trabajo Fin de Máster) sin actividad comercial ni
                ánimo de lucro. Antes de su puesta en producción se publicarán aquí la identidad del responsable y un
                canal de contacto para cuestiones de privacidad.
            </p>

            <h2 id="datos">2. Qué datos tratamos</h2>
            <ul>
                <li>
                    <strong>Cuenta:</strong> nombre y correo electrónico. La contraseña la gestiona nuestro proveedor de
                    autenticación cifrada; nosotros no la vemos. Si entras con Google, recibimos tu nombre y tu correo.
                </li>
                <li>
                    <strong>Perfil (opcional):</strong> biografía, universidad, centro o comunidad.
                </li>
                <li>
                    <strong>Actividad:</strong> servicios, peticiones de ayuda y talleres que publicas; intercambios,
                    mensajes del chat, reseñas y movimientos de horas.
                </li>
                <li>
                    <strong>Telegram (opcional):</strong> si conectas los avisos por Telegram, guardamos solo el
                    identificador del chat con nuestro bot y tus preferencias (avisos, resumen semanal y horas de
                    silencio). <strong>Nunca</strong> tu número de teléfono. Puedes desconectarlo cuando quieras desde
                    tu perfil o escribiendo <code>/stop</code> al bot; al hacerlo borramos ese identificador.
                </li>
                <li>
                    <strong>Técnicos:</strong> la cookie de sesión necesaria para mantenerte conectado (ver{' '}
                    <Link href="/cookies">Política de Cookies</Link>).
                </li>
            </ul>
            <p>No pedimos teléfono, dirección, documento de identidad ni datos de pago.</p>

            <h2 id="finalidades">3. Para qué los usamos y con qué base legal</h2>
            <table>
                <thead>
                    <tr>
                        <th scope="col">Finalidad</th>
                        <th scope="col">Base jurídica (RGPD)</th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td>Crear tu cuenta y gestionar los intercambios, las horas y los talleres</td>
                        <td>Ejecución del servicio que solicitas (art. 6.1.b)</td>
                    </tr>
                    <tr>
                        <td>Mostrar tu perfil público y tu reputación a la comunidad</td>
                        <td>Ejecución del servicio (art. 6.1.b)</td>
                    </tr>
                    <tr>
                        <td>Moderar contenidos, resolver disputas y mantener la integridad del libro de horas</td>
                        <td>Interés legítimo en una comunidad segura y unas cuentas correctas (art. 6.1.f)</td>
                    </tr>
                    <tr>
                        <td>Asistente de redacción y resumen de opiniones con inteligencia artificial</td>
                        <td>Ejecución del servicio; el asistente solo se usa si lo pides (art. 6.1.b)</td>
                    </tr>
                    <tr>
                        <td>Estadísticas de impacto de la comunidad</td>
                        <td>Interés legítimo; solo se publican cifras agregadas (art. 6.1.f)</td>
                    </tr>
                </tbody>
            </table>
            <p>
                Al registrarte aceptas esta política y las <Link href="/terms">Condiciones de Uso</Link>; guardamos la
                fecha de esa aceptación.
            </p>

            <h2 id="quien-ve">4. Quién ve tus datos</h2>
            <ul>
                <li>
                    <strong>Cualquier visitante:</strong> tu nombre, biografía, universidad o comunidad, valoración,
                    insignias y lo que publicas. Tu correo <strong>no</strong> se muestra.
                </li>
                <li>
                    <strong>Quien tenga el código de uno de tus certificados:</strong> si emites un Pasaporte de
                    Competencias, la página de verificación muestra con ese código tu nombre, tu afiliación y las cifras
                    del certificado. Solo tú decides a quién se lo das, y la página no aparece en los buscadores.
                </li>
                <li>
                    <strong>La otra persona de un intercambio:</strong> además, los mensajes de ese intercambio.
                </li>
                <li>
                    <strong>La moderación:</strong> el contenido denunciado y, si se abre una disputa, la información del
                    intercambio necesaria para resolverla.
                </li>
                <li>
                    <strong>Proveedores técnicos</strong> que tratan datos por nuestra cuenta: la plataforma de base de
                    datos y autenticación, el alojamiento web y, solo para las funciones de inteligencia artificial y el
                    acceso con Google, Google. Si conectas Telegram, el texto de tus avisos pasa por Telegram para
                    llegarte. No cedemos datos a terceros para publicidad.
                </li>
            </ul>

            <h2 id="conservacion">5. Cuánto tiempo los conservamos</h2>
            <p>
                Mientras tu cuenta esté activa. Si la borras, <strong>eliminamos o anonimizamos</strong> todos tus datos
                personales: nombre, correo, biografía, afiliación, notificaciones, certificados emitidos y el texto de
                tus mensajes. Solo quedan,
                sin nada que te identifique, los movimientos de horas y los intercambios (son la contabilidad común del
                banco de tiempo y afectan al saldo de otras personas) y las reseñas que escribiste, que forman parte de la
                reputación de quien las recibió y aparecerán como de «Usuario eliminado».
            </p>

            <h2 id="derechos">6. Tus derechos</h2>
            <p>
                Puedes ejercer los derechos de acceso, rectificación, supresión, oposición, limitación del tratamiento y
                portabilidad. Los principales los tienes a un clic:
            </p>
            <ul>
                <li>
                    <strong>Rectificar:</strong> edita tus datos en <Link href="/profile">Mi Perfil</Link>.
                </li>
                <li>
                    <strong>Acceso y portabilidad:</strong> «Descargar mis datos» en{' '}
                    <Link href="/profile#privacidad">Mi Perfil</Link> te entrega un archivo JSON con toda tu información.
                </li>
                <li>
                    <strong>Supresión:</strong> «Borrar mi cuenta» en el mismo apartado.
                </li>
            </ul>
            <p>
                Si consideras que no hemos tratado bien tus datos, puedes reclamar ante la Agencia Española de Protección
                de Datos (<a href="https://www.aepd.es" rel="noopener noreferrer">www.aepd.es</a>).
            </p>

            <h2 id="edad">7. Edad mínima</h2>
            <p>Para registrarte debes tener al menos 14 años, como exige la normativa española (art. 7 LOPDGDD).</p>
        </LegalPage>
    );
}
