import { EntitySchema } from 'typeorm'

export interface InteractiveLoginObservationEntity {
  expiresAt: Date
  id: string
  phase: number
  redirectedAt: Date | null
  sample: string
}

export const interactiveLoginObservationEntity =
  new EntitySchema<InteractiveLoginObservationEntity>({
    name: 'InteractiveLoginObservation',
    tableName: 'interactive_login_observations',
    columns: {
      id: { name: 'id', type: 'uniqueidentifier', primary: true },
      phase: { name: 'phase', type: 'tinyint' },
      expiresAt: { name: 'expires_at', type: 'datetime2', precision: 3 },
      redirectedAt: {
        name: 'redirected_at',
        type: 'datetime2',
        precision: 3,
        nullable: true,
      },
      sample: { name: 'sample', type: 'nvarchar', length: 512 },
    },
    indices: [
      {
        name: 'idx_interactive_login_observations_phase_expires_at',
        columns: ['phase', 'expiresAt'],
      },
    ],
    checks: [
      {
        name: 'chk_interactive_login_observations_phase',
        expression: '[phase] BETWEEN 0 AND 2',
      },
    ],
  })
