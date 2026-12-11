CREATE TABLE `push_deliveries` (
	`event_id` text NOT NULL,
	`endpoint` text NOT NULL,
	`payload` text NOT NULL,
	`status` text NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`next_attempt_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`lease_id` text,
	`lease_until` integer DEFAULT 0,
	`accepted_at` integer,
	`last_status` integer,
	PRIMARY KEY(`event_id`, `endpoint`)
);
--> statement-breakpoint
CREATE INDEX `push_delivery_due` ON `push_deliveries` (`status`,`next_attempt_at`);--> statement-breakpoint
CREATE TABLE `push_health` (
	`id` text PRIMARY KEY NOT NULL,
	`checked_at` integer NOT NULL,
	`degraded` integer DEFAULT 0 NOT NULL,
	`retrying` integer DEFAULT 0 NOT NULL,
	`failures` integer DEFAULT 0 NOT NULL
);
