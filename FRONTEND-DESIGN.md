# Folio — bookstore frontend plan

## Product and scope

Build the runnable frontend for the Online Bookstore Management System in LAB-Terminal-AI-5.docx. The main demonstration is a reader discovering a title, ordering it and seeing the receipt in My orders. An administrator can see that same order and manage the inventory it came from. Prioritize an exceptionally polished storefront and complete working flows across both roles.

Use React with Vite on port 5173, React Router, functional components and CSS. Use a lightweight icon library such as Lucide. The assigned server stack is Node.js, Express, PostgreSQL and Sequelize. For this phase use an asynchronous mock service in the browser. Leave the server, database, real authentication and security controls for the integration phase. No payment gateway or shipping workflow is required. Folio, the editorial content and PKR pricing are design choices for this prototype.

## Art direction

Make Folio feel like an independent bookseller with a carefully arranged front window. Covers are the primary browsing cues. Use a warm paper background (#FCFBF7), ink (#202D28), deep evergreen (#134E40), pale sage (#E5EFE6), apricot (#F7E2CB) and a restrained burnt orange accent (#AE4626). Use a locally bundled expressive serif such as Newsreader at medium weight for the wordmark, display and section headings, paired with DM Sans for navigation, prices, controls and metadata. Keep body text 15–16px, labels 13–14px and contrast strong. Use 1px warm gray rules, modest 8–14px radii and soft directional shadows beneath physical books. Reserve pills for filter chips and small statuses. Avoid wrapper panels around every section.

### First viewport at 1440 × 900

Use a centered 1240px content column with aligned edges. Keep the layout generous but compact enough that a full row of covers is visible at typical laptop heights.

1. A single 80px header with a custom green open-book mark and serif Folio wordmark, Home and Browse books links, a generous inset search field with magnifier and keyboard shortcut hint, then a bookmark icon with saved count and a dark green Sign in button. Active links have a thin green underline. Signed-in users get an initials menu with My orders, role-appropriate admin access and Sign out. Give the header a quiet bottom rule.
2. After 24px of space, a 320–350px apricot editorial banner with 16px corners. Left half has a tiny decorative starburst beside “Editor's pick”, a large two-line serif headline “A little more time / for reading.”, one short line introducing the featured title and author, and a green “Explore book →” button. Use 58–64px type with tight leading. Right half is a composed still life. Place a large, sharply rendered upright featured cover at a slight angle, with a thin spine, visible page edges, grounded shadow, a muted terracotta sun disk behind it, a shelf line and an original hand-drawn botanical sprig. Add subtle paper texture. Keep the artwork uncluttered and the cover legible. Build this with local cover art, CSS and custom SVG. Include two small circular arrow buttons and a 01 / 03 counter near the lower right. Curate three distinct slides with matching copy, colors and links. Start on a striking illustrated cover such as The Midnight Library. No automatic rotation.
3. Around 32px below the banner, align a 34–38px “Popular books” heading and a right-aligned “View all →” link. Under it, a single row of selectable categories starting with All, Fiction, Programming, Science, History and Business. Dark green filled selection, thin outlined inactive chips. Then a six-column shelf with 22–26px gaps. Show six distinct, color-balanced book covers in the first row. Each has a uniform lightly tinted neutral display area about 190 × 225px, centered intact 2:3 cover with a subtle spine and shadow, and a small circular bookmark toggle at the upper right clear of the title. Below, show title, author, compact category, and bold formatted price with a small plus button for quick ordering. Use the same card throughout. Let long titles wrap to two lines. Avoid repeated placeholders, emoji, gradients as covers and broken external image links.
4. Follow with a smaller New arrivals shelf and a simple footer with brand, bookstore description and working navigation. Keep all copy customer-facing. No implementation notes or generic marketing blocks on the storefront.

Bundle cover assets locally for reliable display. Use accurately matched available cover images or create original, individually art-directed jackets with varied typography and motifs if unavailable. Include technical books as well as general reading. Keep the featured cover consistent with its card, detail page and order thumbnail.

## Screen and interaction contracts

| Route | Behavior |
| --- | --- |
| / | Home above. Category selection updates Popular books immediately. View all preserves category. Slide controls update copy, artwork and destination together. |
| /books | Search by title or author, filter category and availability, sort by popularity, title or price, show count, removable filters, clear all and real pagination at 12 per page. Keep q, category, sort, availability and page in URL. Reset page on filter changes. Back restores the previous list. |
| /books/:id | Breadcrumb, large jacket on a tinted stage, category, title, author, price, stock, short synopsis, quantity stepper, live subtotal, Order now, save toggle and related titles. Handle missing IDs and unavailable books. |
| /saved | Saved shelf with remove action and empty state linking to Browse books. Guest saves survive sign-in. |
| /login and /register | Labeled forms, password visibility, email and required field feedback, unique email on registration, name on registration, links between forms. Offer clearly labeled one-click demo customer and admin sessions here. Return to the intended action after authentication. |
| /orders | Protected My orders, newest first. Show number, date, status, cover, title, quantity and total. Expand for itemized receipt. Show the new order prominently after checkout. Scope to current customer. |
| /admin/books | Admin-only searchable inventory table with cover, title, author, category, price, stock and actions. Add and edit using the same labeled form in a drawer. Confirm removal by title. Stock zero keeps the book visible as unavailable. Removal hides it from sale and keeps receipts intact. |
| /admin/orders | Admin-only list across customers, search by order number or customer, status filter, customer identity, date, amount and expandable items. Reuse receipt component. |

Use a compact admin header with Inventory, Orders, View store and account menu. Prioritize actionable tables over decorative statistics. Redirect unauthenticated protected visits to sign in. Show access denied with a way home for customers opening admin URLs. Provide a friendly unknown-route screen.

### Essential interactions

- Header search opens up to five matching suggestions with thumbnails, keyboard selection and an Enter action for full results. Slash focuses the field outside editable controls. Escape closes suggestions. Bookmark toggles update count immediately and expose pressed state.
- Clicking a card opens details. Its separate plus button opens OrderForm directly. Order now opens the same review dialog with the chosen quantity. Preserve book, quantity and return route through sign-in. Show customer name and email from session, cover, unit price, editable quantity, total, Cancel and Place order. Require an integer from 1 through available stock. Recheck availability before committing, prevent duplicate clicks, show inline failures and allow retry. Success creates an order, reduces stock, closes the dialog and navigates to /orders with confirmation. No real charge.
- Validate trimmed title, author and category, positive finite price and nonnegative integer stock. Give newly added titles a designed fallback jacket. Reflect all edits across routes immediately. Provide feedback for save, remove and order actions via a polite live region.
- Use short 150–220ms fades, a slight book lift on hover and clear active and pressed states. Honor reduced motion. Make all actions usable by keyboard and touch. Dialogs trap and restore focus, support Escape and lock background scrolling. Include visible focus, semantic labels, descriptive image alternatives, 44px touch targets and accessible error messages.
- At tablet widths use four columns, at mobile two. At 390px use 16px gutters, a compact menu, visible saved/account controls and full-width second-row search. Recompose the banner with smaller heading and artwork, avoid overlapping copy and controls. Let category chips scroll horizontally. Stack details, use bottom sheets for forms and labeled rows for admin records. No page-wide horizontal scrolling.

## Implementation boundaries

Implement the required Navbar, BookCard, BookList (map with stable keys), SearchBar, OrderForm and Footer with props. Share the shelf, receipt, dialog and form primitives. Use useState for search, quantity, books, loading and errors, useEffect for fetching with cleanup, useParams for book ID and useNavigate after checkout. Provide skeletons matching final dimensions, retryable errors and useful empty states. Keep session, saved titles, catalog and orders consistent through a shared provider and a versioned localStorage mock store. Seed once. Include a documented reset method.

Seed at least 30 books across the five categories with enough for each filtered shelf, varied prices, one low-stock and one unavailable title. Include three customers, a separate admin and several orders across dates and statuses. Format prices consistently with Intl.NumberFormat for PKR. Follow the document's IDs and fields for Customer, Book, Order and OrderItem. Keep cover, synopsis and shelf metadata as display extensions. Snapshot item price and title when ordering.

Expose promise-based service methods matching future GET /api/books with title, category, page and limit, GET /api/books/:id, POST /api/books, PUT and DELETE /api/books/:id and POST /orders with customerId, bookId and quantity. Keep customer order history, admin order listing and session calls behind the same service boundary. Keep API paths separate from React routes. Never persist raw passwords. Mark simulated accounts clearly and document the mock limits. Real sessions, authorization, password hashing, rate limits and server validation belong to Express later.

## Definition of done

Run the production build and available checks. Exercise desktop and mobile widths where tooling permits. Verify search, filters, pagination, slide destinations, saves, registration, login return, order totals, stock decrement, reload persistence, order isolation, admin CRUD, customer access denial and sold-out behavior. Check for broken covers and inactive controls. Supply a short README with run commands, demo entry points, reset instructions and remaining integration work. Preserve the original DOCX.
