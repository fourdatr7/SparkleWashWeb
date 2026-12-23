import {isAllowedOrigin} from '@/helpers/origin.helper';
import {z} from 'zod';
import {compare} from 'bcryptjs';
import {findAdminByEmail} from '@/models/admin.model';
import {COOKIE,signSession} from '@/helpers/auth.helper';
import {error,ok} from '@/helpers/response.helper';
const login=z.object({email:z.string().email().max(254),password:z.string().min(1).max(128)}).strict();
export async function POST(request:Request){
 const origin=request.headers.get('origin'); if(!isAllowedOrigin(origin,process.env.NEXT_PUBLIC_APP_URL,process.env.NODE_ENV)) return error('FORBIDDEN','Invalid origin',403);
 let input;try{input=login.parse(await request.json())}catch{return error('INVALID_INPUT','Enter a valid email and password',400)}
 let user;
 try { user=await findAdminByEmail(input.email) } catch (cause) { console.error('Admin login database query failed', cause); return error('DATABASE_UNAVAILABLE','Unable to access the database. Check server configuration.',503) }
  const hash=user?.password_hash || '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6Ttx.6wJ3E8yDyrXZlVFqC6YJx3nG';
 if(!await compare(input.password,hash) || !user) return error('INVALID_CREDENTIALS','Invalid email or password',401);
 const response=ok({email:user.email});response.cookies.set(COOKIE,await signSession(user.id,user.admin_session_version),{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/',maxAge:28800});return response;
}