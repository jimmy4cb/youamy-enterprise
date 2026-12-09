ALTER TABLE yel.admin_users
  ADD COLUMN IF NOT EXISTS auth_user_id UUID
  REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS admin_users_auth_user_id_idx
  ON yel.admin_users (auth_user_id);

ALTER TABLE yel.admin_users
  ALTER COLUMN password_hash DROP NOT NULL;

DELETE FROM yel.admin_sessions;
DELETE FROM yel.admin_pending_logins;
DELETE FROM yel.admin_password_resets;
