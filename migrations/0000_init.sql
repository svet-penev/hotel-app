CREATE TABLE `apartment_translations` (
	`apartment_id` integer NOT NULL,
	`locale` text NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`amenities` text DEFAULT '' NOT NULL,
	PRIMARY KEY(`apartment_id`, `locale`),
	FOREIGN KEY (`apartment_id`) REFERENCES `apartments`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `apartments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`max_guests` integer NOT NULL,
	`base_price_cents` integer NOT NULL,
	`cleaning_fee_cents` integer DEFAULT 0 NOT NULL,
	`min_nights` integer DEFAULT 1 NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `apartments_slug_unique` ON `apartments` (`slug`);--> statement-breakpoint
CREATE TABLE `bookings` (
	`id` text PRIMARY KEY NOT NULL,
	`apartment_id` integer NOT NULL,
	`check_in` text NOT NULL,
	`check_out` text NOT NULL,
	`status` text NOT NULL,
	`guests` integer NOT NULL,
	`guest_name` text NOT NULL,
	`guest_email` text NOT NULL,
	`guest_phone` text DEFAULT '' NOT NULL,
	`locale` text NOT NULL,
	`total_cents` integer NOT NULL,
	`price_breakdown` text NOT NULL,
	`stripe_session_id` text,
	`stripe_payment_intent_id` text,
	`refunded_cents` integer DEFAULT 0 NOT NULL,
	`hold_expires_at` integer NOT NULL,
	`cancel_token` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`cancelled_at` integer,
	FOREIGN KEY (`apartment_id`) REFERENCES `apartments`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bookings_stripe_session_id_unique` ON `bookings` (`stripe_session_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `bookings_cancel_token_unique` ON `bookings` (`cancel_token`);--> statement-breakpoint
CREATE INDEX `bookings_apartment_idx` ON `bookings` (`apartment_id`,`check_in`);--> statement-breakpoint
CREATE INDEX `bookings_status_idx` ON `bookings` (`status`,`hold_expires_at`);--> statement-breakpoint
CREATE TABLE `ical_feeds` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`apartment_id` integer NOT NULL,
	`channel` text NOT NULL,
	`import_url` text DEFAULT '' NOT NULL,
	`export_token` text NOT NULL,
	`last_attempt_at` integer,
	`last_success_at` integer,
	`last_error` text,
	FOREIGN KEY (`apartment_id`) REFERENCES `apartments`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ical_feeds_export_token_unique` ON `ical_feeds` (`export_token`);--> statement-breakpoint
CREATE UNIQUE INDEX `ical_feeds_unique` ON `ical_feeds` (`apartment_id`,`channel`);--> statement-breakpoint
CREATE TABLE `long_stay_discounts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`apartment_id` integer NOT NULL,
	`min_nights` integer NOT NULL,
	`percent` integer NOT NULL,
	FOREIGN KEY (`apartment_id`) REFERENCES `apartments`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `long_stay_unique` ON `long_stay_discounts` (`apartment_id`,`min_nights`);--> statement-breakpoint
CREATE TABLE `manual_blocks` (
	`id` text PRIMARY KEY NOT NULL,
	`apartment_id` integer NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`apartment_id`) REFERENCES `apartments`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `occupied_nights` (
	`apartment_id` integer NOT NULL,
	`night` text NOT NULL,
	`source` text NOT NULL,
	`booking_id` text,
	`block_id` text,
	`feed_id` integer,
	PRIMARY KEY(`apartment_id`, `night`),
	FOREIGN KEY (`apartment_id`) REFERENCES `apartments`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`block_id`) REFERENCES `manual_blocks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`feed_id`) REFERENCES `ical_feeds`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `occupied_booking_idx` ON `occupied_nights` (`booking_id`);--> statement-breakpoint
CREATE INDEX `occupied_block_idx` ON `occupied_nights` (`block_id`);--> statement-breakpoint
CREATE INDEX `occupied_feed_idx` ON `occupied_nights` (`feed_id`);--> statement-breakpoint
CREATE TABLE `photos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`apartment_id` integer NOT NULL,
	`r2_key` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`apartment_id`) REFERENCES `apartments`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `photos_apartment_idx` ON `photos` (`apartment_id`,`sort_order`);--> statement-breakpoint
CREATE TABLE `seasons` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`apartment_id` integer NOT NULL,
	`name` text DEFAULT '' NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text NOT NULL,
	`weekday_price_cents` integer NOT NULL,
	`weekend_price_cents` integer NOT NULL,
	`min_nights` integer,
	FOREIGN KEY (`apartment_id`) REFERENCES `apartments`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `seasons_apartment_idx` ON `seasons` (`apartment_id`,`start_date`);--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sync_conflicts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`apartment_id` integer NOT NULL,
	`night` text NOT NULL,
	`feed_id` integer NOT NULL,
	`existing_source` text NOT NULL,
	`existing_booking_id` text,
	`detected_at` integer DEFAULT (unixepoch()) NOT NULL,
	`resolved_at` integer,
	FOREIGN KEY (`apartment_id`) REFERENCES `apartments`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`feed_id`) REFERENCES `ical_feeds`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sync_conflicts_unique` ON `sync_conflicts` (`apartment_id`,`night`,`feed_id`);