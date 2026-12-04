// «Ver bus» abre el mapa en la ruta del bus elegido, no en la primera ruta activa. (Issue U12)
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, waitFor, act, fireEvent } from '@testing-library/react'
import { backend, socketFalso } from '../helpers/mundoFalso'
import { abrirApp, estudiante } from '../helpers/abrirApp'
import { distanciaKm } from '../../src/utils/calcularETA'

vi.mock('../../src/services/api', async () => (await import('../helpers/mundoFalso.js')).moduloApiFalso)
vi.mock('../../src/services/socket', async () => (await import('../helpers/mundoFalso.js')).moduloSocketFalso)
// Leaflet no corre en jsdom: se simula solo el mapa; la lógica de la página es la real
vi.mock('react-leaflet', () => {
  const Nada = () => null
  return {
    MapContainer: ({ children }) => <div data-testid="mapa">{children}</div>,
    TileLayer: Nada, Marker: Nada, CircleMarker: Nada, Tooltip: Nada,
    // El orden en el DOM es el orden de dibujo: en el SVG de Leaflet lo último queda encima
    Polyline: ({ className }) => <i data-testid="trazo" data-clase={className} />,
    ZoomControl: Nada, AttributionControl: Nada,
    useMap: () => ({ on: vi.fn(), off: vi.fn(), fitBounds: vi.fn(), panInside: vi.fn(), setView: vi.fn(), flyTo: vi.fn(), getZoom: () => 15, invalidateSize: vi.fn() }),
    useMapEvents: () => null,
  }
})

beforeEach(() => {
  backend.reset()
  socketFalso.reset()
  backend.respuestas['GET /api/buses/activos'] = {
    buses: [
      { id_bus: 1, nombre: 'Bus 1', id_ruta: 1, nombre_ruta: 'Centro - UPC', estado: 'en_recorrido', lat: 8.31, lng: -73.61, edad_segundos: 2 },
      { id_bus: 2, nombre: 'Bus 2', id_ruta: 2, nombre_ruta: 'Norte - UPC', estado: 'en_recorrido', lat: 8.32, lng: -73.62, edad_segundos: 2 },
    ],
  }
  backend.respuestas['GET /api/rutas'] = {
    rutas: [{ id_ruta: 1, nombre: 'Centro - UPC', activa: 1 }, { id_ruta: 2, nombre: 'Norte - UPC', activa: 1 }],
  }
  backend.respuestas['GET /api/paradas?ruta_id=1'] = { paradas: [{ id_parada: 1, nombre: 'Parque', lat: 8.31, lng: -73.61, orden: 1 }] }
  backend.respuestas['GET /api/paradas?ruta_id=2'] = { paradas: [{ id_parada: 2, nombre: 'Terminal', lat: 8.32, lng: -73.62, orden: 1 }] }
  backend.respuestas['GET /api/notificaciones'] = { notificaciones: [] }
})

const rutasPedidas = () => backend.llamadas.filter(l => l.metodo === 'GET' && l.url.startsWith('/api/paradas?ruta_id=')).map(l => l.url)

describe('Mapa: ?bus=ID', () => {
  it('un bus de la segunda ruta abre la segunda ruta', async () => {
    abrirApp('/mapa?bus=2', estudiante)
    await waitFor(() => expect(rutasPedidas()).toContain('/api/paradas?ruta_id=2'))
    expect(rutasPedidas()).not.toContain('/api/paradas?ruta_id=1')
  })

  it('un bus de la primera ruta abre la primera', async () => {
    abrirApp('/mapa?bus=1', estudiante)
    await waitFor(() => expect(rutasPedidas()).toContain('/api/paradas?ruta_id=1'))
    expect(rutasPedidas()).not.toContain('/api/paradas?ruta_id=2')
  })

  it('un bus que ya no está activo cae en la ruta por defecto, sin error', async () => {
    abrirApp('/mapa?bus=99', estudiante)
    await waitFor(() => expect(rutasPedidas()).toContain('/api/paradas?ruta_id=1'))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('?ruta manda sobre ?bus', async () => {
    abrirApp('/mapa?ruta=1&bus=2', estudiante)
    await waitFor(() => expect(rutasPedidas()).toContain('/api/paradas?ruta_id=1'))
    expect(rutasPedidas()).not.toContain('/api/paradas?ruta_id=2')
  })
})

describe('Mapa: ETA del bus elegido con su velocidad reciente (U24)', () => {
  // Bus a ~5 km de su próxima (única) parada
  const LEJOS = { lat: 8.31, lng: -73.572 }
  const PARADA = { lat: 8.31, lng: -73.617 }
  const km = distanciaKm(LEJOS.lat, LEJOS.lng, PARADA.lat, PARADA.lng)

  it('una velocidad nueva por socket actualiza el ETA y la nota de la hoja del bus', async () => {
    backend.respuestas['GET /api/buses/activos'] = {
      buses: [{ id_bus: 1, nombre: 'Bus 1', id_ruta: 1, nombre_ruta: 'Centro - UPC', estado: 'en_recorrido', ...LEJOS, edad_segundos: 1 }],
    }
    backend.respuestas['GET /api/paradas?ruta_id=1'] = { paradas: [{ id_parada: 1, nombre: 'Parque', ...PARADA, orden: 1 }] }
    abrirApp('/mapa?bus=1', estudiante)

    // Sin velocidad medida: 25 km/h y nota de línea recta
    expect(await screen.findByText('Tiempo estimado por distancia en línea recta.')).toBeInTheDocument()
    const a25 = Math.round((km / 25) * 60)
    const a40 = Math.round((km / 40) * 60)
    expect(a40).toBeLessThan(a25)
    expect(await screen.findByText(new RegExp(`: ${a25} minutos`))).toBeInTheDocument()

    // Llega una posición con velocidad reciente de 40 km/h
    act(() => socketFalso.desdeServidor('bus:location', { id_bus: 1, ...LEJOS, velocidad_kmh: 40 }))
    expect(await screen.findByText(new RegExp(`: ${a40} minutos`))).toBeInTheDocument()
    expect(screen.getByText(/velocidad actual del bus/)).toBeInTheDocument()
  })
})

describe('Mapa: «Todas» las rutas (RF9, #174)', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('dibuja todos los halos antes que las líneas, para que una ruta no tape a otra donde comparten calle', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('sin OSRM'))) // línea recta entre paradas
    const paradas = (id) => ({ paradas: [
      { id_parada: id * 10, nombre: `A${id}`, lat: 8.31, lng: -73.61, orden: 1 },
      { id_parada: id * 10 + 1, nombre: `B${id}`, lat: 8.32, lng: -73.62, orden: 2 },
    ] })
    backend.respuestas['GET /api/paradas?ruta_id=1'] = paradas(1)
    backend.respuestas['GET /api/paradas?ruta_id=2'] = paradas(2)
    abrirApp('/mapa', estudiante)

    fireEvent.click(await screen.findByRole('button', { name: /^Todas/ }))

    await waitFor(() => expect(screen.getAllByTestId('trazo')).toHaveLength(4))
    const clases = screen.getAllByTestId('trazo').map((e) => e.dataset.clase)
    expect(clases).toEqual(['ruta-casing', 'ruta-casing', 'ruta-verde', 'ruta-tinta'])
  })
})
