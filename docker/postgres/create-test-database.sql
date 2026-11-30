-- Runs once, when the PostgreSQL volume is first initialised.
-- Creates the separate database used only by the automated test suite.
CREATE DATABASE helpdesk_test OWNER helpdesk;
