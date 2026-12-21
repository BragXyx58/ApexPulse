import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ferrari } from '../../test/data'
import type { OverviewData } from '../../types/api'
import GridCard from './GridCard'

const line = (index: number, grid: number | null, position: number | null, positionText = String(position)) => ({
  driver: {
    id: `driver-${index}`,
    code: `D${String(index).padStart(2, '0')}`,
    number: index,
    first_name: 'Driver',
    last_name: String(index),
    headshot_url: '',
  },
  constructor: ferrari,
  grid,
  position,
  position_text: positionText,
  gained: grid && position ? grid - position : null,
})

const overview = {
  start_finish: [
    ...Array.from({ length: 18 }, (_, index) => line(index + 1, 18 - index, index + 1)),
    line(19, null, 19),
    line(20, 3, null, 'R'),
    line(21, 7, null, 'D'),
  ],
} as OverviewData

describe('Grid to finish', () => {
  it('lists every driver, retirements included', () => {
    render(<GridCard overview={overview} />)

    const rows = screen.getAllByRole('listitem')
    expect(rows).toHaveLength(21)
    expect(rows[0]).toHaveTextContent('D01P18 to P1+17')
    expect(rows[17]).toHaveTextContent('D18P1 to P18-17')
    expect(within(rows[18]).getByText('Pit lane', { exact: false })).toBeInTheDocument()
    expect(rows[18]).toHaveTextContent('–')
    expect(rows[19]).toHaveTextContent('D20P3 to NC–')
    expect(rows[20]).toHaveTextContent('D21P7 to DQ–')
  })
})
