import bcrypt from 'bcryptjs';
import { loadConfig } from '../config/env.js';
import { createDatabase } from '../db/sequelize.js';
import { initModels } from '../models/index.js';
import { normalizeEmail } from '../services/validators.js';

async function main() {
  const config = loadConfig();
  const name = (process.env.ADMIN_NAME || '').trim();
  const email = normalizeEmail(process.env.ADMIN_EMAIL);
  const password = process.env.ADMIN_PASSWORD || '';

  if (!name || name.length > 120) {
    throw new Error('Set ADMIN_NAME (1 to 120 characters) before running admin:provision.');
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw new Error('Set a valid ADMIN_EMAIL before running admin:provision.');
  }
  if (password.length < 12 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('ADMIN_PASSWORD must be 12 to 72 UTF-8 bytes.');
  }

  const db = createDatabase(config);
  const { Customer } = initModels(db.sequelize);

  try {
    await db.sequelize.authenticate();
    const existing = await Customer.scope('public').findOne({ where: { email } });
    if (existing) {
      throw new Error(`An account with email "${email}" already exists (role: ${existing.role}). Refusing to overwrite.`);
    }

    const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
    const admin = await Customer.create({
      name,
      email,
      password: passwordHash,
      role: 'admin',
    });
    console.log(`Provisioned administrator account #${admin.id} (${admin.email}).`);
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error('[admin:provision] Failed:', err.message);
  process.exit(1);
});

