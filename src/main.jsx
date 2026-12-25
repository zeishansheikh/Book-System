import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  NavLink,
  useNavigate,
  useLocation,
  useParams,
  useSearchParams,
  Navigate,
} from 'react-router-dom';
import {
  Search,
  Bookmark,
  ArrowRight,
  ArrowLeft,
  Plus,
  Minus,
  X,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Check,
  LogOut,
  Menu,
  Eye,
  EyeOff,
  Trash2,
  Pencil,
  Package,
  Star,
} from 'lucide-react';
import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/dm-sans/600.css';
import '@fontsource/dm-sans/700.css';
import '@fontsource/newsreader/400.css';
import '@fontsource/newsreader/500.css';
import './style.css';
import {
  ApiError,
  categories,
  clearGuestSaved,
  readGuestSaved,
  service,
  setUnauthorizedHandler,
  writeGuestSaved,
} from './service';

const money = (n) =>
  new Intl.NumberFormat('en-PK', {
    style: 'currency',
    currency: 'PKR',
    maximumFractionDigits: 0,
  }).format(Number(n) || 0);

const FALLBACK_COVER = '/covers/fallback.svg';

function safeReturnTo(value, fallback) {
  if (typeof value !== 'string') return fallback;
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return fallback;
  return value;
}

function generateIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ord-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function CoverImage({ src, alt, className }) {
  const [imgSrc, setImgSrc] = useState(src || FALLBACK_COVER);
  useEffect(() => {
    setImgSrc(src || FALLBACK_COVER);
  }, [src]);
  return (
    <img
      src={imgSrc}
      alt={alt}
      className={className}
      onError={() => {
        if (imgSrc !== FALLBACK_COVER) setImgSrc(FALLBACK_COVER);
      }}
    />
  );
}

const Ctx = createContext();
const useStore = () => useContext(Ctx);

function Provider({ children }) {
  const [ready, setReady] = useState(false);
  const [bootError, setBootError] = useState('');
  const [session, setSession] = useState(null);
  const [books, setBooks] = useState([]);
  const [catalogVersion, setCatalogVersion] = useState(0);
  const [saved, setSaved] = useState([]);
  const [notice, setNotice] = useState('');
  const [order, setOrder] = useState(null);
  const [savingIds, setSavingIds] = useState(() => new Set());
  const nav = useNavigate();
  const loc = useLocation();
  const sessionRef = useRef(null);
  const locRef = useRef(loc);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    locRef.current = loc;
  }, [loc]);

  const refreshCatalog = useCallback(async ({ signal } = {}) => {
    const items = await service.allBooks({ signal });
    setBooks(items);
    setCatalogVersion((v) => v + 1);
    return items;
  }, []);

  const refreshSaved = useCallback(async (user) => {
    if (!user) {
      setSaved(readGuestSaved());
      return;
    }
    const ids = await service.saved();
    setSaved(ids);
  }, []);

  const bootstrap = useCallback(async () => {
    setBootError('');
    try {
      const [{ user }, catalog] = await Promise.all([
        service.session(),
        service.allBooks(),
      ]);
      setSession(user);
      setBooks(catalog);
      setCatalogVersion((v) => v + 1);
      if (user) {
        try {
          setSaved(await service.saved());
        } catch {
          setSaved([]);
        }
      } else {
        setSaved(readGuestSaved());
      }
      setReady(true);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      setBootError(err.message || 'Unable to load the bookstore right now.');
    }
  }, []);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (sessionRef.current) {
        setSession(null);
        setSaved(readGuestSaved());
        setNotice('Your session has expired. Please sign in again.');
      }
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(''), 3400);
    return () => clearTimeout(t);
  }, [notice]);

  const mergeGuestSavedAfterAuth = useCallback(async (user) => {
    const guestIds = readGuestSaved();
    if (guestIds.length > 0) {
      let allSucceeded = true;
      for (const id of guestIds) {
        try {
          await service.saveBook(id);
        } catch (err) {
          if (err instanceof ApiError && err.status === 404) {
            continue;
          }
          allSucceeded = false;
        }
      }
      if (allSucceeded) {
        clearGuestSaved();
      } else {
        setNotice('Signed in, though some guest bookmarks could not be synced yet.');
      }
    }
    await refreshSaved(user);
  }, [refreshSaved]);

  const applyAuthenticatedUser = useCallback(async (user) => {
    sessionRef.current = user;
    setSession(user);
    await mergeGuestSavedAfterAuth(user);
  }, [mergeGuestSavedAfterAuth]);

  const logout = useCallback(async () => {
    try {
      await service.logout();
      sessionRef.current = null;
      setSession(null);
      setSaved(readGuestSaved());
      setOrder(null);
      setNotice('You have signed out');
    } catch (err) {
      setNotice(err.message || 'Could not sign out. Please try again.');
      throw err;
    }
  }, []);

  const openOrder = useCallback((nextOrder) => {
    if (!sessionRef.current) {
      nav('/login', {
        state: {
          returnTo: locRef.current.pathname + locRef.current.search,
          pendingOrder: {
            bookId: nextOrder.bookId,
            quantity: nextOrder.quantity || 1,
          },
        },
      });
      return;
    }
    setOrder({
      bookId: nextOrder.bookId,
      quantity: nextOrder.quantity || 1,
    });
  }, [nav]);

  const closeOrder = useCallback(() => setOrder(null), []);

  const updateBookInCache = useCallback((updatedBook) => {
    setBooks((prev) => prev.map((b) => (b.id === updatedBook.id ? updatedBook : b)));
    setCatalogVersion((v) => v + 1);
  }, []);

  const updateBookStock = useCallback((bookId, remainingStock) => {
    if (remainingStock === null || remainingStock === undefined) return;
    setBooks((prev) =>
      prev.map((b) => (b.id === bookId ? { ...b, stock: Number(remainingStock) } : b))
    );
    setCatalogVersion((v) => v + 1);
  }, []);

  const save = useCallback(async (id) => {
    if (savingIds.has(id)) return;
    const isCurrentlySaved = saved.includes(id);

    if (!sessionRef.current) {
      const next = isCurrentlySaved
        ? saved.filter((x) => x !== id)
        : Array.from(new Set([id, ...saved]));
      writeGuestSaved(next);
      setSaved(next);
      setNotice(isCurrentlySaved ? 'Removed from your reading list' : 'Saved to your reading list');
      return;
    }

    setSavingIds((prev) => {
      const copy = new Set(prev);
      copy.add(id);
      return copy;
    });

    try {
      const nextIds = isCurrentlySaved
        ? await service.unsaveBook(id)
        : await service.saveBook(id);
      setSaved(nextIds);
      setNotice(isCurrentlySaved ? 'Removed from your reading list' : 'Saved to your reading list');
    } catch (err) {
      setNotice(err.message || 'Could not update your reading list.');
    } finally {
      setSavingIds((prev) => {
        const copy = new Set(prev);
        copy.delete(id);
        return copy;
      });
    }
  }, [saved, savingIds]);

  if (bootError) {
    return (
      <div className="center">
        <h1>Our shelves need a moment.</h1>
        <p className="muted" style={{ marginBottom: 24 }}>{bootError}</p>
        <button className="button" onClick={bootstrap}>Try again</button>
      </div>
    );
  }

  if (!ready) {
    return (
      <main className="container" style={{ paddingTop: 24 }}>
        <div className="skeleton hero" />
        <div className="skeleton" style={{ height: 300, marginTop: 36 }} />
      </main>
    );
  }

  return (
    <Ctx.Provider
      value={{
        session,
        books,
        catalogVersion,
        saved,
        savingIds,
        save,
        refreshCatalog,
        refreshSaved,
        applyAuthenticatedUser,
        logout,
        updateBookInCache,
        updateBookStock,
        setNotice,
        order,
        setOrder: openOrder,
      }}
    >
      {children}
      <div className="toast" role="status" aria-live="polite">
        {notice && (
          <>
            <Check size={17} />
            {notice}
          </>
        )}
      </div>
      {order && (
        <OrderForm
          bookId={order.bookId}
          initialQuantity={order.quantity}
          onClose={closeOrder}
        />
      )}
    </Ctx.Provider>
  );
}

