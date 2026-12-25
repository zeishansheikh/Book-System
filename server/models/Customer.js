import { DataTypes, Model } from 'sequelize';

export function defineCustomer(sequelize) {
  class Customer extends Model {}

  Customer.init(
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      name: {
        type: DataTypes.STRING(120),
        allowNull: false,
        validate: {
          notEmpty: { msg: 'Name is required.' },
          len: { args: [1, 120], msg: 'Name must be between 1 and 120 characters.' },
        },
      },
      email: {
        type: DataTypes.STRING(254),
        allowNull: false,
        unique: true,
        set(val) {
          this.setDataValue('email', typeof val === 'string' ? val.trim().toLowerCase() : val);
        },
        validate: {
          isEmail: { msg: 'Enter a valid email address.' },
          len: { args: [3, 254], msg: 'Email must be between 3 and 254 characters.' },
        },
      },
      password: {
        type: DataTypes.STRING(255),
        allowNull: false,
        validate: {
          notEmpty: { msg: 'Password hash is required.' },
        },
      },
      role: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: 'customer',
        validate: {
          isIn: { args: [['customer', 'admin']], msg: 'Role must be customer or admin.' },
        },
      },
    },
    {
      sequelize,
      modelName: 'Customer',
      tableName: 'customers',
      timestamps: true,
      defaultScope: {
        attributes: { exclude: ['password'] },
      },
      scopes: {
        withPassword: {
          attributes: ['id', 'name', 'email', 'password', 'role', 'createdAt', 'updatedAt'],
        },
        public: {
          attributes: ['id', 'name', 'email', 'role'],
        },
      },
    }
  );

  return Customer;
}

export function toPublicCustomer(customer) {
  if (!customer) return null;
  return {
    id: customer.id,
    name: customer.name,
    email: customer.email,
    role: customer.role,
  };
}

