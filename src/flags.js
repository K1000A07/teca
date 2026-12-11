// Funciones ya programadas. Para prender o apagar una: cambiar y subir.
// BIO: descripción del perfil. Antes de prenderla hay que correr supabase/27_bio.sql.
export const BIO_ON = false
// CONTEO: libros, pelis y series en el perfil de otras personas (se ve siendo amigo o no). Requiere supabase/28_conteo.sql.
export const CONTEO_ON = true
// BUSCADOR_MODE: 'off' | 'yo' (solo k1000a para pruebas) | 'todos' (toda la app). Requiere supabase/58_buscador.sql.
export const BUSCADOR_MODE = 'yo'
export const buscadorActivo = (profile) =>
  BUSCADOR_MODE === 'todos' || (BUSCADOR_MODE === 'yo' && profile?.username === 'k1000a')
