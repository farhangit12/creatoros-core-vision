-- AI Memory, RAG chunks and Agent runs: additive-only migration.
-- Creates FOUR new tables. Does NOT create, alter, or drop any column or
-- constraint on any existing table; the only references to existing tables
-- are foreign keys FROM the new tables TO "user" and "files".
--   ai_memory      per-user saved facts/preferences (soft-deleted via deletedAt)
--   document_chunk text chunks + embeddings of a user's files, for retrieval
--   agent_run      one row per agent execution (goal, status, credits used)
--   agent_step     append-only trace of each step/tool call in a run
-- Embeddings are stored as double precision[] (no pgvector extension needed);
-- similarity is computed in app code, always filtered by "userId" first.

CREATE TABLE "ai_memory" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"content" text NOT NULL,
	"embedding" double precision[],
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	"deletedAt" timestamp
);
--> statement-breakpoint

ALTER TABLE "ai_memory" ADD CONSTRAINT "ai_memory_userId_user_id_fk"
	FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint

CREATE INDEX "ai_memory_userId_idx" ON "ai_memory" USING btree ("userId");
--> statement-breakpoint

CREATE TABLE "document_chunk" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"fileId" text NOT NULL,
	"chunkIndex" integer NOT NULL,
	"content" text NOT NULL,
	"embedding" double precision[] NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint

ALTER TABLE "document_chunk" ADD CONSTRAINT "document_chunk_userId_user_id_fk"
	FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint

ALTER TABLE "document_chunk" ADD CONSTRAINT "document_chunk_fileId_files_id_fk"
	FOREIGN KEY ("fileId") REFERENCES "public"."files"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint

CREATE INDEX "document_chunk_userId_idx" ON "document_chunk" USING btree ("userId");
--> statement-breakpoint

CREATE INDEX "document_chunk_fileId_idx" ON "document_chunk" USING btree ("fileId");
--> statement-breakpoint

CREATE TABLE "agent_run" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"goal" text NOT NULL,
	"status" text DEFAULT 'running' NOT NULL,
	"result" text,
	"error" text,
	"creditsUsed" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint

ALTER TABLE "agent_run" ADD CONSTRAINT "agent_run_userId_user_id_fk"
	FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint

CREATE INDEX "agent_run_userId_idx" ON "agent_run" USING btree ("userId");
--> statement-breakpoint

CREATE TABLE "agent_step" (
	"id" text PRIMARY KEY NOT NULL,
	"runId" text NOT NULL,
	"userId" text NOT NULL,
	"stepIndex" integer NOT NULL,
	"kind" text NOT NULL,
	"tool" text,
	"input" jsonb,
	"output" jsonb,
	"status" text DEFAULT 'done' NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint

ALTER TABLE "agent_step" ADD CONSTRAINT "agent_step_runId_agent_run_id_fk"
	FOREIGN KEY ("runId") REFERENCES "public"."agent_run"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint

ALTER TABLE "agent_step" ADD CONSTRAINT "agent_step_userId_user_id_fk"
	FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint

CREATE INDEX "agent_step_runId_idx" ON "agent_step" USING btree ("runId");
--> statement-breakpoint

CREATE INDEX "agent_step_userId_idx" ON "agent_step" USING btree ("userId");
