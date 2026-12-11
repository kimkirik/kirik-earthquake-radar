CREATE TABLE `push_issue_state` (
	`issue_id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`first_seen_at` integer NOT NULL,
	`severity_rank` integer NOT NULL,
	`source_updated_at` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `push_health` ADD `details` text;