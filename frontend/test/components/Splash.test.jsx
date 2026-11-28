// Splash de arranque (U35): una vez por arranque, dura lo que el bus tarda, cede al aviso del servidor dormido,
// y con «reducir movimiento» no hay animación ni fundido.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import Splash from '../../src/components/shared/Splash'
import {
  debeMostrarSplash, reiniciarSplash, DURACION_MIN_MS, DURACION_MIN_REDUCIDA_MS, DURACION_SALIDA_MS,
} from '../../src/utils/splash'
import { EVENTO_SERVIDOR } from '../../src/services/api'
import { fijarBarraEstadoClara } from '../../src/utils/tema'
import { readFileSync } from 'node:fs'

vi.mock('../../src/utils/tema', () => ({ fijarBarraEstadoClara: vi.fn() }))

const css = readFileSync(`${import.meta.dirname}/../../src/components/shared/Splash.css`, 'utf8')
const tokens = readFileSync(`${import.meta.dirname}/../../src/styles/tokens.css`, 'utf8')
const valorToken = (nombre) => tokens.match(new RegExp(`:root\\s*\\{[\\s\\S]*?--${nombre}:\\s*(#[0-9a-fA-F]{6})`))?.[1]
const valorSplash = (nombre) => css.match(new RegExp(`\\.splash\\s*\\{[\\s\\S]*?--${nombre}:\\s*(#[0-9a-fA-F]{6})`))?.[1]

