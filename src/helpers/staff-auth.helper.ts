import {requireAdmin} from '@/helpers/admin-auth.helper';import {isAllowedOrigin} from '@/helpers/origin.helper';
export async function staffAccess(request:Request,write=false){if(write&&!isAllowedOrigin(request.headers.get('origin'),process.env.NEXT_PUBLIC_APP_URL,process.env.NODE_ENV))throw new Error('Invalid origin');return requireAdmin(['SUPER_ADMIN'])}
