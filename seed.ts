import {Pool} from 'pg';
import {hash} from 'bcryptjs';
async function main() {
const email=process.env.DEMO_ADMIN_EMAIL, password=process.env.DEMO_ADMIN_PASSWORD;
if(!process.env.DATABASE_URL || !email || !password || password.length<12) throw new Error('Set DATABASE_URL, DEMO_ADMIN_EMAIL and a demo password of at least 12 characters');
const pool=new Pool({connectionString:process.env.DATABASE_URL});
const client=await pool.connect();
try {
 await client.query('BEGIN');
 // Seed identity is fixed: never overwrite an existing user or reset an existing password.
 const user=await client.query(`INSERT INTO users(id,email,password_hash) VALUES ('00000000-0000-4000-8000-000000000001',$1,$2)
 ON CONFLICT (id) DO NOTHING RETURNING id`,[email,await hash(password,12)]);
 const existing=await client.query(`SELECT id,email FROM users WHERE id='00000000-0000-4000-8000-000000000001'`);
 if(!existing.rows[0] || existing.rows[0].email!==email) throw new Error('Demo admin already exists with a different email; seed does not change existing accounts');
 await client.query(`INSERT INTO admin_roles(user_id,role) VALUES ($1,'SUPER_ADMIN') ON CONFLICT DO NOTHING`,[existing.rows[0].id]);
 await client.query(`INSERT INTO service_areas(id,name,city,tier,timezone,boundary,max_concurrent) VALUES ('00000000-0000-4000-8000-000000000002','Demo Bengaluru','Bengaluru','A','Asia/Kolkata',ST_GeogFromText('SRID=4326;POLYGON((77.55 12.95,77.65 12.95,77.65 13.05,77.55 13.05,77.55 12.95))'),5) ON CONFLICT (id) DO NOTHING`);
 await client.query(`INSERT INTO services(id,name,duration_min,waterless) VALUES ('00000000-0000-4000-8000-000000000003','Exterior foam wash',45,false) ON CONFLICT (id) DO NOTHING`);
 await client.query(`INSERT INTO partners(id,name,phone,active,kyc_status,water_tank) VALUES ('00000000-0000-4000-8000-000000000004','Demo Partner','+910000000000',true,'PENDING',true) ON CONFLICT (id) DO NOTHING`);
 await client.query(`INSERT INTO partner_areas(partner_id,service_area_id) VALUES ('00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000002') ON CONFLICT DO NOTHING`);
 await client.query(`INSERT INTO partner_categories(partner_id,category) VALUES ('00000000-0000-4000-8000-000000000004','SEDAN') ON CONFLICT DO NOTHING`);
 await client.query(`INSERT INTO area_hours(service_area_id,weekday,opens,closes) SELECT '00000000-0000-4000-8000-000000000002',d,'09:00','18:00' FROM generate_series(0,6) d ON CONFLICT DO NOTHING`);
 await client.query('COMMIT');console.log(user.rowCount ? 'Demo data created.' : 'Demo data already present; existing password unchanged.');
} catch(e) {await client.query('ROLLBACK');throw e} finally {client.release();await pool.end()}

}
main().catch(error => { console.error('Seed failed:', error); process.exitCode = 1; });
