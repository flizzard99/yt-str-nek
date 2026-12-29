/**
 * Límites de la botonera. Están en su propio archivo, sin dependencias de
 * servidor, para que también los pueda usar el navegador.
 *
 * El tamaño máximo viene de Vercel: rechaza las peticiones de más de ~4,5 MB,
 * así que el archivo tiene que caber en la subida con holgura.
 */
export const SOUND_MAX_BYTES = 4 * 1000 * 1000

/** Nombre máximo de un clip, en caracteres. */
export const SOUND_NAME_MAX = 60
