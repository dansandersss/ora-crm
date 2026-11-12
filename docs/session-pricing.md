# Session pricing

All station types use 25 MDL for a started half-hour, discounted to 45 MDL for a full hour. Examples: 15/30 minutes = 25 MDL; 60 = 45; 90 = 70; 120 = 90; 180 = 135; 240 = 180. Additional time purchases are charged as separate purchases.

The database stores the quoted price on gaming_sessions.price_mdl. The insert trigger sets the initial price, extensions add the extension price, and early completion preserves the booked price. Cancelled sessions have zero quoted price. Prepaid redemption has zero cash collected at redemption; the session quote still reflects the gaming time supplied.

Historical test sessions were assigned calculated quotes without creating paid receipts. The client history labels missing payment records explicitly. Recorded time purchases are included in received amounts from the adjustment audit ledger, alongside existing session_payments. Prices and actual received amounts are separate values.

The preset flow selects a fixed option, shows Confirm, then opens a read-only confirmation. Only Custom opens editable amounts. Both client and database calculate time prices. Duplicate retries use the same request ID.

Historical hour and milestone points with no session reference are attributed by earned timestamps within the user's completed sessions. Explicit session references take precedence. Point balances and transaction entries are unchanged; account-only adjustments remain account-only. The current user's seven sessions account for 220 points.

Database changes are documented in applied order: ora-history-v2.sql, ora-session-pricing.sql, ora-history-with-prices.sql. Existing get_crm_client_history remains compatible for other consumers.
