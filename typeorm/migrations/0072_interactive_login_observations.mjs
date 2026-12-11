const UP_STATEMENTS = [
  `
      CREATE TABLE [interactive_login_observations] (
        [id] uniqueidentifier NOT NULL,
        [phase] tinyint NOT NULL,
        [redirected_at] datetime2(3) NULL,
        [expires_at] datetime2(3) NOT NULL,
        [sample] nvarchar(512) NOT NULL,
        CONSTRAINT [pk_interactive_login_observations] PRIMARY KEY ([id]),
        CONSTRAINT [chk_interactive_login_observations_phase] CHECK ([phase] BETWEEN 0 AND 2)
      );
      CREATE INDEX [idx_interactive_login_observations_phase_expires_at]
        ON [interactive_login_observations] ([phase], [expires_at]);
    `,
  `
      IF DATABASE_PRINCIPAL_ID(N'kravhantering_runtime') IS NULL
        THROW 51022, 'Runtime permission role is missing.', 1;
      GRANT SELECT, INSERT, UPDATE, DELETE
        ON OBJECT::[dbo].[interactive_login_observations] TO [kravhantering_runtime];
    `,
]

const DOWN_STATEMENTS = ['DROP TABLE [interactive_login_observations];']

export class InteractiveLoginObservations1789689600000 {
  name = 'InteractiveLoginObservations1789689600000'

  async up(queryRunner) {
    for (const statement of UP_STATEMENTS) {
      await queryRunner.query(statement)
    }
  }

  async down(queryRunner) {
    for (const statement of DOWN_STATEMENTS) {
      await queryRunner.query(statement)
    }
  }
}

export default InteractiveLoginObservations1789689600000
