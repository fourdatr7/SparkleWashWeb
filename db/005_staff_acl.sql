ALTER TABLE users ADD COLUMN IF NOT EXISTS admin_name text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS admin_enabled boolean NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN IF NOT EXISTS admin_session_version integer NOT NULL DEFAULT 0;
ALTER TABLE admin_roles DROP CONSTRAINT IF EXISTS admin_roles_role_check;
ALTER TABLE admin_roles ADD CONSTRAINT admin_roles_role_check CHECK (role IN ('SUPER_ADMIN','OPS_MANAGER','FINANCE','SUB_ADMIN','STAFF'));
CREATE TABLE IF NOT EXISTS admin_permissions (
 user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 permission text NOT NULL CHECK(permission IN ('PARTNERS_READ','PARTNERS_WRITE','DOCUMENTS_REVIEW','SERVICES_READ','SERVICES_WRITE')),
 PRIMARY KEY(user_id,permission)
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_unique ON users (lower(email)) WHERE email IS NOT NULL;
