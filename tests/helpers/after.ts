/** Tareas que la aplicación deja para después de la respuesta con after() de Next.js */
export const afterCallbacks: (() => unknown)[] = [];

export async function runAfterCallbacks(): Promise<void> {
    while (afterCallbacks.length) await afterCallbacks.shift()!();
}