function entorno({ reducido = false, standalone = false } = {}) {
  window.matchMedia = vi.fn((query) => ({
    matches: query.includes('prefers-reduced-motion') ? reducido : query.includes('display-mode') ? standalone : false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
}
const irA = (ruta) => window.history.pushState({}, '', ruta)
const avanzar = (ms) => act(() => { vi.advanceTimersByTime(ms) })
const servidor = (activo) => act(() => { window.dispatchEvent(new CustomEvent(EVENTO_SERVIDOR, { detail: { activo } })) })

beforeEach(() => {
  fijarBarraEstadoClara.mockClear()
  vi.useFakeTimers()
  reiniciarSplash()
  entorno()
  irA('/login')
})
afterEach(() => {
  vi.useRealTimers()
  irA('/')
})

describe('debeMostrarSplash', () => {
  it('en el navegador la landing (/feria) abre directo; la portada, las rutas internas, la app nativa y la PWA, con splash', () => {
    expect(debeMostrarSplash({ ruta: '/feria', nativa: false, standalone: false })).toBe(false)
    expect(debeMostrarSplash({ ruta: '/', nativa: false, standalone: false })).toBe(true)
    expect(debeMostrarSplash({ ruta: '/login', nativa: false, standalone: false })).toBe(true)
    expect(debeMostrarSplash({ ruta: '/feria', nativa: true, standalone: false })).toBe(true)
    expect(debeMostrarSplash({ ruta: '/feria', nativa: false, standalone: true })).toBe(true)
  })
})

describe('<Splash />', () => {
  it('se muestra al arrancar, anunciado como «Cargando UpcTrack», y cubre la interfaz', () => {
    render(<Splash />)
    const splash = screen.getByRole('status', { name: 'Cargando UpcTrack' })
    expect(splash).toHaveAttribute('data-fase', 'visible')
    expect(splash.querySelector('.splash-bus')).not.toBeNull() // el bus que recorre la ruta
    expect(splash.querySelector('.splash-parada')).not.toBeNull()
  })

  it('dura lo que el bus tarda en llegar, se desvanece y se retira', () => {
    render(<Splash />)
    avanzar(DURACION_MIN_MS - 1)
    expect(screen.getByRole('status')).toHaveAttribute('data-fase', 'visible')

    avanzar(1)
    expect(screen.getByRole('status')).toHaveAttribute('data-fase', 'saliendo') // fundido de salida

    avanzar(DURACION_SALIDA_MS)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('no se repite en el mismo arranque: un segundo montaje ya no lo muestra', () => {
    const { unmount } = render(<Splash />)
    avanzar(DURACION_MIN_MS + DURACION_SALIDA_MS)
    expect(screen.queryByRole('status')).toBeNull()
    unmount()

    render(<Splash />)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('en la landing del navegador no aparece', () => {
    irA('/feria')
    render(<Splash />)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('si el servidor está despertando se retira de inmediato para que el aviso «Despertando el servidor» tome el relevo', () => {
    render(<Splash />)
    avanzar(300) // aún no cumple su tiempo mínimo
    servidor(true)
    expect(screen.getByRole('status')).toHaveAttribute('data-fase', 'saliendo')
    avanzar(DURACION_SALIDA_MS)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('el fin del aviso del servidor («activo: false») no lo retira antes de tiempo', () => {
    render(<Splash />)
    servidor(false)
    expect(screen.getByRole('status')).toHaveAttribute('data-fase', 'visible')
  })

  it('con «reducir movimiento» dura menos y se retira en el acto, sin fundido', () => {
    entorno({ reducido: true })
    render(<Splash />)
    avanzar(DURACION_MIN_REDUCIDA_MS - 1)
    expect(screen.getByRole('status')).toHaveAttribute('data-fase', 'visible')
    avanzar(1)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('es siempre claro: con el tema oscuro usa solo la marca clara, no la variante para fondo oscuro', () => {
    document.body.dataset.tema = 'oscuro'
    try {
      render(<Splash />)
      const marcas = [...screen.getByRole('status').querySelectorAll('img')]
      expect(marcas).toHaveLength(1)
      expect(marcas[0].getAttribute('src')).toBe('/brand/upc-track-mark.png')
    } finally {
      delete document.body.dataset.tema
    }
  })

  it('mantiene la barra de estado clara mientras dura y la suelta al empezar el fundido', () => {
    render(<Splash />)
    expect(fijarBarraEstadoClara).toHaveBeenCalledWith(true)
    expect(fijarBarraEstadoClara).not.toHaveBeenCalledWith(false)

    avanzar(DURACION_MIN_MS)
    expect(fijarBarraEstadoClara).toHaveBeenCalledWith(false) // junto con el fundido de salida
    expect(fijarBarraEstadoClara).toHaveBeenCalledTimes(2) // fijar y soltar, sin repetir al terminar el fundido
    avanzar(DURACION_SALIDA_MS)
    expect(fijarBarraEstadoClara).toHaveBeenCalledTimes(2)
  })

  it('al desmontarse a medio camino suelta la barra de estado (no la deja clara para siempre)', () => {
    const { unmount } = render(<Splash />)
    avanzar(200)
    unmount()
    expect(fijarBarraEstadoClara).toHaveBeenLastCalledWith(false)
  })

  it('si no se muestra (landing en el navegador) no toca la barra de estado', () => {
    irA('/feria')
    render(<Splash />)
    expect(fijarBarraEstadoClara).not.toHaveBeenCalled()
  })

  it('en la PWA instalada (standalone) aparece aunque la ruta sea la de la landing', () => {
    entorno({ standalone: true })
    irA('/feria')
    render(<Splash />)
    expect(screen.getByRole('status')).toBeInTheDocument()
  })

  it('al desmontarse a medio camino no deja temporizadores que lo marquen como mostrado', () => {
    const { unmount } = render(<Splash />)
    avanzar(200)
    unmount()
    avanzar(5000)
    render(<Splash />)
    expect(screen.getByRole('status')).toBeInTheDocument() // no llegó a completarse: sigue sin contar como mostrado
  })
})

describe('Splash.css: papel claro fijo', () => {
  it('fija los tokens en claro con los mismos valores que :root, para que el tema oscuro no los cambie', () => {
    for (const nombre of ['papel', 'tinta', 'trazo', 'amarillo']) {
      const esperado = nombre === 'trazo' ? valorToken('tinta') : valorToken(nombre)
      expect(esperado, `${nombre} en :root`).toMatch(/^#[0-9a-fA-F]{6}$/) // que la regex realmente lea el token
      expect(valorSplash(nombre), nombre).toBe(esperado)
    }
    expect(css).toMatch(/color-scheme:\s*light/)
  })
})
