-- Create isolated test database alongside the development database.
-- Executed once when initializing a fresh PostgreSQL data volume.
SELECT 'CREATE DATABASE folio_test'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'folio_test')\gexec