function Logo() {
  return (
    <Link to="/" className="logo">
      <BookOpen strokeWidth={1.5} />
      <span>
        folio<span className="logo-dot">.</span>
      </span>
    </Link>
  );
}

function SearchBar() {
  const { books } = useStore();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(-1);
  const wrap = useRef();
  const input = useRef();
  const nav = useNavigate();

  const trimmed = q.trim().toLowerCase();
  const matches = trimmed
    ? books.filter((b) => `${b.title} ${b.author}`.toLowerCase().includes(trimmed)).slice(0, 5)
    : [];

  useEffect(() => {
    function key(e) {
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        input.current?.focus();
      }
      if (e.key === 'Escape') setOpen(false);
    }
    function handleOutside(e) {
      if (wrap.current && !wrap.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('keydown', key);
    document.addEventListener('pointerdown', handleOutside);
    return () => {
      document.removeEventListener('keydown', key);
      document.removeEventListener('pointerdown', handleOutside);
    };
  }, []);

  const go = (url) => {
    setOpen(false);
    input.current?.blur();
    nav(url);
  };

  return (
    <div className="search-wrap" ref={wrap}>
      <form
        className="search"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          go(
            selected >= 0 && matches[selected]
              ? `/books/${matches[selected].id}`
              : `/books?q=${encodeURIComponent(q.trim())}`
          );
        }}
      >
        <Search size={19} />
        <input
          ref={input}
          aria-label="Search books or authors"
          placeholder="Search books, authors, and more…"
          value={q}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
            setSelected(-1);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setSelected((n) => Math.min(n + 1, matches.length - 1));
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              setSelected((n) => Math.max(-1, n - 1));
            }
          }}
        />
        <kbd>/</kbd>
      </form>
      {open && trimmed && (
        <div className="suggestions">
          {matches.map((b, i) => (
            <button
              className={selected === i ? 'selected' : ''}
              key={b.id}
              onClick={() => go(`/books/${b.id}`)}
            >
              <CoverImage src={b.cover} alt="" />
              <span>
                <strong>{b.title}</strong>
                <small>{b.author}</small>
              </span>
              <ChevronRight size={16} />
            </button>
          ))}
          {!matches.length && <p>No matching titles. Try another search.</p>}
          <button onClick={() => go(`/books?q=${encodeURIComponent(q.trim())}`)}>
            See all results <ArrowRight size={16} />
          </button>
        </div>
      )}
    </div>
  );
}

