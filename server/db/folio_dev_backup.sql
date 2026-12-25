--
-- PostgreSQL database dump
--

\restrict aBjXvFEyK6q3gx26RTk6HplA4jdKiQbKF1nCckAMDBdHkxLCo24n1s2171b7zoz

-- Dumped from database version 16.14
-- Dumped by pg_dump version 16.14

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

ALTER TABLE IF EXISTS ONLY public.saved_books DROP CONSTRAINT IF EXISTS "saved_books_customerId_fkey";
ALTER TABLE IF EXISTS ONLY public.saved_books DROP CONSTRAINT IF EXISTS "saved_books_bookId_fkey";
ALTER TABLE IF EXISTS ONLY public.orders DROP CONSTRAINT IF EXISTS "orders_customerId_fkey";
ALTER TABLE IF EXISTS ONLY public.order_items DROP CONSTRAINT IF EXISTS "order_items_orderId_fkey";
ALTER TABLE IF EXISTS ONLY public.order_items DROP CONSTRAINT IF EXISTS "order_items_bookId_fkey";
DROP INDEX IF EXISTS public.orders_status_date_idx;
DROP INDEX IF EXISTS public.orders_date_id_idx;
DROP INDEX IF EXISTS public.orders_customer_idempotency_uq;
DROP INDEX IF EXISTS public.orders_customer_date_idx;
DROP INDEX IF EXISTS public.order_items_order_idx;
DROP INDEX IF EXISTS public.order_items_book_idx;
DROP INDEX IF EXISTS public.books_active_title_idx;
DROP INDEX IF EXISTS public.books_active_stock_idx;
DROP INDEX IF EXISTS public.books_active_price_idx;
DROP INDEX IF EXISTS public.books_active_popular_idx;
DROP INDEX IF EXISTS public.books_active_category_idx;
DROP INDEX IF EXISTS public."IDX_session_expire";
DROP INDEX IF EXISTS public."IDX_rate_limits_reset_at";
ALTER TABLE IF EXISTS ONLY public.sessions DROP CONSTRAINT IF EXISTS sessions_pkey;
ALTER TABLE IF EXISTS ONLY public.saved_books DROP CONSTRAINT IF EXISTS saved_books_pkey;
ALTER TABLE IF EXISTS ONLY public.rate_limits DROP CONSTRAINT IF EXISTS rate_limits_pkey;
ALTER TABLE IF EXISTS ONLY public.orders DROP CONSTRAINT IF EXISTS orders_pkey;
ALTER TABLE IF EXISTS ONLY public.order_items DROP CONSTRAINT IF EXISTS order_items_pkey;
ALTER TABLE IF EXISTS ONLY public.customers DROP CONSTRAINT IF EXISTS customers_pkey;
ALTER TABLE IF EXISTS ONLY public.customers DROP CONSTRAINT IF EXISTS customers_email_key;
ALTER TABLE IF EXISTS ONLY public.books DROP CONSTRAINT IF EXISTS books_pkey;
ALTER TABLE IF EXISTS ONLY public."SequelizeMeta" DROP CONSTRAINT IF EXISTS "SequelizeMeta_pkey";
ALTER TABLE IF EXISTS public.orders ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.order_items ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.customers ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.books ALTER COLUMN id DROP DEFAULT;
DROP TABLE IF EXISTS public.sessions;
DROP TABLE IF EXISTS public.saved_books;
DROP TABLE IF EXISTS public.rate_limits;
DROP SEQUENCE IF EXISTS public.orders_id_seq;
DROP TABLE IF EXISTS public.orders;
DROP SEQUENCE IF EXISTS public.order_items_id_seq;
DROP TABLE IF EXISTS public.order_items;
DROP SEQUENCE IF EXISTS public.customers_id_seq;
DROP TABLE IF EXISTS public.customers;
DROP SEQUENCE IF EXISTS public.books_id_seq;
DROP TABLE IF EXISTS public.books;
DROP TABLE IF EXISTS public."SequelizeMeta";
SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: SequelizeMeta; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."SequelizeMeta" (
    name character varying(255) NOT NULL
);


