ALTER TABLE confirmed_sends ADD COLUMN workspace TEXT NOT NULL DEFAULT 'gtm-agencies';
--> statement-breakpoint
ALTER TABLE delivery_notices ADD COLUMN workspace TEXT NOT NULL DEFAULT 'gtm-agencies';
