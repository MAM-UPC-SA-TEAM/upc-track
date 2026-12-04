// La frase que oye el lector de pantalla concuerda en número («1 minuto», no «1 minutos»). (Issue Q02)
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { faBus } from '@fortawesome/free-solid-svg-icons'
import TalonMapa from '../../src/components/mapa/TalonMapa'
import TalonETA from '../../src/components/inicio/TalonETA'

const casos = [[0, '<1 minuto.'], [1, '1 minuto.'], [2, '2 minutos.'], [45, '30+ minutos.']]

describe('Lectura del talón: minutos', () => {
  it.each(casos)('en el mapa, con %i se lee «%s»', (minutos, texto) => {
    render(<TalonMapa icono={faBus} titulo="Bus 1" minutos={minutos} fase="vivo" />)
    expect(screen.getByRole('status')).toHaveTextContent(`Bus 1: ${texto} Dato validado.`)
  })

  it.each(casos)('en Inicio, con %i se lee «%s»', (minutos, texto) => {
    render(<TalonETA fase="vivo" parada={{ id_parada: 1, nombre: 'Parque' }} paradas={[]} minutos={minutos} />)
    expect(screen.getByRole('status')).toHaveTextContent(`Tu bus llega a Parque en ${texto} Dato validado.`)
  })
})
