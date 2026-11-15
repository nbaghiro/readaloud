CREATE TABLE "suggestion_signals" (
	"account_id" uuid NOT NULL,
	"arxiv_id" text NOT NULL,
	"shown_count" integer DEFAULT 0 NOT NULL,
	"first_shown_at" bigint,
	"last_shown_at" bigint,
	"dismissed_at" bigint,
	"added_at" bigint,
	CONSTRAINT "suggestion_signals_account_id_arxiv_id_pk" PRIMARY KEY("account_id","arxiv_id")
);
--> statement-breakpoint
ALTER TABLE "suggestion_signals" ADD CONSTRAINT "suggestion_signals_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;