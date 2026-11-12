# Current dashboard: tariff revenue and expanded analytics

The public get_crm_statistics RPC now delegates to ora_crm_private.statistics_v2, which extends the original aggregation below. `revenue` and each series revenue value are calculated from the saved price_mdl of played sessions started in the selected range (active, paused, completed). Missing prices fall back to the ORA 25 MDL/started half-hour and 45 MDL/full-hour function. Cancelled and scheduled sessions are excluded. Each session is counted once, including prepaid activations; buying prepaid minutes is not added again to calculated session revenue. Existing payment records are not altered. `recorded_revenue` retains the original receipt total for reconciliation.

Additional outputs: average_ticket, average_spend, billing_customers, returning_customers (had a played session before the period), repeat_players (2+ session starts within the period), 24 local start-hour counts, ISO weekday counts, reserved-duration bands, and station revenue. Main-revenue charts, station totals, CSV labels and averages all use the calculated tariff basis. Colors are ORA gold/amber shades and neutral text only.

Database changes: apply statistics.sql, then statistics-v2.sql. Transactional fixtures validated 60+30 minute prices = 70 MDL, cancelled exclusion, preserved actual receipts, returning/repeat customers, and reconciliation of series, station revenue, and hourly counts. All fixtures rolled back. Browser verification confirmed the new outputs and gold chart palette.

## Original aggregation retained for time and receipt metrics

# Statistics dashboard

The `/statistics` page uses `get_crm_statistics(p_from date, p_to date)`. Only active CRM staff may call the public invoker wrapper; the aggregation implementation is in the private schema. The function is read-only. Date ranges are inclusive, capped at 366 calendar days, and interpreted in Europe/Chisinau. Ongoing days stop at the database clock. Calendar-day boundaries account for daylight-saving changes.

Metrics: recorded receipts, sessions started, occupancy, average completed-session duration, played hours, distinct players, new accounts, points earned, cancelled sessions, and enabled stations. Receipt figures combine paid session_payments (paid_at, falling back to created_at) with time-purchase audit entries (created_at). A receipt linked to an adjustment through metadata.adjustment_id is not counted twice. Redeeming prepaid minutes, calculated session prices, draft payments, and refunded/cancelled payment rows are not receipts.

Played time is clipped to the selected interval and stops at actual_ended_at, paused_at for currently paused sessions, ends_at, or the present as appropriate. Scheduled and cancelled sessions are excluded. Historical pause intervals are not separately tracked, so played hours cannot subtract every past pause. Sessions-started totals use starts_at; station distribution and ranking include every session overlapping the interval, which may include a session started earlier.

Occupancy merges overlapping intervals per station to avoid counting one station twice and divides occupied seconds by enabled station count and elapsed calendar hours (24-hour capacity, not opening hours). Historical enable/disable periods and operating schedules are not recorded. Average duration uses completed sessions started in the range. Positive point ledger entries include both automatic rewards and staff adjustments.

Charts: gold revenue/played-hours area chart with actual-point tooltips and an accessible value table; station-type donut; top-ten station bars. Day, 7-day, 30-day, and custom filters plus CSV export are included. Empty periods are zero-valued, not populated with demonstration data. The line interpolates between recorded values without exceeding adjacent values.

The database does not record game titles or launches. PC/PS5/Xbox/cinema distribution is available; game-specific rankings require future game tracking.

Validation: TypeScript, targeted ESLint, and diff whitespace checks. Transactional database fixtures verified authorization, receipts, linked-receipt deduplication, midnight overlap clipping, chart totals, and invalid ranges; fixtures rolled back. Browser checks loaded actual metrics, switched to the daily filter and hours chart, and verified the empty-day state.
