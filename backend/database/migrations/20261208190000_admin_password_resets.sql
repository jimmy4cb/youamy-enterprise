CREATE TABLE IF NOT EXISTS yel.admin_password_resets (
  token_hash VARCHAR(64) PRIMARY KEY,
  user_id BIGINT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fk_admin_password_resets_user FOREIGN KEY (user_id)
    REFERENCES yel.admin_users(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS admin_password_resets_user_idx
  ON yel.admin_password_resets (user_id);
CREATE INDEX IF NOT EXISTS admin_password_resets_expires_idx
  ON yel.admin_password_resets (expires_at);
