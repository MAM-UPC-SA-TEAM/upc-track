// La portada es la aplicación: la landing de la feria ya no es la página principal, vive en /feria. (Issue #179)
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { backend } from '../helpers/mundoFalso'
import { abrirApp, estudiante, conductor, admin } from '../helpers/abrirApp'

vi.mock('../../src/services/api', async () => (await import('../helpers/mundoFalso.js')).moduloApiFalso)
vi.mock('../../src/services/socket', async () => (await import('../helpers/mundoFalso.js')).moduloSocketFalso)
vi.mock('../../src/features/landing/LandingPage', () => ({ default: () => <h1>Landing de la feria</h1> }))

beforeEach(() => {
  backend.reset()
})

const ruta = () => window.location.pathname

describe('Portada (/)', () => {
  it('sin sesión lleva al login, no a la landing', async () => {
    abrirApp('/')
    expect(await screen.findByRole('button', { name: 'Entrar' })).toBeInTheDocument()
    expect(ruta()).toBe('/login')
    expect(screen.queryByText('Landing de la feria')).toBeNull()
  })

  it.each([
    ['estudiante', estudiante, '/inicio'],
    ['conductor', conductor, '/conductor'],
    ['admin', admin, '/admin'],
  ])('con sesión de %s lleva a su inicio', async (_rol, usuario, destino) => {
    abrirApp('/', usuario)
    await waitFor(() => expect(ruta()).toBe(destino))
  })

  it('la landing de la feria sigue disponible en /feria', async () => {
    abrirApp('/feria')
    expect(await screen.findByRole('heading', { name: 'Landing de la feria' })).toBeInTheDocument()
    expect(ruta()).toBe('/feria')
  })
})
