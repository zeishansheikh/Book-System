import { Op } from 'sequelize';
import { AppError } from '../middleware/errorHandler.js';
import { toPublicBook } from '../models/Book.js';
import { escapeLike } from './validators.js';

function getOrderClause(sort, sequelize) {
  switch (sort) {
    case 'price-asc':
      return [['price', 'ASC'], ['id', 'ASC']];
    case 'price-desc':
      return [['price', 'DESC'], ['id', 'ASC']];
    case 'title':
      return [[sequelize.fn('LOWER', sequelize.col('title')), 'ASC'], ['id', 'ASC']];
    case 'popular':
    default:
      return [['popularity', 'DESC'], ['id', 'ASC']];
  }
}

export function createBookService({ sequelize, Book }) {
  async function listBooks({ title = '', category = '', availability = '', sort = 'popular', page = 1, limit = 12 } = {}) {
    const where = {};

    if (category) {
      where.category = category;
    }
    if (availability === 'in-stock') {
      where.stock = { [Op.gt]: 0 };
    } else if (availability === 'out-of-stock') {
      where.stock = 0;
    }
    if (title) {
      const pattern = `%${escapeLike(title)}%`;
      where[Op.or] = [
        { title: { [Op.iLike]: pattern } },
        { author: { [Op.iLike]: pattern } },
      ];
    }

    const offset = (page - 1) * limit;
    const { rows, count } = await Book.findAndCountAll({
      where,
      order: getOrderClause(sort, sequelize),
      limit,
      offset,
    });

    return {
      items: rows.map(toPublicBook),
      total: count,
      page,
      limit,
    };
  }

  async function listAvailableBooks() {
    const rows = await Book.findAll({
      where: { stock: { [Op.gt]: 0 } },
      order: [['popularity', 'DESC'], ['id', 'ASC']],
    });
    return rows.map(toPublicBook);
  }

  async function searchByCategory(category) {
    const rows = await Book.findAll({
      where: { category },
      order: [['popularity', 'DESC'], ['id', 'ASC']],
    });
    return rows.map(toPublicBook);
  }

  async function getBookById(id) {
    const book = await Book.findByPk(id);
    if (!book) {
      throw new AppError(404, 'BOOK_NOT_FOUND', 'This book could not be found.');
    }
    return toPublicBook(book);
  }

  async function createBook(data) {
    const book = await Book.create({
      title: data.title,
      author: data.author,
      category: data.category,
      price: data.price,
      stock: data.stock,
      cover: data.cover || '/covers/fallback.svg',
      synopsis: data.synopsis || 'A new discovery, handpicked for your next chapter.',
      popularity: data.popularity ?? 101,
      version: 1,
    });
    return toPublicBook(book);
  }

  async function updateBook(id, { data, version, expectedUpdatedAt }) {
    return sequelize.transaction(async (transaction) => {
      const book = await Book.findByPk(id, {
        lock: transaction.LOCK.UPDATE,
        transaction,
      });
      if (!book) {
        throw new AppError(404, 'BOOK_NOT_FOUND', 'This book could not be found.');
      }

      if (version !== undefined && book.version !== version) {
        throw new AppError(
          409,
          'BOOK_CONFLICT',
          'This book was updated or ordered since you opened it. Please reload and review before saving.',
          { details: { currentBook: toPublicBook(book) } }
        );
      }
      if (
        expectedUpdatedAt !== undefined &&
        Math.abs(new Date(book.updatedAt).getTime() - expectedUpdatedAt.getTime()) > 1
      ) {
        throw new AppError(
          409,
          'BOOK_CONFLICT',
          'This book was updated or ordered since you opened it. Please reload and review before saving.',
          { details: { currentBook: toPublicBook(book) } }
        );
      }

      const updates = { ...data, version: book.version + 1 };
      await book.update(updates, { transaction });
      await book.reload({ transaction });
      return toPublicBook(book);
    });
  }

  async function removeBook(id, { version } = {}) {
    return sequelize.transaction(async (transaction) => {
      const book = await Book.findByPk(id, {
        lock: transaction.LOCK.UPDATE,
        transaction,
      });
      if (!book) {
        throw new AppError(404, 'BOOK_NOT_FOUND', 'This book could not be found.');
      }
      if (version !== undefined && book.version !== version) {
        throw new AppError(
          409,
          'BOOK_CONFLICT',
          'This book changed since you opened it. Please reload and try again.'
        );
      }
      await book.update({ version: book.version + 1 }, { transaction });
      await book.destroy({ transaction });
      return { id: book.id };
    });
  }

  return {
    listBooks,
    listAvailableBooks,
    searchByCategory,
    getBookById,
    createBook,
    updateBook,
    removeBook,
  };
}
