import { Pool } from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

async function init() {
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(schema);
  await pool.query(`
    INSERT INTO users (name, email, password_hash, role, department, phone)
    VALUES (
      'Ana Ribeiro',
      'ana.ribeiro@empresa.com.br',
      '5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8',
      'recruiter',
      'Recursos Humanos',
      '+55 11 98765-4321'
    )
    ON CONFLICT (email) DO UPDATE SET
      name = EXCLUDED.name,
      password_hash = EXCLUDED.password_hash,
      role = EXCLUDED.role,
      department = EXCLUDED.department,
      phone = EXCLUDED.phone;
  `);
  console.log('Database initialized');
  await pool.end();
}

init().catch((err) => {
  console.error(err);
  process.exit(1);
});
