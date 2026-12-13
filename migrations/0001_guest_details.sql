CREATE TABLE `booking_details` (
	`booking_id` text PRIMARY KEY NOT NULL,
	`first_name` text NOT NULL,
	`middle_name` text DEFAULT '' NOT NULL,
	`last_name` text NOT NULL,
	`birth_date` text NOT NULL,
	`nationality` text NOT NULL,
	`egn` text DEFAULT '' NOT NULL,
	`id_number` text NOT NULL,
	`address` text NOT NULL,
	`arrival_time` text DEFAULT '' NOT NULL,
	`guest_notes` text DEFAULT '' NOT NULL,
	`owner_notes` text DEFAULT '' NOT NULL,
	`invoice_wanted` integer DEFAULT false NOT NULL,
	`invoice_company` text DEFAULT '' NOT NULL,
	`invoice_eik` text DEFAULT '' NOT NULL,
	`invoice_vat` text DEFAULT '' NOT NULL,
	`invoice_address` text DEFAULT '' NOT NULL,
	`invoice_manager` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `invoices` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`number` text NOT NULL,
	`booking_id` text NOT NULL,
	`issued_at` integer DEFAULT (unixepoch()) NOT NULL,
	`data` text NOT NULL,
	FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `invoices_number_unique` ON `invoices` (`number`);--> statement-breakpoint
CREATE UNIQUE INDEX `invoices_booking_id_unique` ON `invoices` (`booking_id`);