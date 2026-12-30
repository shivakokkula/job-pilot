CREATE TABLE IF NOT EXISTS gmail_connections (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, encrypted_token TEXT NOT NULL, created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS gmail_oauth_attempts (state_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, verifier TEXT NOT NULL, expires_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS gmail_deliveries (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, dedup_key TEXT NOT NULL, status TEXT NOT NULL, message_id TEXT, created_at INTEGER NOT NULL, PRIMARY KEY(user_id,dedup_key));
