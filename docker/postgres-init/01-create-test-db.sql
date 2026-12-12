-- Runs once, when the Postgres data volume is first initialised.
-- The main database (invoiceflow) is created via POSTGRES_DB; add the test database.
SELECT 'CREATE DATABASE invoiceflow_test'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'invoiceflow_test')\gexec
