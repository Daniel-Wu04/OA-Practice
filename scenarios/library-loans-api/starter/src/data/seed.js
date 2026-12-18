// Sample data the in-memory repositories start from. Calling reset() on a
// repository restores its records to this state.

const members = [
  { id: 1, name: 'Ada Lovelace', email: 'ada@example.com', role: 'member', balanceCents: 0 },
  { id: 2, name: 'Grace Hopper', email: 'grace@example.com', role: 'member', balanceCents: 0 },
  {
    id: 3,
    name: 'Margaret Hamilton',
    email: 'margaret@example.com',
    role: 'librarian',
    balanceCents: 0,
  },
];

const books = [
  { id: 1, title: 'Dune', author: 'Frank Herbert', publishedYear: 1965 },
  { id: 2, title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', publishedYear: 1969 },
  { id: 3, title: 'A Wizard of Earthsea', author: 'Ursula K. Le Guin', publishedYear: 1968 },
  { id: 4, title: 'Neuromancer', author: 'William Gibson', publishedYear: 1984 },
  { id: 5, title: 'Kindred', author: 'Octavia E. Butler', publishedYear: 1979 },
  { id: 6, title: 'The Dispossessed', author: 'Ursula K. Le Guin', publishedYear: 1974 },
];

// How many physical copies the library owns of each book, keyed by book id.
const copyCounts = { 1: 2, 2: 1, 3: 2, 4: 1, 5: 3, 6: 1 };

module.exports = { members, books, copyCounts };
