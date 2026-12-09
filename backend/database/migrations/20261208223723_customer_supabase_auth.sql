ALTER TABLE yel.customers
  ADD COLUMN IF NOT EXISTS auth_user_id UUID
  REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS customers_auth_user_id_idx
  ON yel.customers (auth_user_id)
  WHERE auth_user_id IS NOT NULL;

ALTER TABLE yel.customers
  ALTER COLUMN password_hash DROP NOT NULL;
