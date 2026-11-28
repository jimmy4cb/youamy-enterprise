CREATE TABLE yel.product_images (
  id UUID PRIMARY KEY,
  content_type TEXT NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp', 'image/gif')),
  image_data BYTEA NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes BETWEEN 1 AND 5242880),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE yel.product_images ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON yel.product_images TO yel_admin_super, yel_admin_listings;

CREATE POLICY yel_admin_super_product_images_all
  ON yel.product_images
  FOR ALL TO yel_admin_super
  USING (true)
  WITH CHECK (true);

CREATE POLICY yel_admin_listings_product_images_insert
  ON yel.product_images
  FOR INSERT TO yel_admin_listings
  WITH CHECK (true);