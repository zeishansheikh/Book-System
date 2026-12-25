import bcrypt from 'bcryptjs';
import { AppError } from '../middleware/errorHandler.js';
import { toPublicCustomer } from '../models/Customer.js';

// Precomputed dummy hash to keep login timing consistent when email is unknown.
const DUMMY_HASH_PROMISE = bcrypt.hash('folio-timing-normalization-placeholder', 10);

export function createAuthService({ Customer, bcryptRounds }) {
  async function register({ name, email, password }) {
    const existing = await Customer.scope('public').findOne({ where: { email } });
    if (existing) {
      throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists.', {
        fields: { email: 'An account with this email already exists.' },
      });
    }

    const passwordHash = await bcrypt.hash(password, bcryptRounds);
    let customer;
    try {
      customer = await Customer.create({
        name,
        email,
        password: passwordHash,
        role: 'customer',
      });
    } catch (err) {
      if (err.name === 'SequelizeUniqueConstraintError') {
        throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists.', {
          fields: { email: 'An account with this email already exists.' },
        });
      }
      throw err;
    }

    return toPublicCustomer(customer);
  }

  async function login({ email, password }) {
    const customer = await Customer.scope('withPassword').findOne({ where: { email } });
    const tooLong = Buffer.byteLength(password, 'utf8') > 72;

    if (!customer || tooLong) {
      const dummy = await DUMMY_HASH_PROMISE;
      await bcrypt.compare(password.slice(0, 72), dummy);
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
    }

    const valid = await bcrypt.compare(password, customer.password);
    if (!valid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
    }

    return toPublicCustomer(customer);
  }

  return { register, login };
}

