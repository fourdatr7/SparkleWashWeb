import {db} from './db';
export async function findAdminByEmail(email:string){const r=await db.query('SELECT u.id,u.email,u.password_hash,u.admin_session_version FROM users u WHERE lower(u.email)=lower($1) AND u.admin_enabled AND EXISTS (SELECT 1 FROM admin_roles r WHERE r.user_id=u.id)',[email]);return r.rows[0]}
export async function getAdminRoles(id:string){const r=await db.query('SELECT role FROM admin_roles WHERE user_id=$1',[id]);return r.rows.map(row=>row.role as string)}
