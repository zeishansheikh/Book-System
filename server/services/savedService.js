import { AppError } from '../middleware/errorHandler.js';

export function createSavedService({ SavedBook, Book }) {
  async function getSavedIds(customerId) {
    const rows = await SavedBook.findAll({
      where: { customerId },
      attributes: ['bookId', 'createdAt'],
      order: [['createdAt', 'DESC']],
    });
    if (rows.length === 0) return [];

    const candidateIds = rows.map((r) => r.bookId);
    const activeBooks = await Book.findAll({
      where: { id: candidateIds },
      attributes: ['id'],
    });
    const activeSet = new Set(activeBooks.map((b) => b.id));
    return candidateIds.filter((id) => activeSet.has(id));
  }

  async function addSaved(customerId, bookId) {
    const book = await Book.findByPk(bookId, { attributes: ['id'] });
    if (!book) {
      throw new AppError(404, 'BOOK_NOT_FOUND', 'This book could not be found.');
    }
    await SavedBook.findOrCreate({
      where: { customerId, bookId },
      defaults: { customerId, bookId },
    });
    return getSavedIds(customerId);
  }

  async function removeSaved(customerId, bookId) {
    await SavedBook.destroy({ where: { customerId, bookId } });
    return getSavedIds(customerId);
  }

  return { getSavedIds, addSaved, removeSaved };
}

