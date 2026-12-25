import {
  parsePositiveIntId,
  validateBookListQuery,
  validateBookPayload,
  validateSearchCategoryQuery,
} from '../services/validators.js';

export function createBookController({ bookService }) {
  async function list(req, res, next) {
    try {
      const query = validateBookListQuery(req.query);
      const result = await bookService.listBooks(query);
      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (err) {
      return next(err);
    }
  }

  async function listAvailable(_req, res, next) {
    try {
      const items = await bookService.listAvailableBooks();
      return res.status(200).json({
        success: true,
        data: items,
      });
    } catch (err) {
      return next(err);
    }
  }

  async function searchByCategory(req, res, next) {
    try {
      const category = validateSearchCategoryQuery(req.query);
      const items = await bookService.searchByCategory(category);
      return res.status(200).json({
        success: true,
        data: items,
      });
    } catch (err) {
      return next(err);
    }
  }

  async function getById(req, res, next) {
    try {
      const id = parsePositiveIntId(req.params.id, 'book ID');
      const book = await bookService.getBookById(id);
      return res.status(200).json({
        success: true,
        data: book,
      });
    } catch (err) {
      return next(err);
    }
  }

  async function create(req, res, next) {
    try {
      const { data } = validateBookPayload(req.body, { partial: false });
      const book = await bookService.createBook(data);
      return res.status(201).json({
        success: true,
        data: book,
        message: 'Book added to the catalog.',
      });
    } catch (err) {
      return next(err);
    }
  }

  async function update(req, res, next) {
    try {
      const id = parsePositiveIntId(req.params.id, 'book ID');
      const payload = validateBookPayload(req.body, { partial: true });
      const book = await bookService.updateBook(id, payload);
      return res.status(200).json({
        success: true,
        data: book,
        message: 'Book updated successfully.',
      });
    } catch (err) {
      return next(err);
    }
  }

  async function remove(req, res, next) {
    try {
      const id = parsePositiveIntId(req.params.id, 'book ID');
      const rawVersion = req.query.version;
      let version;
      if (rawVersion !== undefined && rawVersion !== '') {
        version = parsePositiveIntId(rawVersion, 'version');
      }
      const result = await bookService.removeBook(id, { version });
      return res.status(200).json({
        success: true,
        data: result,
        message: 'Book removed from the store.',
      });
    } catch (err) {
      return next(err);
    }
  }

  return {
    list,
    listAvailable,
    searchByCategory,
    getById,
    create,
    update,
    remove,
  };
}

