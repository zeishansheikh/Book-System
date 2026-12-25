import { loadConfig } from '../config/env.js';
import { createDatabase } from '../db/sequelize.js';
import { createMigrator } from '../db/migrator.js';

const action = process.argv[2] || 'up';

async function main() {
  const config = loadConfig();
  const db = createDatabase(config);
  const migrator = createMigrator(db.sequelize);

  try {
    await db.sequelize.authenticate();
    if (action === 'up') {
      const migrations = await migrator.up();
      console.log(
        migrations.length
          ? `Applied ${migrations.length} migration(s): ${migrations.map((m) => m.name).join(', ')}`
          : 'No pending migrations.'
      );
    } else if (action === 'down') {
      const migrations = await migrator.down();
      console.log(
        migrations.length
          ? `Rolled back ${migrations.length} migration(s): ${migrations.map((m) => m.name).join(', ')}`
          : 'No migrations to roll back.'
      );
    } else if (action === 'status') {
      const executed = await migrator.executed();
      const pending = await migrator.pending();
      console.log('Executed:', executed.map((m) => m.name).join(', ') || '(none)');
      console.log('Pending:', pending.map((m) => m.name).join(', ') || '(none)');
    } else {
      throw new Error(`Unknown migration action "${action}". Use up, down, or status.`);
    }
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error('[migrate] Failed:', err.message);
  process.exit(1);
});

