import type { Metadata } from 'next';
import LegalPage from '@/components/LegalPage';

export const metadata: Metadata = {
    title: 'Política de Cookies · ChronoShare',
    description: 'ChronoShare solo usa las cookies técnicas imprescindibles para mantener tu sesión.',
};

/**
 * Política de Cookies (Hito 6.4). Solo hay cookies técnicas de sesión, exentas
 * de consentimiento (art. 22.2 LSSI-CE y guía de la AEPD): no hace falta banner.
 */
export default function CookiesPage() {
    return (
        <LegalPage
            title="Política de Cookies"
            current="/cookies"
            intro={
                <p>
                    ChronoShare <strong>solo usa cookies técnicas</strong>, imprescindibles para que puedas iniciar sesión.
                    No usamos cookies de análisis, de publicidad ni de terceros, y por eso no verás un aviso de cookies.
                </p>
            }
        >
            <h2 id="que-son">1. Qué es una cookie</h2>
            <p>
                Un pequeño archivo que la web guarda en tu navegador para recordar algo entre una página y la siguiente;
                en nuestro caso, que has iniciado sesión.
            </p>

            <h2 id="cuales">2. Cookies que usamos</h2>
            <table>
                <thead>
                    <tr>
                        <th scope="col">Nombre</th>
                        <th scope="col">Para qué sirve</th>
                        <th scope="col">Duración</th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td>
                            <code>sb-…-auth-token</code>
                        </td>
                        <td>Mantener tu sesión iniciada de forma segura. Solo existe si entras con tu cuenta.</td>
                        <td>Hasta que cierras sesión o caduca</td>
                    </tr>
                </tbody>
            </table>

            <h2 id="almacenamiento-local">3. Almacenamiento en tu navegador</h2>
            <p>
                Solo si tú lo pides, guardamos un dato en el almacenamiento local de tu navegador (no es una cookie: no
                se envía a ningún servidor):
            </p>
            <table>
                <thead>
                    <tr>
                        <th scope="col">Nombre</th>
                        <th scope="col">Para qué sirve</th>
                        <th scope="col">Duración</th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td>
                            <code>chronoshare_last_email</code>
                        </td>
                        <td>
                            Rellenar tu correo al entrar. Solo se guarda si marcas «Recordar mi correo en este
                            dispositivo» (viene desmarcada). Nunca guardamos tu contraseña.
                        </td>
                        <td>Hasta que desmarcas la casilla al entrar o borras tu cuenta</td>
                    </tr>
                </tbody>
            </table>

            <h2 id="exentas">4. Por qué no pedimos consentimiento</h2>
            <p>
                Las cookies estrictamente necesarias para prestar un servicio que has pedido están exentas de
                consentimiento según el artículo 22.2 de la LSSI-CE y la guía sobre cookies de la Agencia Española de
                Protección de Datos. El correo recordado lo guardas tú al marcar la casilla. Si en el futuro añadimos
                otras cookies, te pediremos permiso antes.
            </p>

            <h2 id="borrar">5. Cómo eliminarlas</h2>
            <p>
                Al cerrar sesión la cookie deja de ser válida. También puedes borrar la cookie y el correo recordado
                desde la configuración de tu navegador; en ese caso tendrás que volver a iniciar sesión.
            </p>
        </LegalPage>
    );
}
