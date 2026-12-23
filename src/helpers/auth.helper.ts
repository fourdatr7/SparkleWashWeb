import {SignJWT,jwtVerify} from 'jose';
export const COOKIE='sw_admin_session';
function secret(){const value=process.env.JWT_SECRET;if(!value||new TextEncoder().encode(value).length<32)throw new Error('JWT_SECRET must contain at least 32 bytes');return new TextEncoder().encode(value)}
export async function signSession(userId:string,version=0){return new SignJWT({ver:version}).setProtectedHeader({alg:'HS256'}).setSubject(userId).setIssuedAt().setExpirationTime('8h').setIssuer('sparklewash-admin').setAudience('sparklewash-admin').sign(secret())}
export async function verifySessionDetails(token:string){const {payload}=await jwtVerify(token,secret(),{algorithms:['HS256'],issuer:'sparklewash-admin',audience:'sparklewash-admin'});if(!payload.sub||!Number.isInteger(payload.ver))throw new Error('Invalid session');return {id:payload.sub,version:payload.ver as number}}
export async function verifySession(token:string){return (await verifySessionDetails(token)).id}
