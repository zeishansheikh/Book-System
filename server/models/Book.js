import { DataTypes, Model } from 'sequelize';
import { CATEGORIES } from '../db/catalogData.js';

export function defineBook(sequelize) {
  class Book extends Model {}

  Book.init(
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      title: {
        type: DataTypes.STRING(200),
        allowNull: false,
        validate: {
          notEmpty: { msg: 'Title is required.' },
          len: { args: [1, 200], msg: 'Title must be between 1 and 200 characters.' },
        },
      },
      author: {
        type: DataTypes.STRING(160),
        allowNull: false,
        validate: {
          notEmpty: { msg: 'Author is required.' },
          len: { args: [1, 160], msg: 'Author must be between 1 and 160 characters.' },
        },
      },
      category: {
        type: DataTypes.STRING(60),
        allowNull: false,
        validate: {
          isIn: { args: [CATEGORIES], msg: 'Select a valid category.' },
        },
      },
      price: {
        type: DataTypes.INTEGER,
        allowNull: false,
        validate: {
          isInt: { msg: 'Price must be a whole number in PKR.' },
          min: { args: [1], msg: 'Price must be a positive whole number.' },
          max: { args: [1000000], msg: 'Price cannot exceed 1,000,000 PKR.' },
        },
      },
      stock: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        validate: {
          isInt: { msg: 'Stock must be a nonnegative whole number.' },
          min: { args: [0], msg: 'Stock cannot be negative.' },
          max: { args: [1000000], msg: 'Stock cannot exceed 1,000,000.' },
        },
      },
      cover: {
        type: DataTypes.STRING(255),
        allowNull: false,
        defaultValue: '/covers/fallback.svg',
      },
      synopsis: {
        type: DataTypes.TEXT,
        allowNull: false,
        defaultValue: 'A new discovery, handpicked for your next chapter.',
      },
      popularity: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 100,
      },
      version: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1,
        validate: {
          isInt: true,
          min: 1,
        },
      },
    },
    {
      sequelize,
      modelName: 'Book',
      tableName: 'books',
      timestamps: true,
      paranoid: true,
    }
  );

  return Book;
}

export function toPublicBook(book) {
  if (!book) return null;
  return {
    id: book.id,
    title: book.title,
    author: book.author,
    category: book.category,
    price: Number(book.price),
    stock: Number(book.stock),
    cover: book.cover || '/covers/fallback.svg',
    synopsis: book.synopsis,
    popularity: Number(book.popularity),
    version: Number(book.version),
    createdAt: book.createdAt instanceof Date ? book.createdAt.toISOString() : book.createdAt,
    updatedAt: book.updatedAt instanceof Date ? book.updatedAt.toISOString() : book.updatedAt,
  };
}