function Navbar() {
  const { session, saved, logout } = useStore();
  const [menu, setMenu] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const headerRef = useRef();
  const accountRef = useRef();
  const loc = useLocation();
  const nav = useNavigate();

  useEffect(() => {
    setMenu(false);
    setAccountOpen(false);
  }, [loc.pathname]);

  useEffect(() => {
    if (!accountOpen && !menu) return undefined;
    function handleOutside(e) {
      if (accountOpen && accountRef.current && !accountRef.current.contains(e.target)) {
        setAccountOpen(false);
      }
      if (menu && headerRef.current && !headerRef.current.contains(e.target)) {
        setMenu(false);
      }
    }
    function handleKey(e) {
      if (e.key === 'Escape') {
        setAccountOpen(false);
        setMenu(false);
      }
    }
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [accountOpen, menu]);

  const admin = loc.pathname.startsWith('/admin') && session?.role === 'admin';
  const initials = session
    ? session.name
        .trim()
        .split(/\s+/)
        .map((n) => n[0] || '')
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : '';

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    setAccountOpen(false);
    try {
      await logout();
      if (loc.pathname.startsWith('/orders') || loc.pathname.startsWith('/admin')) {
        nav('/');
      }
    } catch {
      // Toast error is already shown by provider.
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <header ref={headerRef}>
      <div className="container nav">
        <Logo />
        <nav className={menu ? 'mobile-open' : ''}>
          {admin ? (
            <>
              <NavLink to="/admin/books">Inventory</NavLink>
              <NavLink to="/admin/orders">Orders</NavLink>
              <Link to="/">
                View store <ArrowRight size={14} />
              </Link>
            </>
          ) : (
            <>
              <NavLink to="/" end>
                Home
              </NavLink>
              <NavLink to="/books">Browse books</NavLink>
            </>
          )}
        </nav>
        {!admin && <SearchBar />}
        <div className="nav-actions">
          <Link className="saved-link icon-button" to="/saved" aria-label={`Saved books, ${saved.length}`}>
            <Bookmark size={21} />
            {saved.length > 0 && <span>{saved.length}</span>}
          </Link>
          {session ? (
            <details className="account" ref={accountRef} open={accountOpen}>
              <summary
                aria-label="Account menu"
                aria-expanded={accountOpen}
                onClick={(e) => {
                  e.preventDefault();
                  setAccountOpen((o) => !o);
                }}
              >
                {initials}
                <ChevronDown size={13} />
              </summary>
              <div>
                <strong>{session.name}</strong>
                <small>{session.email}</small>
                <Link to="/orders" onClick={() => setAccountOpen(false)}>My orders</Link>
                {session.role === 'admin' && (
                  <Link to="/admin/books" onClick={() => setAccountOpen(false)}>Manage bookstore</Link>
                )}
                <button disabled={signingOut} onClick={handleSignOut}>
                  <LogOut size={15} />
                  {signingOut ? 'Signing out…' : 'Sign out'}
                </button>
              </div>
            </details>
          ) : (
            <Link className="button small" to="/login">
              Sign in <ArrowRight size={15} />
            </Link>
          )}
          <button
            className="icon-button mobile-menu"
            aria-label="Toggle navigation"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            <Menu />
          </button>
        </div>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="container">
      <div>
        <Logo />
        <p>
          Good books. New perspectives.
          <br />
          A little space for your next chapter.
        </p>
      </div>
      <div>
        <Link to="/books">Explore the shelves</Link>
        <Link to="/saved">Your reading list</Link>
        <Link to="/orders">My orders</Link>
      </div>
      <small>
        © {new Date().getFullYear()} Folio Bookshop
        <br />
        Thoughtfully selected. Happily read.
      </small>
    </footer>
  );
}

function SaveButton({ book }) {
  const { saved, save, savingIds } = useStore();
  const isSaved = saved.includes(book.id);
  const busy = savingIds.has(book.id);
  return (
    <button
      className={`save icon-button ${isSaved ? 'is-saved' : ''}`}
      aria-label={`${isSaved ? 'Unsave' : 'Save'} ${book.title}`}
      aria-pressed={isSaved}
      disabled={busy}
      onClick={() => save(book.id)}
    >
      <Bookmark size={17} fill={isSaved ? 'currentColor' : 'none'} />
    </button>
  );
}

function BookCard({ book }) {
  const { setOrder } = useStore();
  return (
    <article className="book-card">
      <div className="book-stage">
        <Link to={`/books/${book.id}`} aria-label={`View ${book.title}`}>
          <CoverImage src={book.cover} alt={`${book.title} book jacket`} />
        </Link>
        <SaveButton book={book} />
        {!book.stock && <span className="unavailable">Out of stock</span>}
      </div>
      <Link className="book-title" to={`/books/${book.id}`}>
        {book.title}
      </Link>
      <p className="author">{book.author}</p>
      <small className="category">{book.category}</small>
      <div className="price-row">
        <strong>{money(book.price)}</strong>
        <button
          className="quick icon-button"
          disabled={!book.stock}
          aria-label={`Order ${book.title}`}
          onClick={() => setOrder({ bookId: book.id, quantity: 1 })}
        >
          <Plus size={17} />
        </button>
      </div>
    </article>
  );
}

function BookList({ books }) {
  return (
    <div className="book-grid">
      {books.map((b) => (
        <BookCard key={b.id} book={b} />
      ))}
    </div>
  );
}

function Chips({ value, onChange }) {
  return (
    <div className="chips">
      {['All', ...categories].map((c) => (
        <button
          key={c}
          className={value === (c === 'All' ? '' : c) ? 'active' : ''}
          onClick={() => onChange(c === 'All' ? '' : c)}
        >
          {c}
        </button>
      ))}
    </div>
  );
}

const slides = [
  {
    id: 1,
    label: 'A little more time\nfor reading.',
    desc: 'Find your next possibility in The Midnight Library by Matt Haig.',
    note: 'A whole world between the pages.',
    color: '#f7e2cb',
  },
  {
    id: 2,
    label: 'Make room for\na little wonder.',
    desc: 'A fresh perspective on creativity, from Rick Rubin.',
    note: 'Ideas for a more creative life.',
    color: '#e5ebdf',
  },
  {
    id: 19,
    label: 'Look up.\nThink bigger.',
    desc: 'Explore the extraordinary universe with Carl Sagan’s Cosmos.',
    note: 'For the endlessly curious.',
    color: '#e3e9ed',
  },
];

function Home() {
  const { books } = useStore();
  const [category, setCategory] = useState('');
  const [slide, setSlide] = useState(0);

  const s = slides[slide];
  const matchedBook = books.find((b) => b.id === s.id);
  const featured = matchedBook || books[0];
  const heroDesc = matchedBook
    ? s.desc
    : featured
      ? `Discover ${featured.title} by ${featured.author} on the Folio shelves.`
      : 'Browse our carefully curated shelves for your next read.';

  const popular = books.filter((b) => !category || b.category === category).slice(0, 6);
  const arrivals = books.slice(6, 12);

  return (
    <main className="container">
      {featured && (
        <section className="hero" style={{ background: s.color }}>
          <div className="hero-copy">
            <div className="eyebrow">
              <Star size={17} /> EDITOR’S PICK
            </div>
            <h1>
              {s.label.split('\n').map((l, i) => (
                <React.Fragment key={l}>
                  {i > 0 && <br />}
                  {l}
                </React.Fragment>
              ))}
            </h1>
            <p>{heroDesc}</p>
            <Link className="button" to={`/books/${featured.id}`}>
              Explore book <ArrowRight size={17} />
            </Link>
          </div>
          <div className="hero-art">
            <div className="sun" />
            <svg className="sprig" viewBox="0 0 180 280" aria-hidden="true">
              <g fill="none" stroke="#637263" strokeWidth="2">
                <path d="M70 270Q120 160 72 30M94 200Q155 170 142 123Q100 130 94 200M96 142Q30 134 38 87Q83 86 96 142M86 85Q131 54 111 13Q73 33 86 85" />
                <path d="M72 30L90 0M72 241Q18 220 27 186Q64 192 72 241" />
              </g>
            </svg>
            <div className="hero-book">
              <CoverImage src={featured.cover} alt={`${featured.title} book cover`} />
            </div>
            <div className="shelf-line" />
            <span className="art-note">{s.note}</span>
          </div>
          <div className="slide-controls">
            <span>
              0{slide + 1} <i>/ 03</i>
            </span>
            <button
              className="icon-button"
              aria-label="Previous editor pick"
              onClick={() => setSlide((slide + 2) % 3)}
            >
              <ArrowLeft size={17} />
            </button>
            <button
              className="icon-button"
              aria-label="Next editor pick"
              onClick={() => setSlide((slide + 1) % 3)}
            >
              <ArrowRight size={17} />
            </button>
          </div>
        </section>
      )}
      <section className="shelf">
        <div className="section-title">
          <div>
            <span className="eyebrow subtle">YOUR NEXT GREAT READ</span>
            <h2>Popular books</h2>
          </div>
          <Link to={`/books${category ? `?category=${encodeURIComponent(category)}` : ''}`}>
            View all <ArrowRight size={16} />
          </Link>
        </div>
        <Chips value={category} onChange={setCategory} />
        {popular.length ? (
          <BookList books={popular} />
        ) : (
          <Empty title="No books in this category yet.">Explore another shelf or view the full catalog.</Empty>
        )}
      </section>
      {arrivals.length > 0 && (
        <section className="shelf arrivals">
          <div className="section-title">
            <div>
              <span className="eyebrow subtle">FRESH ON THE SHELVES</span>
              <h2>New arrivals</h2>
            </div>
            <Link to="/books?sort=title">
              Find something new <ArrowRight size={16} />
            </Link>
          </div>
          <BookList books={arrivals} />
        </section>
      )}
      <div className="closing-note">
        <BookOpen size={30} />
        <h2>One more chapter?</h2>
        <p>There’s always something waiting on our shelves.</p>
        <Link to="/books">
          Find your next read <ArrowRight size={17} />
        </Link>
      </div>
    </main>
  );
}

function Empty({ title, children, action }) {
  return (
    <div className="empty">
      <BookOpen size={36} strokeWidth={1} />
      <h2>{title}</h2>
      <p>{children}</p>
      {action || (
        <Link className="button" to="/books">
          Browse books <ArrowRight size={16} />
        </Link>
      )}
    </div>
  );
}

function Browse() {
  const [params, setParams] = useSearchParams();
  const { catalogVersion } = useStore();
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  const q = params.get('q') || '';
  const category = params.get('category') || '';
  const sort = params.get('sort') || 'popular';
  const availability = params.get('availability') || '';
  const page = Math.max(1, Number(params.get('page')) || 1);

  const update = (key, value) => {
    const p = new URLSearchParams(params);
    value ? p.set(key, value) : p.delete(key);
    p.delete('page');
    setParams(p);
  };

  useEffect(() => {
    const controller = new AbortController();
    setResult(null);
    setError('');
    service
      .books({ title: q, category, sort, availability, page, limit: 12 }, { signal: controller.signal })
      .then((r) => {
        if (!controller.signal.aborted) setResult(r);
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setError(err.message || 'Could not load books right now.');
      });
    return () => controller.abort();
  }, [q, category, sort, availability, page, catalogVersion, reloadTick]);

  const totalPages = result ? Math.ceil(result.total / (result.limit || 12)) : 0;

  return (
    <main className="container page">
      <div className="page-intro">
        <span className="eyebrow subtle">THE FOLIO COLLECTION</span>
        <h1>Find your next chapter.</h1>
        <p>Old favorites, fresh ideas, and books you’ll come back to.</p>
      </div>
      <div className="browse-toolbar">
        <label className="inline-search">
          <Search size={18} />
          <input
            aria-label="Search catalog"
            placeholder="Search by title or author"
            value={q}
            onChange={(e) => update('q', e.target.value)}
          />
        </label>
        <label className="select-label">
          Sort by{' '}
          <select value={sort} onChange={(e) => update('sort', e.target.value)}>
            <option value="popular">Most popular</option>
            <option value="title">Title: A–Z</option>
            <option value="price-asc">Price: low to high</option>
            <option value="price-desc">Price: high to low</option>
          </select>
        </label>
      </div>
      <div className="filter-row">
        <Chips value={category} onChange={(v) => update('category', v)} />
        <label className="checkbox">
          <input
            type="checkbox"
            checked={availability === 'in-stock'}
            onChange={(e) => update('availability', e.target.checked ? 'in-stock' : '')}
          />{' '}
          In stock only
        </label>
      </div>
      {(q || category || availability) && (
        <div className="active-filters">
          {[
            ['q', q],
            ['category', category],
            ['availability', availability === 'in-stock' ? 'In stock' : availability],
          ]
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <button key={k} onClick={() => update(k, '')}>
                {v}
                <X size={13} />
              </button>
            ))}
          <button onClick={() => setParams({})}>Clear all</button>
        </div>
      )}
      <p className="result-count">
        {result
          ? `${result.total} ${result.total === 1 ? 'book' : 'books'} to get lost in`
          : error
            ? 'Unable to load catalog'
            : 'Finding your next read…'}
      </p>
      {error ? (
        <div className="empty">
          <p>{error}</p>
          <button className="button" onClick={() => setReloadTick((t) => t + 1)}>
            Retry
          </button>
        </div>
      ) : !result ? (
        <div className="book-grid">
          {Array.from({ length: 12 }, (_, i) => (
            <div className="skeleton" style={{ height: 330 }} key={i} />
          ))}
        </div>
      ) : result.items.length ? (
        <>
          <BookList books={result.items} />
          {totalPages > 1 && (
            <div className="pagination" role="navigation" aria-label="Catalog pages">
              {Array.from({ length: totalPages }, (_, i) => (
                <button
                  className={page === i + 1 ? 'active' : ''}
                  key={i}
                  onClick={() => {
                    const p = new URLSearchParams(params);
                    p.set('page', String(i + 1));
                    setParams(p);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  aria-label={`Page ${i + 1}`}
                  aria-current={page === i + 1 ? 'page' : undefined}
                >
                  {i + 1}
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <Empty title="No books on this shelf yet.">Try a different search or clear your filters.</Empty>
      )}
    </main>
  );
}

function Quantity({ value, onChange, max }) {
  const numeric = Number(value);
  return (
    <div className="quantity">
      <button
        type="button"
        aria-label="Decrease quantity"
        disabled={max <= 0 || numeric <= 1}
        onClick={() => onChange(Math.max(1, (numeric || 1) - 1))}
      >
        <Minus size={16} />
      </button>
      <input
        aria-label="Quantity"
        type="number"
        min="1"
        max={Math.max(1, max)}
        value={value}
        disabled={max <= 0}
        onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
      />
      <button
        type="button"
        aria-label="Increase quantity"
        disabled={max <= 0 || numeric >= max}
        onClick={() => onChange(Math.min(max, (numeric || 0) + 1))}
      >
        <Plus size={16} />
      </button>
    </div>
  );
}

function Detail() {
  const { id } = useParams();
  const { books, catalogVersion, setOrder } = useStore();
  const [book, setBook] = useState(null);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setBook(null);
    setError('');
    setNotFound(false);
    setQuantity(1);
    service
      .book(id, { signal: controller.signal })
      .then((b) => {
        if (!controller.signal.aborted) {
          setBook(b);
          if (b.stock > 0) setQuantity(1);
        }
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setNotFound(err instanceof ApiError && (err.status === 404 || err.status === 400));
        setError(err.message || 'This book could not be loaded.');
      });
    return () => controller.abort();
  }, [id, catalogVersion, reloadTick]);

  if (error) {
    return (
      <main className="container page">
        <Empty
          title={notFound ? 'This chapter is missing.' : 'We couldn’t load this book.'}
          action={
            notFound ? (
              <Link className="button" to="/books">
                Browse books <ArrowRight size={16} />
              </Link>
            ) : (
              <button className="button" onClick={() => setReloadTick((t) => t + 1)}>
                Try again
              </button>
            )
          }
        >
          {error}
        </Empty>
      </main>
    );
  }

  if (!book) {
    return (
      <main className="container page">
        <div className="skeleton" style={{ height: 500 }} />
      </main>
    );
  }

  const validQuantity = Number.isInteger(quantity) && quantity >= 1 && quantity <= book.stock;
  const related = books.filter((b) => b.id !== book.id && b.category === book.category).slice(0, 6);

  return (
    <main className="container page">
      <div className="breadcrumb">
        <Link to="/">Home</Link>
        <ChevronRight size={13} />
        <Link to="/books">Books</Link>
        <ChevronRight size={13} />
        <span>{book.title}</span>
      </div>
      <section className="detail">
        <div className="detail-stage">
          <CoverImage src={book.cover} alt={`${book.title} jacket`} />
        </div>
        <div className="detail-copy">
          <span className="eyebrow subtle">{book.category}</span>
          <h1>{book.title}</h1>
          <p className="detail-author">by {book.author}</p>
          <div className="detail-price">{money(book.price)}</div>
          <p className={book.stock ? 'stock' : 'sold-out'}>
            {book.stock ? (
              <>
                <span />{' '}
                {book.stock <= 3
                  ? `Only ${book.stock} ${book.stock === 1 ? 'copy' : 'copies'} left`
                  : 'In stock · Ready for your next chapter'}
              </>
            ) : (
              'Currently out of stock'
            )}
          </p>
          <p className="synopsis">{book.synopsis}</p>
          <div className="detail-buy">
            <Quantity value={quantity} onChange={setQuantity} max={book.stock} />
            <span>
              Subtotal <strong>{money(book.price * (Number(quantity) || 0))}</strong>
            </span>
          </div>
          <div className="detail-buttons">
            <button
              className="button"
              disabled={!book.stock || !validQuantity}
              onClick={() => setOrder({ bookId: book.id, quantity })}
            >
              Order now <ArrowRight size={17} />
            </button>
            <SaveButton book={book} />
          </div>
          <p className="fine-print">
            A good book, a quiet moment, and you.
            <br />
            Orders are recorded by the bookstore. No payment is collected.
          </p>
        </div>
      </section>
      {related.length > 0 && (
        <section className="shelf">
          <div className="section-title">
            <h2>A few more for your shelf</h2>
            <Link to={`/books?category=${encodeURIComponent(book.category)}`}>
              View category <ArrowRight size={16} />
            </Link>
          </div>
          <BookList books={related} />
        </section>
      )}
    </main>
  );
}

function Saved() {
  const { books, saved } = useStore();
  const items = books.filter((b) => saved.includes(b.id));
  return (
    <main className="container page">
      <div className="page-intro">
        <span className="eyebrow subtle">KEEP THE GOOD ONES CLOSE</span>
        <h1>Your reading list.</h1>
        <p>
          {items.length} {items.length === 1 ? 'book' : 'books'} for someday, a quiet weekend, or right now.
        </p>
      </div>
      {items.length ? (
        <BookList books={items} />
      ) : (
        <Empty title="Your next chapter starts here.">
          Tap the bookmark on any book to keep it for later.
        </Empty>
      )}
    </main>
  );
}

function Dialog({ title, onClose, children, wide = false }) {
  const ref = useRef();
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const previous = document.activeElement;
    const bodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.focus();
    function key(e) {
      if (e.key === 'Escape') onCloseRef.current();
      if (e.key === 'Tab' && ref.current) {
        const els = ref.current.querySelectorAll(
          'button:not(:disabled),input:not(:disabled),select:not(:disabled),a[href],textarea:not(:disabled)'
        );
        if (!els.length) return;
        const first = els[0];
        const last = els[els.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener('keydown', key);
    return () => {
      document.body.style.overflow = bodyOverflow;
      document.removeEventListener('keydown', key);
      previous?.focus();
    };
  }, []);

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className={`dialog ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex="-1" ref={ref}>
        <div className="dialog-heading">
          <h2>{title}</h2>
          <button className="icon-button" aria-label="Close dialog" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

function OrderForm({ bookId, initialQuantity, onClose }) {
  const { books, session, updateBookStock, updateBookInCache, setNotice } = useStore();
  const cached = books.find((b) => b.id === bookId) || null;
  const [book, setBook] = useState(cached);
  const [loadingBook, setLoadingBook] = useState(true);
  const [quantity, setQuantity] = useState(initialQuantity || 1);
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateIdempotencyKey());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [priceChanged, setPriceChanged] = useState(null);
  const nav = useNavigate();
  const loc = useLocation();

  useEffect(() => {
    if (!session) {
      onClose();
      nav('/login', {
        state: {
          returnTo: loc.pathname + loc.search,
          pendingOrder: { bookId, quantity: initialQuantity || 1 },
        },
      });
      return;
    }
    const controller = new AbortController();
    setLoadingBook(true);
    setError('');
    service
      .book(bookId, { signal: controller.signal })
      .then((fresh) => {
        if (!controller.signal.aborted) {
          setBook(fresh);
          if (!cached || cached.price !== fresh.price || cached.stock !== fresh.stock || cached.version !== fresh.version) {
            updateBookInCache(fresh);
          }
          setLoadingBook(false);
        }
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setError(err.message || 'Could not verify book availability.');
        setLoadingBook(false);
      });
    return () => controller.abort();
  }, [bookId, session, initialQuantity, loc.pathname, loc.search, nav, onClose, updateBookInCache]);

  if (!session) return null;

  function handleQuantityChange(val) {
    setQuantity(val);
    setError('');
    setPriceChanged(null);
    setIdempotencyKey(generateIdempotencyKey());
  }

  async function submit(e) {
    e.preventDefault();
    if (busy || !book) return;
    setBusy(true);
    setError('');
    try {
      const result = await service.placeOrder({
        customerId: session.id,
        bookId: book.id,
        quantity,
        expectedPrice: book.price,
        idempotencyKey,
      });
      updateBookStock(book.id, result.remainingStock);
      onClose();
      setNotice('Your order is placed. A new chapter awaits!');
      nav('/orders', {
        state: {
          newOrder: result.order.id,
          confirmedOrder: result.order,
        },
      });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PRICE_CHANGED' && err.details?.currentPrice) {
        const updatedBook = {
          ...book,
          price: Number(err.details.currentPrice),
          stock: Number(err.details.availableStock ?? book.stock),
        };
        setBook(updatedBook);
        updateBookInCache(updatedBook);
        setPriceChanged({
          previousPrice: err.details.previousPrice,
          currentPrice: err.details.currentPrice,
        });
        setIdempotencyKey(generateIdempotencyKey());
        setError('The price changed while you were reviewing your order. Please confirm the updated total and submit again.');
      } else if (err instanceof ApiError && err.code === 'INSUFFICIENT_STOCK') {
        const available = err.details?.availableStock;
        if (typeof available === 'number') {
          setBook((prev) => (prev ? { ...prev, stock: available } : prev));
          updateBookStock(book.id, available);
        }
        setIdempotencyKey(generateIdempotencyKey());
        setError(err.message);
      } else {
        setError(err.message || 'Could not place your order. Please try again.');
      }
      setBusy(false);
    }
  }

  const validQuantity = book && Number.isInteger(quantity) && quantity >= 1 && quantity <= book.stock;

  return (
    <Dialog title="Your next chapter" onClose={onClose}>
      <p className="muted">Review your book before placing your order.</p>
      {!book && loadingBook ? (
        <div className="skeleton" style={{ height: 220, marginTop: 20 }} />
      ) : !book ? (
        <div style={{ marginTop: 20 }}>
          <p className="error" role="alert">{error || 'This book is no longer available.'}</p>
          <div className="dialog-actions">
            <button type="button" className="button secondary" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit}>
          <div className="order-book">
            <CoverImage src={book.cover} alt="" />
            <div>
              <small>{book.category}</small>
              <h3>{book.title}</h3>
              <p>{book.author}</p>
              <strong>{money(book.price)}</strong>
            </div>
          </div>
          <div className="customer-line">
            <strong>{session.name}</strong>
            <span>{session.email}</span>
          </div>
          <div className="total-line">
            <label>
              Quantity <small>{book.stock} available</small>
            </label>
            <Quantity value={quantity} onChange={handleQuantityChange} max={book.stock} />
          </div>
          {priceChanged && (
            <p className="notice-inline">
              Updated unit price: <strong>{money(priceChanged.currentPrice)}</strong> (was {money(priceChanged.previousPrice)}).
            </p>
          )}
          <div className="total-line grand">
            <strong>Order total</strong>
            <strong>{money(book.price * (Number(quantity) || 0))}</strong>
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <p className="fine-print">No payment is collected for bookstore orders.</p>
          <div className="dialog-actions">
            <button type="button" className="button secondary" onClick={onClose}>
              Cancel
            </button>
            <button className="button" disabled={busy || loadingBook || !validQuantity}>
              {busy ? 'Placing order…' : priceChanged ? 'Confirm & place order' : 'Place order'}
              <ArrowRight size={16} />
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

function Auth({ register = false }) {
  const { applyAuthenticatedUser, setOrder, setNotice } = useStore();
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const nav = useNavigate();
  const loc = useLocation();

  useEffect(() => {
    setError('');
    setFieldErrors({});
  }, [register]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    setFieldErrors({});
    try {
      const result = register
        ? await service.register({
            name: f.get('name'),
            email: f.get('email'),
            password: f.get('password'),
          })
        : await service.login(f.get('email'), f.get('password'));

      await applyAuthenticatedUser(result.user);
      setNotice(`Welcome${register ? ' to Folio' : ''}, ${result.user.name.split(' ')[0]}`);

      const defaultDest = result.user.role === 'admin' ? '/admin/books' : '/';
      const dest = safeReturnTo(loc.state?.returnTo, defaultDest);
      nav(dest, { replace: true });
      if (loc.state?.pendingOrder) {
        setOrder(loc.state.pendingOrder);
      }
    } catch (err) {
      setError(err.message || 'Authentication failed. Please try again.');
      setFieldErrors(err.fields || {});
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page container">
      <div className="auth-art">
        <span className="eyebrow">A PLACE FOR BOOK PEOPLE</span>
        <h1>
          Every good story
          <br />
          starts somewhere.
        </h1>
        <div className="auth-covers">
          <CoverImage src="/covers/7.svg" alt="The Art of Noticing jacket" />
          <CoverImage src="/covers/1.svg" alt="The Midnight Library jacket" />
          <CoverImage src="/covers/8.svg" alt="The Book of Delights jacket" />
        </div>
        <p>Your next favorite is waiting on our shelves.</p>
      </div>
      <div className="auth-form">
        <span className="eyebrow subtle">MAKE YOURSELF AT HOME</span>
        <h1>{register ? 'Join the reading circle.' : 'Welcome back.'}</h1>
        <p className="muted">
          {register
            ? 'A few details, a whole world of books.'
            : 'Sign in to keep your stories and orders in one place.'}
        </p>
        <form onSubmit={handleSubmit} noValidate={false}>
          {register && (
            <label>
              Your name
              <input name="name" autoComplete="name" required maxLength={120} placeholder="Sara Ahmed" />
              {fieldErrors.name && <small className="field-error">{fieldErrors.name}</small>}
            </label>
          )}
          <label>
            Email address
            <input name="email" autoComplete="email" type="email" required maxLength={254} placeholder="you@example.com" />
            {fieldErrors.email && <small className="field-error">{fieldErrors.email}</small>}
          </label>
          <label>
            Password
            <div className="password">
              <input
                name="password"
                autoComplete={register ? 'new-password' : 'current-password'}
                type={show ? 'text' : 'password'}
                minLength={register ? 8 : 1}
                maxLength={72}
                required
                placeholder={register ? 'At least 8 characters' : 'Enter your password'}
              />
              <button
                type="button"
                aria-label={show ? 'Hide password' : 'Show password'}
                onClick={() => setShow(!show)}
              >
                {show ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {fieldErrors.password && <small className="field-error">{fieldErrors.password}</small>}
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="button full" disabled={busy}>
            {busy ? 'Just a moment…' : register ? 'Create account' : 'Sign in'}
            <ArrowRight size={17} />
          </button>
        </form>
        <p className="auth-switch">
          {register ? 'Already part of the circle?' : 'New to Folio?'}{' '}
          <Link to={register ? '/login' : '/register'} state={loc.state}>
            {register ? 'Sign in' : 'Create an account'}
          </Link>
        </p>
      </div>
    </main>
  );
}

function Protected({ admin = false, children }) {
  const { session } = useStore();
  const loc = useLocation();
  if (!session) {
    return <Navigate to="/login" state={{ returnTo: loc.pathname + loc.search }} replace />;
  }
  if (admin && session.role !== 'admin') {
    return (
      <main className="container page">
        <Empty title="This shelf is for our booksellers.">
          Your customer account doesn’t have administrator access.
        </Empty>
      </main>
    );
  }
  return children;
}

function Receipt({ order, customer, highlight }) {
  const totalCount = order.items.reduce((n, i) => n + i.quantity, 0);
  return (
    <details className={`receipt ${highlight ? 'highlight' : ''}`} open={highlight || undefined}>
      <summary>
        <span className="order-icon">
          <Package size={22} />
        </span>
        <span>
          <strong>Order #{order.id}</strong>
          <small>
            {new Date(order.orderDate).toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
            {customer && ` · ${customer.name}`}
          </small>
        </span>
        <span className={`status ${order.status.toLowerCase()}`}>{order.status}</span>
        <strong>{money(order.totalAmount)}</strong>
        <ChevronDown size={18} />
      </summary>
      <div className="receipt-body">
        {customer && (
          <p className="muted">
            {customer.name} · {customer.email}
          </p>
        )}
        {order.items.map((item) => (
          <div className="receipt-item" key={item.id}>
            <CoverImage src={item.cover} alt="" />
            <div>
              <strong>{item.title}</strong>
              <p>{item.author}</p>
              <small>
                Quantity {item.quantity} × {money(item.price)}
              </small>
            </div>
            <strong>{money(item.quantity * item.price)}</strong>
          </div>
        ))}
        <div className="receipt-total">
          <span>
            Total · {totalCount} {totalCount === 1 ? 'book' : 'books'}
          </span>
          <strong>{money(order.totalAmount)}</strong>
        </div>
        <small className="fine-print">Order receipt · No payment was collected.</small>
      </div>
    </details>
  );
}

function Orders({ admin = false }) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [forbidden, setForbidden] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const loc = useLocation();

  const confirmedOrderId = loc.state?.newOrder;
  const confirmedOrder = loc.state?.confirmedOrder;

  useEffect(() => {
    const controller = new AbortController();
    setResult(null);
    setError('');
    setForbidden(false);

    const request = admin
      ? service.adminOrders({ q, status, page, limit: 10 }, { signal: controller.signal })
      : service.orders({ page, limit: 10 }, { signal: controller.signal });

    request
      .then((data) => {
        if (!controller.signal.aborted) setResult(data);
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        if (err instanceof ApiError && err.status === 403) {
          setForbidden(true);
        }
        setError(err.message || 'Could not load orders right now.');
      });

    return () => controller.abort();
  }, [admin, q, status, page, reloadTick]);

  if (forbidden) {
    return (
      <main className="container page">
        <Empty title="This shelf is for our booksellers.">
          Your customer account doesn’t have administrator access.
        </Empty>
      </main>
    );
  }

  const items = result?.items || [];
  const totalPages = result ? Math.ceil(result.total / (result.limit || 10)) : 0;

  return (
    <main className="container page">
      <div className="page-intro">
        <span className="eyebrow subtle">{admin ? 'BOOKSELLER WORKSPACE' : 'YOUR READING JOURNEY'}</span>
        <h1>{admin ? 'Customer orders.' : 'My orders.'}</h1>
        <p>
          {admin
            ? 'Every reader, every order, all in one place.'
            : 'Good choices. Great stories. All your orders, right here.'}
        </p>
      </div>
      {confirmedOrderId && (
        <div className="success-banner">
          <Check size={20} />
          <div>
            <strong>Your next chapter is on its way.</strong>
            <p>Order #{confirmedOrderId} has been placed successfully.</p>
          </div>
        </div>
      )}
      {admin && (
        <div className="browse-toolbar">
          <label className="inline-search">
            <Search size={18} />
            <input
              placeholder="Order number or customer"
              aria-label="Search orders"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <select
            aria-label="Order status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            <option value="Processing">Processing</option>
            <option value="Completed">Completed</option>
          </select>
        </div>
      )}
      {error ? (
        <div className="empty">
          <p>{error}</p>
          {confirmedOrder && (
            <div className="receipts" style={{ maxWidth: 680, margin: '20px auto', textAlign: 'left' }}>
              <Receipt order={confirmedOrder} highlight />
            </div>
          )}
          <button className="button" onClick={() => setReloadTick((t) => t + 1)}>
            Reload receipts
          </button>
        </div>
      ) : !result ? (
        <div className="receipts">
          <div className="skeleton" style={{ height: 92 }} />
          <div className="skeleton" style={{ height: 92 }} />
        </div>
      ) : items.length ? (
        <>
          <div className="receipts">
            {items.map((o) => (
              <Receipt
                key={o.id}
                order={o}
                customer={admin ? o.customer : null}
                highlight={confirmedOrderId === o.id}
              />
            ))}
          </div>
          {totalPages > 1 && (
            <div className="pagination" role="navigation" aria-label="Order pages">
              {Array.from({ length: totalPages }, (_, i) => (
                <button
                  className={page === i + 1 ? 'active' : ''}
                  key={i}
                  onClick={() => {
                    setPage(i + 1);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  aria-label={`Page ${i + 1}`}
                  aria-current={page === i + 1 ? 'page' : undefined}
                >
                  {i + 1}
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <Empty title={admin ? 'No matching orders.' : 'Your story is still unfolding.'}>
          {admin
            ? 'Try a different search or status filter.'
            : 'When you find the right book, your orders will appear here.'}
        </Empty>
      )}
    </main>
  );
}

function BookEditor({ book, onClose, onSaved }) {
  const { setNotice } = useStore();
  const [draft, setDraft] = useState(book);
  const [formKey, setFormKey] = useState(0);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [conflict, setConflict] = useState(null);
  const [busy, setBusy] = useState(false);

  async function reloadLatest() {
    if (!draft.id) return;
    setBusy(true);
    setError('');
    try {
      const latest = conflict || (await service.book(draft.id));
      setDraft(latest);
      setConflict(null);
      setFieldErrors({});
      setFormKey((k) => k + 1);
      setNotice('Loaded the latest book details');
    } catch (err) {
      setError(err.message || 'Could not reload the latest version.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget);
    const payload = {
      title: String(f.get('title') || ''),
      author: String(f.get('author') || ''),
      category: String(f.get('category') || 'Fiction'),
      price: Number(f.get('price')),
      stock: Number(f.get('stock')),
      synopsis: String(f.get('synopsis') || ''),
      version: draft.version,
    };

    setBusy(true);
    setError('');
    setFieldErrors({});
    setConflict(null);

    try {
      const savedBook = draft.id
        ? await service.updateBook(draft.id, payload)
        : await service.createBook(payload);
      await onSaved(savedBook);
      setNotice(draft.id ? 'Book updated' : 'A new book has joined the shelves');
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'BOOK_CONFLICT') {
        setConflict(err.details?.currentBook || true);
      }
      setError(err.message || 'Could not save this book.');
      setFieldErrors(err.fields || {});
      setBusy(false);
    }
  }

  return (
    <Dialog wide title={draft.id ? 'Edit book' : 'Add to the shelves'} onClose={onClose}>
      <form className="editor" key={formKey} onSubmit={handleSubmit}>
        <label>
          Book title
          <input name="title" required maxLength={200} defaultValue={draft.title} />
          {fieldErrors.title && <small className="field-error">{fieldErrors.title}</small>}
        </label>
        <label>
          Author
          <input name="author" required maxLength={160} defaultValue={draft.author} />
          {fieldErrors.author && <small className="field-error">{fieldErrors.author}</small>}
        </label>
        <label>
          Category
          <select name="category" defaultValue={draft.category || 'Fiction'}>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          {fieldErrors.category && <small className="field-error">{fieldErrors.category}</small>}
        </label>
        <div className="form-row">
          <label>
            Price (PKR)
            <input name="price" type="number" min="1" max="1000000" step="1" required defaultValue={draft.price} />
            {fieldErrors.price && <small className="field-error">{fieldErrors.price}</small>}
          </label>
          <label>
            Stock
            <input name="stock" type="number" min="0" max="1000000" step="1" required defaultValue={draft.stock ?? 0} />
            {fieldErrors.stock && <small className="field-error">{fieldErrors.stock}</small>}
          </label>
        </div>
        <label>
          Synopsis
          <textarea name="synopsis" rows="3" maxLength={2000} defaultValue={draft.synopsis} />
          {fieldErrors.synopsis && <small className="field-error">{fieldErrors.synopsis}</small>}
        </label>
        {error && (
          <div className="error" role="alert">
            <p>{error}</p>
            {conflict && (
              <button
                type="button"
                className="button secondary small"
                style={{ marginTop: 10 }}
                onClick={reloadLatest}
                disabled={busy}
              >
                Reload latest version
              </button>
            )}
          </div>
        )}
        <div className="dialog-actions">
          <button type="button" className="button secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="button" disabled={busy}>
            {busy ? 'Saving…' : 'Save book'}
            <Check size={16} />
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function Inventory() {
  const { refreshCatalog, setNotice } = useStore();
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const [remove, setRemove] = useState(null);
  const [removeError, setRemoveError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadInventory = useCallback(async ({ signal } = {}) => {
    setLoading(true);
    setLoadError('');
    try {
      const items = await service.allBooks({ signal });
      setBooks(items);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      setLoadError(err.message || 'Could not load inventory.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadInventory({ signal: controller.signal });
    return () => controller.abort();
  }, [loadInventory]);

  const items = books.filter((b) =>
    `${b.title} ${b.author}`.toLowerCase().includes(q.trim().toLowerCase())
  );

  async function handleSaved() {
    const fresh = await refreshCatalog();
    setBooks(fresh);
  }

  async function handleRemove() {
    if (!remove || busy) return;
    setBusy(true);
    setRemoveError('');
    try {
      await service.removeBook(remove.id, { version: remove.version });
      const fresh = await refreshCatalog();
      setBooks(fresh);
      setRemove(null);
      setNotice('Book removed from the store');
    } catch (err) {
      setRemoveError(err.message || 'Could not remove this book.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="container page">
      <div className="section-title page-intro">
        <div>
          <span className="eyebrow subtle">BOOKSELLER WORKSPACE</span>
          <h1>The inventory.</h1>
          <p>A well-kept shelf is a happy shelf.</p>
        </div>
        <button className="button" onClick={() => setEdit({})}>
          <Plus size={17} />
          Add book
        </button>
      </div>
      <div className="browse-toolbar">
        <label className="inline-search">
          <Search size={18} />
          <input
            placeholder="Search inventory by title or author"
            aria-label="Search inventory"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <span className="muted">
          {loading ? 'Loading titles…' : `${items.length} ${items.length === 1 ? 'title' : 'titles'} in the collection`}
        </span>
      </div>
      {loadError ? (
        <div className="empty">
          <p>{loadError}</p>
          <button className="button" onClick={() => loadInventory()}>
            Retry
          </button>
        </div>
      ) : loading ? (
        <div className="skeleton" style={{ height: 360 }} />
      ) : (
        <>
          <div className="inventory-table">
            <div className="table-head">
              <span>BOOK / AUTHOR</span>
              <span>CATEGORY</span>
              <span>PRICE</span>
              <span>STOCK</span>
              <span>ACTIONS</span>
            </div>
            {items.map((b) => (
              <div className="table-row" key={b.id}>
                <div className="inventory-book">
                  <CoverImage src={b.cover} alt="" />
                  <div>
                    <Link to={`/books/${b.id}`}>{b.title}</Link>
                    <small>{b.author}</small>
                  </div>
                </div>
                <span data-label="Category">{b.category}</span>
                <strong data-label="Price">{money(b.price)}</strong>
                <span data-label="Stock" className={!b.stock ? 'sold-out' : b.stock <= 3 ? 'low-stock' : ''}>
                  {b.stock ? `${b.stock} ${b.stock === 1 ? 'copy' : 'copies'}` : 'Out of stock'}
                </span>
                <div className="table-actions">
                  <button className="icon-button" aria-label={`Edit ${b.title}`} onClick={() => setEdit(b)}>
                    <Pencil size={17} />
                  </button>
                  <button
                    className="icon-button"
                    aria-label={`Remove ${b.title}`}
                    onClick={() => {
                      setRemoveError('');
                      setRemove(b);
                    }}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              </div>
            ))}
          </div>
          {!items.length && <Empty title="No matching books.">Try another title or author.</Empty>}
        </>
      )}
      {edit && <BookEditor book={edit} onClose={() => setEdit(null)} onSaved={handleSaved} />}
      {remove && (
        <Dialog title="Make space on the shelf?" onClose={() => setRemove(null)}>
          <p>
            Remove <strong>“{remove.title}”</strong> from the store? Existing order receipts will be kept.
          </p>
          {removeError && (
            <p className="error" role="alert">
              {removeError}
            </p>
          )}
          <div className="dialog-actions">
            <button className="button secondary" onClick={() => setRemove(null)}>
              Keep book
            </button>
            <button className="button danger" disabled={busy} onClick={handleRemove}>
              {busy ? 'Removing…' : 'Remove book'}
            </button>
          </div>
        </Dialog>
      )}
    </main>
  );
}

function App() {
  const loc = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [loc.pathname]);
  return (
    <>
      <Navbar />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/books" element={<Browse />} />
        <Route path="/books/:id" element={<Detail />} />
        <Route path="/saved" element={<Saved />} />
        <Route path="/login" element={<Auth />} />
        <Route path="/register" element={<Auth register />} />
        <Route
          path="/orders"
          element={
            <Protected>
              <Orders />
            </Protected>
          }
        />
        <Route
          path="/admin/books"
          element={
            <Protected admin>
              <Inventory />
            </Protected>
          }
        />
        <Route
          path="/admin/orders"
          element={
            <Protected admin>
              <Orders admin />
            </Protected>
          }
        />
        <Route
          path="*"
          element={
            <main className="container page">
              <Empty title="A little lost between chapters?">
                We couldn’t find that page. There are plenty of good stories back on the shelves.
              </Empty>
            </main>
          }
        />
      </Routes>
      <Footer />
    </>
  );
}

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <Provider>
      <App />
    </Provider>
  </BrowserRouter>
);
