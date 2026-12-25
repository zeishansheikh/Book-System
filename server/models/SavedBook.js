import { DataTypes, Model } from 'sequelize';

export function defineSavedBook(sequelize) {
  class SavedBook extends Model {}

  SavedBook.init(
    {
      customerId: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        allowNull: false,
      },
      bookId: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        allowNull: false,
      },
      createdAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
      },
    },
    {
      sequelize,
      modelName: 'SavedBook',
      tableName: 'saved_books',
      timestamps: true,
      updatedAt: false,
    }
  );

  return SavedBook;
}

