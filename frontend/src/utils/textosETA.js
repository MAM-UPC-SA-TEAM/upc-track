// Qué se dice en pantalla sobre cómo se estima la llegada (una sola fuente para Inicio, Mapa y Buses).
// Para la lectura en voz alta: «<1 minuto», «1 minuto», «2 minutos»
export const unidadMinutos = cifra => (cifra === '1' || cifra === '<1' ? 'minuto' : 'minutos')
export const NOTA_ETA = 'Tiempo estimado por distancia en línea recta.'
export const NOTA_ETA_VELOCIDAD = 'Estimado por distancia en línea recta y la velocidad actual del bus.'
