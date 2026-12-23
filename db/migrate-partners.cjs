const fs = require('node:fs');
const { Client } = require('pg');
(async () => {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing');
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query(fs.readFileSync('db/002_partner_documents.sql', 'utf8').replace(/^\uFEFF/, ''));
    await client.query('COMMIT');
    console.log('Partner document schema applied successfully.');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { await client.end(); }
})().catch(error => { console.error('Partner schema setup failed:', error.message); process.exitCode = 1; });
