import { Pool } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const companySlug = process.env.DASHBOARD_SEED_COMPANY_SLUG || 'empresa-ana';

async function seedDashboard() {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const companies = await client.query(`
      SELECT id
      FROM companies
      WHERE slug = $1
    `, [companySlug]);
    if (companies.rowCount !== 1) {
      throw new Error(`Demo company "${companySlug}" does not exist.`);
    }

    const resumes = await client.query(`
      WITH month_starts AS (
        SELECT month_start,
               ROW_NUMBER() OVER (ORDER BY month_start)::int AS month_index
        FROM generate_series(
          date_trunc('month', CURRENT_DATE) - INTERVAL '11 months',
          date_trunc('month', CURRENT_DATE),
          INTERVAL '1 month'
        ) AS month_start
      ),
      month_data AS (
        SELECT month_start,
               month_index,
               (ARRAY[3, 5, 2, 6, 4, 8, 3, 7, 5, 9, 4, 6])[month_index] AS application_count
        FROM month_starts
      ),
      demo_companies AS (
        SELECT id, slug
        FROM companies
        WHERE slug = $1
      ),
      demo_applications AS (
        SELECT c.id AS company_id,
               c.slug,
               m.month_start,
               m.month_index,
               candidate_number
        FROM demo_companies c
        CROSS JOIN month_data m
        CROSS JOIN LATERAL generate_series(1, m.application_count) AS candidate_number
      )
      INSERT INTO resumes (
        full_name, email, role, experience_years, score, status, skills, analysis, company_id, created_at
      )
      SELECT 'Candidato demonstração ' || month_index || '-' || candidate_number,
             'dashboard-demo-v1-' || slug || '-' || to_char(month_start, 'YYYYMM') || '-' || candidate_number || '@example.invalid',
             'Pessoa Desenvolvedora',
             (candidate_number + month_index) % 8,
             65 + ((candidate_number * 7 + month_index) % 36),
             'Em análise',
             ARRAY['SQL', 'React'],
             'Registro demonstrativo do gráfico.',
             company_id,
             CASE
               WHEN month_start = date_trunc('month', CURRENT_DATE) THEN CURRENT_DATE + INTERVAL '12 hours'
               ELSE month_start + ((candidate_number * 3 + month_index) % 20) * INTERVAL '1 day' + INTERVAL '12 hours'
             END
      FROM demo_applications d
      WHERE NOT EXISTS (
        SELECT 1
        FROM resumes existing
        WHERE existing.email = 'dashboard-demo-v1-' || d.slug || '-' || to_char(d.month_start, 'YYYYMM') || '-' || d.candidate_number || '@example.invalid'
      )
    `, [companySlug]);

    const analyses = await client.query(`
      WITH month_starts AS (
        SELECT month_start,
               ROW_NUMBER() OVER (ORDER BY month_start)::int AS month_index
        FROM generate_series(
          date_trunc('month', CURRENT_DATE) - INTERVAL '11 months',
          date_trunc('month', CURRENT_DATE),
          INTERVAL '1 month'
        ) AS month_start
      ),
      month_data AS (
        SELECT month_start,
               month_index,
               (ARRAY[4, 3, 6, 2, 7, 5, 4, 8, 3, 6, 9, 5])[month_index] AS analysis_count
        FROM month_starts
      ),
      demo_companies AS (
        SELECT id, slug
        FROM companies
        WHERE slug = $1
      )
      INSERT INTO activity_logs (company_id, action, details, created_at)
      SELECT c.id,
             'analysis_completed',
             jsonb_build_object(
               'quantity', m.analysis_count,
               'tokens_total', m.analysis_count * 1200,
               'tempo_total', m.analysis_count * 4.5,
               'seed_key', 'dashboard-demo-v1-' || c.slug || '-' || to_char(m.month_start, 'YYYYMM')
             )::text,
             CASE
               WHEN m.month_start = date_trunc('month', CURRENT_DATE) THEN CURRENT_DATE + INTERVAL '12 hours'
               ELSE m.month_start + ((m.month_index * 2) % 20) * INTERVAL '1 day' + INTERVAL '12 hours'
             END
      FROM demo_companies c
      CROSS JOIN month_data m
      WHERE NOT EXISTS (
        SELECT 1
        FROM activity_logs existing
        WHERE existing.company_id = c.id
          AND existing.action = 'analysis_completed'
          AND existing.details LIKE '%dashboard-demo-v1-' || c.slug || '-' || to_char(m.month_start, 'YYYYMM') || '%'
      )
    `, [companySlug]);

    const analysisBackfill = await client.query(`
      WITH month_starts AS (
        SELECT month_start,
               ROW_NUMBER() OVER (ORDER BY month_start)::int AS month_index
        FROM generate_series(
          date_trunc('month', CURRENT_DATE) - INTERVAL '11 months',
          date_trunc('month', CURRENT_DATE),
          INTERVAL '1 month'
        ) AS month_start
      ),
      targets AS (
        SELECT *
        FROM (VALUES
          (1, 900), (2, 960), (3, 925), (4, 1000),
          (5, 950), (6, 890), (7, 1025), (8, 930),
          (9, 975), (10, 1000), (11, 905), (12, 960)
        ) AS monthly_targets(month_index, target_analyses)
      ),
      monthly_totals AS (
        SELECT c.id AS company_id,
               c.slug,
               m.month_start,
               m.month_index,
               t.target_analyses,
               COALESCE(SUM(
                 CASE
                   WHEN a.id IS NULL THEN 0
                   WHEN a.details IS NOT NULL AND a.details ~ '"quantity"' THEN (a.details::jsonb->>'quantity')::int
                   ELSE 1
                 END
               ), 0)::int AS current_analyses
        FROM companies c
        CROSS JOIN month_starts m
        JOIN targets t ON t.month_index = m.month_index
        LEFT JOIN activity_logs a
          ON a.company_id = c.id
          AND a.action = 'analysis_completed'
          AND date_trunc('month', a.created_at) = m.month_start
        WHERE c.slug = $1
        GROUP BY c.id, c.slug, m.month_start, m.month_index, t.target_analyses
      )
      INSERT INTO activity_logs (company_id, action, details, created_at)
      SELECT company_id,
             'analysis_completed',
             jsonb_build_object(
               'quantity', target_analyses - current_analyses,
               'tokens_total', (target_analyses - current_analyses) * 1200,
               'tempo_total', (target_analyses - current_analyses) * 4.5,
               'seed_key', 'dashboard-demo-v2-' || slug || '-' || to_char(month_start, 'YYYYMM')
             )::text,
             CASE
               WHEN month_start = date_trunc('month', CURRENT_DATE) THEN CURRENT_DATE + INTERVAL '12 hours'
               ELSE month_start + ((month_index * 3) % 20) * INTERVAL '1 day' + INTERVAL '12 hours'
             END
      FROM monthly_totals
      WHERE current_analyses < target_analyses
        AND NOT EXISTS (
          SELECT 1
          FROM activity_logs existing
          WHERE existing.company_id = monthly_totals.company_id
            AND existing.action = 'analysis_completed'
            AND existing.details LIKE '%dashboard-demo-v2-' || monthly_totals.slug || '-' || to_char(monthly_totals.month_start, 'YYYYMM') || '%'
        )
    `, [companySlug]);

    await client.query('COMMIT');
    console.log(`Dashboard seed complete for ${companySlug}: ${resumes.rowCount} resumes and ${analyses.rowCount + analysisBackfill.rowCount} analysis logs inserted.`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

seedDashboard()
  .catch((error) => {
    console.error('Failed to seed dashboard data:', error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
