import { parsePositiveIntId } from '../services/validators.js';

export function createSavedController({ savedService }) {
  async function list(req, res, next) {
    try {
      const bookIds = await savedService.getSavedIds(req.currentUser.id);
      return res.status(200).json({
        success: true,
        data: { bookIds },
      });
    } catch (err) {
      return next(err);
    }
  }

  async function save(req, res, next) {
    try {
      const bookId = parsePositiveIntId(req.params.bookId, 'book ID');
      const bookIds = await savedService.addSaved(req.currentUser.id, bookId);
      return res.status(200).json({
        success: true,
        data: { bookIds },
        message: 'Saved to your reading list.',
      });
    } catch (err) {
      return next(err);
    }
  }

  async function remove(req, res, next) {
    try {
      const bookId = parsePositiveIntId(req.params.bookId, 'book ID');
      const bookIds = await savedService.removeSaved(req.currentUser.id, bookId);
      return res.status(200).json({
        success: true,
        data: { bookIds },
        message: 'Removed from your reading list.',
      });
    } catch (err) {
      return next(err);
    }
  }

  return { list, save, remove };
}

