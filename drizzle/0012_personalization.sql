-- Personalisation: additive-only migration.
-- Creates ONE new table. Does NOT create, alter, or drop any column or
-- constraint on any existing table; the only reference to an existing table
-- is the foreign key FROM the new table TO "user".
--   user_personalization  what a person tells the AI about themselves (one row
--                         per user, removed with the account)

CREATE TABLE "user_personalization" (
	"userId" text PRIMARY KEY NOT NULL REFERENCES "user"("id") ON DELETE cascade,
	"enabled" boolean DEFAULT true NOT NULL,
	"callMe" text DEFAULT '' NOT NULL,
	"work" text DEFAULT '' NOT NULL,
	"audience" text DEFAULT '' NOT NULL,
	"instructions" text DEFAULT '' NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
