-- Restricciones de integridad que Drizzle no genera desde el esquema.
ALTER TABLE "services" ADD CONSTRAINT "services_duration_positive" CHECK ("duration_minutes" > 0);
--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_price_non_negative" CHECK ("price" >= 0);
--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_end_after_start" CHECK ("ends_at" > "starts_at");
--> statement-breakpoint
-- Un solo profesional: dos reservas no canceladas no pueden solaparse en el tiempo.
-- Lo garantiza la propia base de datos, incluso con peticiones simultáneas.
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_no_overlap"
  EXCLUDE USING gist (tstzrange("starts_at", "ends_at") WITH &&)
  WHERE ("status" <> 'cancelled');
--> statement-breakpoint
CREATE INDEX "bookings_user_idx" ON "bookings" ("user_id");
--> statement-breakpoint
CREATE INDEX "bookings_starts_at_idx" ON "bookings" ("starts_at");
