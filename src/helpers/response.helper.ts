import {NextResponse} from 'next/server';
export function ok(data:unknown,status=200){return NextResponse.json({data,request_id:crypto.randomUUID()},{status})}
export function error(code:string,message:string,status:number){return NextResponse.json({error:{code,message},request_id:crypto.randomUUID()},{status})}