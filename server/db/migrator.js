import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SequelizeStorage, Umzug } from 'umzug';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.join(__dirname, 'migrations');

export function createMigrator(sequelize) {
  return new Umzug({
    migrations: {
      glob: ['*.js', { cwd: migrationsDir }],
      resolve: ({ name, path: filepath, context }) => {
        const load = () => import(pathToFileURL(filepath).href);
        return {
          name,
          up: async () => {
            const mod = await load();
            return mod.up({ context, sequelize });
          },
          down: async () => {
            const mod = await load();
            return mod.down({ context, sequelize });
          },
        };
      },
    },
    context: sequelize.getQueryInterface(),
    storage: new SequelizeStorage({ sequelize }),
    logger: undefined,
  });
}

