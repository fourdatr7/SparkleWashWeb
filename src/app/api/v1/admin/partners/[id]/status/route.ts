import {partnerAccess} from '@/helpers/partner-auth.helper';
import {ok,error} from '@/helpers/response.helper';
import {db} from '@/models/db';
import {z} from 'zod';
const schema=z.object({active:z.boolean()}).strict();
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){
 let admin;try{admin=await partnerAccess(request,true)}catch{return error('FORBIDDEN','Access denied',403)}
 const {id}=await params;let input;try{z.string().uuid().parse(id);input=schema.parse(await request.json())}catch{return error('INVALID_INPUT','Invalid partner status',400)}
 const client=await db.connect();try{await client.query('BEGIN');const before=await client.query('SELECT active FROM partners WHERE id=$1 FOR UPDATE',[id]);if(!before.rowCount){await client.query('ROLLBACK');return error('NOT_FOUND','Partner not found',404)}if(before.rows[0].active!==input.active){await client.query('UPDATE partners SET active=$2 WHERE id=$1',[id,input.active]);await client.query(`INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,before_data,after_data) VALUES($1,'UPDATE_STATUS','partner',$2,$3::jsonb,$4::jsonb)`,[admin.id,id,JSON.stringify({active:before.rows[0].active}),JSON.stringify({active:input.active})])}await client.query('COMMIT');return ok({id,active:input.active})}catch{await client.query('ROLLBACK');return error('SAVE_FAILED','Could not update partner status',500)}finally{client.release()}
}
