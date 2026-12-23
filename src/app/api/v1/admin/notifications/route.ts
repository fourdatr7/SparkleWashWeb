import {requireAdmin} from '@/helpers/admin-auth.helper';
import {ok,error} from '@/helpers/response.helper';
import {db} from '@/models/db';
export async function GET(){let admin;try{admin=await requireAdmin()}catch{return error('UNAUTHORIZED','Authentication required',401)}try{const result=await db.query(`SELECT id,event_type,payload,created_at,read_at FROM notifications WHERE recipient_type='ADMIN' AND recipient_id=$1 ORDER BY created_at DESC LIMIT 50`,[admin.id]);return ok({notifications:result.rows})}catch{console.error('Unable to load admin notifications');return error('UNAVAILABLE','Notifications are temporarily unavailable',503)}}
