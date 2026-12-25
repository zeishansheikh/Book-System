import { loadConfig } from '../config/env.js';
import { createDatabase } from '../db/sequelize.js';
import { initModels } from '../models/index.js';
import { SEED_BOOKS } from '../db/catalogData.js';

export async function resetSequence(sequelize, tableName, minValue = 1, transaction) {
  await sequelize.query(
    `SELECT setval(
       pg_get_serial_sequence('${tableName}', 'id'),
       GREATEST((SELECT COALESCE(MAX("id"), 1) FROM "${tableName}"), :minValue),
       true
     );`,
    { replacements: { minValue }, transaction }
  );
}

export async function seedCatalogBooks({ sequelize, Book }) {
  let inserted = 0;
  await sequelize.transaction(async (transaction) => {
    for (const book of SEED_BOOKS) {
      const [, created] = await Book.findOrCreate({
        where: { id: book.id },
        defaults: { ...book },
        paranoid: false,
        transaction,
      });
      if (created) inserted += 1;
    }
    await resetSequence(sequelize, 'books', SEED_BOOKS.length, transaction);
  });
  return inserted;
}

const isDirectRun = process.argv[1]?.endsWith('seedCatalog.js');
if (isDirectRun) {
  const config = loadConfig();
  const db = createDatabase(config);
  const models = initModels(db.sequelize);

  seedCatalogBooks({ sequelize: db.sequelize, Book: models.Book })
    .then((count) => {
      console.log(`Catalog seed complete. Added ${count} missing book(s); existing books preserved.`);
    })
    .catch((err) => {
      console.error('[seed:catalog] Failed:', err.message);
      process.exitCode = 1;
    })
    .finally(() => db.close());
}

