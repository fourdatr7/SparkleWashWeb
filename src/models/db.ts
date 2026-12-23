import {Pool} from 'pg';
const globalPool = globalThis as typeof globalThis & {dbPool?: Pool};
export const db = globalPool.dbPool ?? new Pool({connectionString:process.env.DATABASE_URL});
if(process.env.NODE_ENV !== 'production') globalPool.dbPool = db;