--
-- Name: books; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.books (
    id integer NOT NULL,
    title character varying(200) NOT NULL,
    author character varying(160) NOT NULL,
    category character varying(60) NOT NULL,
    price integer NOT NULL,
    stock integer DEFAULT 0 NOT NULL,
    cover character varying(255) DEFAULT '/covers/fallback.svg'::character varying NOT NULL,
    synopsis text DEFAULT 'A new discovery, handpicked for your next chapter.'::text NOT NULL,
    popularity integer DEFAULT 100 NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    "createdAt" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "deletedAt" timestamp with time zone,
    CONSTRAINT books_author_nonempty CHECK ((length(btrim((author)::text)) > 0)),
    CONSTRAINT books_category_valid CHECK (((category)::text = ANY ((ARRAY['Fiction'::character varying, 'Programming'::character varying, 'Science'::character varying, 'History'::character varying, 'Business'::character varying])::text[]))),
    CONSTRAINT books_price_positive CHECK (((price >= 1) AND (price <= 1000000))),
    CONSTRAINT books_stock_nonnegative CHECK (((stock >= 0) AND (stock <= 1000000))),
    CONSTRAINT books_title_nonempty CHECK ((length(btrim((title)::text)) > 0)),
    CONSTRAINT books_version_positive CHECK ((version >= 1))
);


--
-- Name: books_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.books_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: books_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.books_id_seq OWNED BY public.books.id;


--
-- Name: customers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customers (
    id integer NOT NULL,
    name character varying(120) NOT NULL,
    email character varying(254) NOT NULL,
    password character varying(255) NOT NULL,
    role character varying(20) DEFAULT 'customer'::character varying NOT NULL,
    "createdAt" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT customers_email_normalized CHECK ((((email)::text = lower(btrim((email)::text))) AND (POSITION(('@'::text) IN (email)) > 1))),
    CONSTRAINT customers_name_nonempty CHECK ((length(btrim((name)::text)) > 0)),
    CONSTRAINT customers_role_valid CHECK (((role)::text = ANY ((ARRAY['customer'::character varying, 'admin'::character varying])::text[])))
);


--
-- Name: customers_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.customers_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: customers_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.customers_id_seq OWNED BY public.customers.id;


--
-- Name: order_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.order_items (
    id integer NOT NULL,
    "orderId" integer NOT NULL,
    "bookId" integer NOT NULL,
    quantity integer NOT NULL,
    price integer NOT NULL,
    title character varying(200) NOT NULL,
    author character varying(160) NOT NULL,
    cover character varying(255) NOT NULL,
    "createdAt" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT order_items_price_positive CHECK (((price >= 1) AND (price <= 1000000))),
    CONSTRAINT order_items_quantity_valid CHECK (((quantity >= 1) AND (quantity <= 1000)))
);


--
-- Name: order_items_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.order_items_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: order_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.order_items_id_seq OWNED BY public.order_items.id;


--
-- Name: orders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.orders (
    id integer NOT NULL,
    "customerId" integer NOT NULL,
    "orderDate" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "totalAmount" bigint NOT NULL,
    status character varying(32) DEFAULT 'Processing'::character varying NOT NULL,
    "idempotencyKey" character varying(128),
    "requestFingerprint" character varying(64),
    "createdAt" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT orders_status_valid CHECK (((status)::text = ANY ((ARRAY['Processing'::character varying, 'Completed'::character varying])::text[]))),
    CONSTRAINT orders_total_positive CHECK (("totalAmount" > 0))
);


--
-- Name: orders_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.orders_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: orders_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.orders_id_seq OWNED BY public.orders.id;


--
-- Name: rate_limits; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.rate_limits (
    key character varying(255) NOT NULL,
    hits integer NOT NULL,
    "resetAt" timestamp with time zone NOT NULL
);


