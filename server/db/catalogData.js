export const CATEGORIES = Object.freeze([
  'Fiction',
  'Programming',
  'Science',
  'History',
  'Business',
]);

const titles = [
  ['The Midnight Library', 'Matt Haig'],
  ['The Creative Act', 'Rick Rubin'],
  ['Atomic Habits', 'James Clear'],
  ['A Brief History of Time', 'Stephen Hawking'],
  ['The Psychology of Money', 'Morgan Housel'],
  ['Clean Code', 'Robert C. Martin'],
  ['The Art of Noticing', 'Rob Walker'],
  ['The Book of Delights', 'Ross Gay'],
  ['Tomorrow, and Tomorrow, and Tomorrow', 'Gabrielle Zevin'],
  ['The Alchemist', 'Paulo Coelho'],
  ['Small Things Like These', 'Claire Keegan'],
  ['The House in the Cerulean Sea', 'TJ Klune'],
  ['The Pragmatic Programmer', 'David Thomas & Andrew Hunt'],
  ['You Don’t Know JS', 'Kyle Simpson'],
  ['Designing Data-Intensive Applications', 'Martin Kleppmann'],
  ['Eloquent JavaScript', 'Marijn Haverbeke'],
  ['Grokking Algorithms', 'Aditya Bhargava'],
  ['The Code Book', 'Simon Singh'],
  ['Cosmos', 'Carl Sagan'],
  ['The Gene', 'Siddhartha Mukherjee'],
  ['Entangled Life', 'Merlin Sheldrake'],
  ['Seven Brief Lessons on Physics', 'Carlo Rovelli'],
  ['Sapiens', 'Yuval Noah Harari'],
  ['The Silk Roads', 'Peter Frankopan'],
  ['A People’s History of the World', 'Chris Harman'],
  ['SPQR', 'Mary Beard'],
  ['The Dawn of Everything', 'David Graeber & David Wengrow'],
  ['Deep Work', 'Cal Newport'],
  ['Start with Why', 'Simon Sinek'],
  ['Good to Great', 'Jim Collins'],
  ['The Lean Startup', 'Eric Ries'],
  ['Thinking, Fast and Slow', 'Daniel Kahneman'],
];

const cats = [
  'Fiction', 'Business', 'Business', 'Science', 'Business', 'Programming',
  'Fiction', 'Fiction', 'Fiction', 'Fiction', 'Fiction', 'Fiction',
  'Programming', 'Programming', 'Programming', 'Programming', 'Programming', 'History',
  'Science', 'Science', 'Science', 'Science', 'History', 'History',
  'History', 'History', 'History', 'Business', 'Business', 'Business',
  'Business', 'Science',
];

const prices = [1495, 2295, 1295, 1895, 1595, 2895];

export const SEED_BOOKS = Object.freeze(
  titles.map(([title, author], i) =>
    Object.freeze({
      id: i + 1,
      title,
      author,
      category: cats[i],
      price: prices[i % 6],
      // The Midnight Library (ID 1) starts at 3 copies; Seven Brief Lessons on Physics (ID 22) starts at 0.
      stock: i === 21 ? 0 : i === 0 ? 3 : 12 + i,
      cover: `/covers/${i + 1}.svg`,
      synopsis: `An invitation to see the world a little differently. ${title} brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.`,
      popularity: 100 - i,
      version: 1,
    })
  )
);

export const DEV_USERS = Object.freeze([
  Object.freeze({ id: 1, name: 'Sara Ahmed', email: 'sara@folio.demo', role: 'customer' }),
  Object.freeze({ id: 2, name: 'Ali Khan', email: 'ali@folio.demo', role: 'customer' }),
  Object.freeze({ id: 3, name: 'Noor Hassan', email: 'noor@folio.demo', role: 'customer' }),
  Object.freeze({ id: 4, name: 'Folio Admin', email: 'admin@folio.demo', role: 'admin' }),
]);

// Historical fixtures for development only. Stocks above already reflect these orders; never subtract twice.
export const DEV_ORDERS = Object.freeze([
  Object.freeze({
    id: 999,
    customerId: 3,
    orderDate: '2026-12-15T09:00:00.000Z',
    totalAmount: 2295,
    status: 'Completed',
    items: Object.freeze([
      Object.freeze({
        id: 3,
        orderId: 999,
        bookId: 2,
        title: titles[1][0],
        author: titles[1][1],
        cover: '/covers/2.svg',
        quantity: 1,
        price: 2295,
      }),
    ]),
  }),
  Object.freeze({
    id: 1001,
    customerId: 1,
    orderDate: '2026-12-20T10:30:00.000Z',
    totalAmount: 1495,
    status: 'Completed',
    items: Object.freeze([
      Object.freeze({
        id: 1,
        orderId: 1001,
        bookId: 1,
        title: titles[0][0],
        author: titles[0][1],
        cover: '/covers/1.svg',
        quantity: 1,
        price: 1495,
      }),
    ]),
  }),
  Object.freeze({
    id: 1002,
    customerId: 2,
    orderDate: '2026-12-22T14:20:00.000Z',
    totalAmount: 2590,
    status: 'Processing',
    items: Object.freeze([
      Object.freeze({
        id: 2,
        orderId: 1002,
        bookId: 3,
        title: titles[2][0],
        author: titles[2][1],
        cover: '/covers/3.svg',
        quantity: 2,
        price: 1295,
      }),
    ]),
  }),
]);