--
-- Name: saved_books; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.saved_books (
    "customerId" integer NOT NULL,
    "bookId" integer NOT NULL,
    "createdAt" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sessions (
    sid character varying NOT NULL,
    sess json NOT NULL,
    expire timestamp(6) without time zone NOT NULL
);


--
-- Name: books id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.books ALTER COLUMN id SET DEFAULT nextval('public.books_id_seq'::regclass);


--
-- Name: customers id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customers ALTER COLUMN id SET DEFAULT nextval('public.customers_id_seq'::regclass);


--
-- Name: order_items id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items ALTER COLUMN id SET DEFAULT nextval('public.order_items_id_seq'::regclass);


--
-- Name: orders id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders ALTER COLUMN id SET DEFAULT nextval('public.orders_id_seq'::regclass);


--
-- Data for Name: SequelizeMeta; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."SequelizeMeta" (name) FROM stdin;
001-initial-schema.js
\.


--
-- Data for Name: books; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.books (id, title, author, category, price, stock, cover, synopsis, popularity, version, "createdAt", "updatedAt", "deletedAt") FROM stdin;
1	The Midnight Library	Matt Haig	Fiction	1495	3	/covers/1.svg	An invitation to see the world a little differently. The Midnight Library brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	100	1	2026-12-25 07:54:34.228+00	2026-12-25 07:54:34.228+00	\N
2	The Creative Act	Rick Rubin	Business	2295	13	/covers/2.svg	An invitation to see the world a little differently. The Creative Act brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	99	1	2026-12-25 07:54:34.238+00	2026-12-25 07:54:34.238+00	\N
4	A Brief History of Time	Stephen Hawking	Science	1895	15	/covers/4.svg	An invitation to see the world a little differently. A Brief History of Time brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	97	1	2026-12-25 07:54:34.243+00	2026-12-25 07:54:34.243+00	\N
5	The Psychology of Money	Morgan Housel	Business	1595	16	/covers/5.svg	An invitation to see the world a little differently. The Psychology of Money brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	96	1	2026-12-25 07:54:34.246+00	2026-12-25 07:54:34.246+00	\N
6	Clean Code	Robert C. Martin	Programming	2895	17	/covers/6.svg	An invitation to see the world a little differently. Clean Code brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	95	1	2026-12-25 07:54:34.248+00	2026-12-25 07:54:34.248+00	\N
7	The Art of Noticing	Rob Walker	Fiction	1495	18	/covers/7.svg	An invitation to see the world a little differently. The Art of Noticing brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	94	1	2026-12-25 07:54:34.25+00	2026-12-25 07:54:34.25+00	\N
8	The Book of Delights	Ross Gay	Fiction	2295	19	/covers/8.svg	An invitation to see the world a little differently. The Book of Delights brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	93	1	2026-12-25 07:54:34.252+00	2026-12-25 07:54:34.252+00	\N
9	Tomorrow, and Tomorrow, and Tomorrow	Gabrielle Zevin	Fiction	1295	20	/covers/9.svg	An invitation to see the world a little differently. Tomorrow, and Tomorrow, and Tomorrow brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	92	1	2026-12-25 07:54:34.255+00	2026-12-25 07:54:34.255+00	\N
10	The Alchemist	Paulo Coelho	Fiction	1895	21	/covers/10.svg	An invitation to see the world a little differently. The Alchemist brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	91	1	2026-12-25 07:54:34.258+00	2026-12-25 07:54:34.258+00	\N
11	Small Things Like These	Claire Keegan	Fiction	1595	22	/covers/11.svg	An invitation to see the world a little differently. Small Things Like These brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	90	1	2026-12-25 07:54:34.26+00	2026-12-25 07:54:34.26+00	\N
12	The House in the Cerulean Sea	TJ Klune	Fiction	2895	23	/covers/12.svg	An invitation to see the world a little differently. The House in the Cerulean Sea brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	89	1	2026-12-25 07:54:34.263+00	2026-12-25 07:54:34.263+00	\N
13	The Pragmatic Programmer	David Thomas & Andrew Hunt	Programming	1495	24	/covers/13.svg	An invitation to see the world a little differently. The Pragmatic Programmer brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	88	1	2026-12-25 07:54:34.264+00	2026-12-25 07:54:34.264+00	\N
14	You Don’t Know JS	Kyle Simpson	Programming	2295	25	/covers/14.svg	An invitation to see the world a little differently. You Don’t Know JS brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	87	1	2026-12-25 07:54:34.267+00	2026-12-25 07:54:34.267+00	\N
15	Designing Data-Intensive Applications	Martin Kleppmann	Programming	1295	26	/covers/15.svg	An invitation to see the world a little differently. Designing Data-Intensive Applications brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	86	1	2026-12-25 07:54:34.269+00	2026-12-25 07:54:34.269+00	\N
16	Eloquent JavaScript	Marijn Haverbeke	Programming	1895	27	/covers/16.svg	An invitation to see the world a little differently. Eloquent JavaScript brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	85	1	2026-12-25 07:54:34.271+00	2026-12-25 07:54:34.271+00	\N
17	Grokking Algorithms	Aditya Bhargava	Programming	1595	28	/covers/17.svg	An invitation to see the world a little differently. Grokking Algorithms brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	84	1	2026-12-25 07:54:34.273+00	2026-12-25 07:54:34.273+00	\N
18	The Code Book	Simon Singh	History	2895	29	/covers/18.svg	An invitation to see the world a little differently. The Code Book brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	83	1	2026-12-25 07:54:34.276+00	2026-12-25 07:54:34.276+00	\N
19	Cosmos	Carl Sagan	Science	1495	30	/covers/19.svg	An invitation to see the world a little differently. Cosmos brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	82	1	2026-12-25 07:54:34.278+00	2026-12-25 07:54:34.278+00	\N
20	The Gene	Siddhartha Mukherjee	Science	2295	31	/covers/20.svg	An invitation to see the world a little differently. The Gene brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	81	1	2026-12-25 07:54:34.28+00	2026-12-25 07:54:34.28+00	\N
21	Entangled Life	Merlin Sheldrake	Science	1295	32	/covers/21.svg	An invitation to see the world a little differently. Entangled Life brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	80	1	2026-12-25 07:54:34.282+00	2026-12-25 07:54:34.282+00	\N
22	Seven Brief Lessons on Physics	Carlo Rovelli	Science	1895	0	/covers/22.svg	An invitation to see the world a little differently. Seven Brief Lessons on Physics brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	79	1	2026-12-25 07:54:34.284+00	2026-12-25 07:54:34.284+00	\N
23	Sapiens	Yuval Noah Harari	History	1595	34	/covers/23.svg	An invitation to see the world a little differently. Sapiens brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	78	1	2026-12-25 07:54:34.286+00	2026-12-25 07:54:34.286+00	\N
24	The Silk Roads	Peter Frankopan	History	2895	35	/covers/24.svg	An invitation to see the world a little differently. The Silk Roads brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	77	1	2026-12-25 07:54:34.288+00	2026-12-25 07:54:34.288+00	\N
25	A People’s History of the World	Chris Harman	History	1495	36	/covers/25.svg	An invitation to see the world a little differently. A People’s History of the World brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	76	1	2026-12-25 07:54:34.29+00	2026-12-25 07:54:34.29+00	\N
26	SPQR	Mary Beard	History	2295	37	/covers/26.svg	An invitation to see the world a little differently. SPQR brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	75	1	2026-12-25 07:54:34.292+00	2026-12-25 07:54:34.292+00	\N
27	The Dawn of Everything	David Graeber & David Wengrow	History	1295	38	/covers/27.svg	An invitation to see the world a little differently. The Dawn of Everything brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	74	1	2026-12-25 07:54:34.294+00	2026-12-25 07:54:34.294+00	\N
28	Deep Work	Cal Newport	Business	1895	39	/covers/28.svg	An invitation to see the world a little differently. Deep Work brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	73	1	2026-12-25 07:54:34.296+00	2026-12-25 07:54:34.296+00	\N
29	Start with Why	Simon Sinek	Business	1595	40	/covers/29.svg	An invitation to see the world a little differently. Start with Why brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	72	1	2026-12-25 07:54:34.298+00	2026-12-25 07:54:34.298+00	\N
30	Good to Great	Jim Collins	Business	2895	41	/covers/30.svg	An invitation to see the world a little differently. Good to Great brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	71	1	2026-12-25 07:54:34.299+00	2026-12-25 07:54:34.299+00	\N
31	The Lean Startup	Eric Ries	Business	1495	42	/covers/31.svg	An invitation to see the world a little differently. The Lean Startup brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	70	1	2026-12-25 07:54:34.301+00	2026-12-25 07:54:34.301+00	\N
32	Thinking, Fast and Slow	Daniel Kahneman	Science	2295	43	/covers/32.svg	An invitation to see the world a little differently. Thinking, Fast and Slow brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	69	1	2026-12-25 07:54:34.303+00	2026-12-25 07:54:34.303+00	\N
3	Atomic Habits	James Clear	Business	1295	13	/covers/3.svg	An invitation to see the world a little differently. Atomic Habits brings together memorable ideas, thoughtful storytelling and a fresh perspective that stays with you long after the final page. A carefully chosen addition to the Folio shelves.	98	2	2026-12-25 07:54:34.241+00	2026-12-25 08:08:16.589+00	\N
\.


--
-- Data for Name: customers; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.customers (id, name, email, password, role, "createdAt", "updatedAt") FROM stdin;
1	Sara Ahmed	sara@folio.demo	$2a$10$acKzIOFAJ9JWNJ9NMGn3B.UqR.pXNLY57WA7bB3tCtFdCpgrfohf6	customer	2026-12-25 07:54:34.384+00	2026-12-25 07:54:34.384+00
2	Ali Khan	ali@folio.demo	$2a$10$7C4gpAuiD6CYbgiI/DNiR.tJyFpugFh2sgFrDRBrO1hpvA/8n0gSa	customer	2026-12-25 07:54:34.452+00	2026-12-25 07:54:34.452+00
3	Noor Hassan	noor@folio.demo	$2a$10$3RwpAsyIBaC9OcILFu8YdOm/U0R5OSiTpVDa67ckFk2PXHXBv4N4W	customer	2026-12-25 07:54:34.523+00	2026-12-25 07:54:34.523+00
4	Folio Admin	admin@folio.demo	$2a$10$Aim0PiP6YuFqcsITqFXGKO563P4Fhl/Ssif7Jv28JVtzts4k7zXdu	admin	2026-12-25 07:54:34.588+00	2026-12-25 07:54:34.588+00
5	sara test	testbook@test.com	$2a$10$0yFT3PUtAXFvVaU5DfNWwOFxvCAK08R.E7F/yckvw21Mrh95skEOG	customer	2026-12-25 08:08:00.124+00	2026-12-25 08:08:00.124+00
\.


--
-- Data for Name: order_items; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.order_items (id, "orderId", "bookId", quantity, price, title, author, cover, "createdAt", "updatedAt") FROM stdin;
3	999	2	1	2295	The Creative Act	Rick Rubin	/covers/2.svg	2026-12-25 07:54:34.596+00	2026-12-25 07:54:34.596+00
1	1001	1	1	1495	The Midnight Library	Matt Haig	/covers/1.svg	2026-12-25 07:54:34.601+00	2026-12-25 07:54:34.601+00
2	1002	3	2	1295	Atomic Habits	James Clear	/covers/3.svg	2026-12-25 07:54:34.605+00	2026-12-25 07:54:34.605+00
4	1003	3	1	1295	Atomic Habits	James Clear	/covers/3.svg	2026-12-25 08:08:16.598+00	2026-12-25 08:08:16.598+00
\.


--
-- Data for Name: orders; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.orders (id, "customerId", "orderDate", "totalAmount", status, "idempotencyKey", "requestFingerprint", "createdAt", "updatedAt") FROM stdin;
999	3	2026-12-15 09:00:00+00	2295	Completed	\N	\N	2026-12-25 07:54:34.592+00	2026-12-25 07:54:34.592+00
1001	1	2026-12-20 10:30:00+00	1495	Completed	\N	\N	2026-12-25 07:54:34.599+00	2026-12-25 07:54:34.599+00
1002	2	2026-12-22 14:20:00+00	2590	Processing	\N	\N	2026-12-25 07:54:34.603+00	2026-12-25 07:54:34.603+00
1003	5	2026-12-25 08:08:16.594+00	1295	Processing	8f2d8a71-4fe3-458f-ad4b-5b1ac568b090	8b993133646e547aad7ff42df481bb8bf20cb4eb46b0f4ad55d7fd0bd823a971	2026-12-25 08:08:16.594+00	2026-12-25 08:08:16.594+00
\.


--
-- Data for Name: saved_books; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.saved_books ("customerId", "bookId", "createdAt") FROM stdin;
\.


--
-- Name: books_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.books_id_seq', 32, true);


--
-- Name: customers_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.customers_id_seq', 5, true);


--
-- Name: order_items_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.order_items_id_seq', 4, true);


--
-- Name: orders_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.orders_id_seq', 1003, true);


--
-- Name: SequelizeMeta SequelizeMeta_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."SequelizeMeta"
    ADD CONSTRAINT "SequelizeMeta_pkey" PRIMARY KEY (name);


--
-- Name: books books_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.books
    ADD CONSTRAINT books_pkey PRIMARY KEY (id);


--
-- Name: customers customers_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_email_key UNIQUE (email);


--
-- Name: customers customers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_pkey PRIMARY KEY (id);


--
-- Name: order_items order_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT order_items_pkey PRIMARY KEY (id);


--
-- Name: orders orders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT orders_pkey PRIMARY KEY (id);


--
-- Name: rate_limits rate_limits_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.rate_limits
    ADD CONSTRAINT rate_limits_pkey PRIMARY KEY (key);


--
-- Name: saved_books saved_books_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_books
    ADD CONSTRAINT saved_books_pkey PRIMARY KEY ("customerId", "bookId");


--
-- Name: sessions sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (sid);


--
-- Name: IDX_rate_limits_reset_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_rate_limits_reset_at" ON public.rate_limits USING btree ("resetAt");


--
-- Name: IDX_session_expire; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "IDX_session_expire" ON public.sessions USING btree (expire);


--
-- Name: books_active_category_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX books_active_category_idx ON public.books USING btree (category) WHERE ("deletedAt" IS NULL);


--
-- Name: books_active_popular_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX books_active_popular_idx ON public.books USING btree (popularity DESC, id) WHERE ("deletedAt" IS NULL);


--
-- Name: books_active_price_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX books_active_price_idx ON public.books USING btree (price, id) WHERE ("deletedAt" IS NULL);


--
-- Name: books_active_stock_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX books_active_stock_idx ON public.books USING btree (stock) WHERE ("deletedAt" IS NULL);


--
-- Name: books_active_title_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX books_active_title_idx ON public.books USING btree (title, id) WHERE ("deletedAt" IS NULL);


--
-- Name: order_items_book_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX order_items_book_idx ON public.order_items USING btree ("bookId");


--
-- Name: order_items_order_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX order_items_order_idx ON public.order_items USING btree ("orderId");


--
-- Name: orders_customer_date_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX orders_customer_date_idx ON public.orders USING btree ("customerId", "orderDate" DESC, id DESC);


--
-- Name: orders_customer_idempotency_uq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX orders_customer_idempotency_uq ON public.orders USING btree ("customerId", "idempotencyKey") WHERE ("idempotencyKey" IS NOT NULL);


--
-- Name: orders_date_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX orders_date_id_idx ON public.orders USING btree ("orderDate" DESC, id DESC);


--
-- Name: orders_status_date_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX orders_status_date_idx ON public.orders USING btree (status, "orderDate" DESC, id DESC);


--
-- Name: order_items order_items_bookId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT "order_items_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES public.books(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: order_items order_items_orderId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.order_items
    ADD CONSTRAINT "order_items_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES public.orders(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: orders orders_customerId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orders
    ADD CONSTRAINT "orders_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES public.customers(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: saved_books saved_books_bookId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_books
    ADD CONSTRAINT "saved_books_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES public.books(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: saved_books saved_books_customerId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saved_books
    ADD CONSTRAINT "saved_books_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES public.customers(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict aBjXvFEyK6q3gx26RTk6HplA4jdKiQbKF1nCckAMDBdHkxLCo24n1s2171b7zoz

