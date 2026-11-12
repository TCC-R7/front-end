import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { Pool } from 'pg';
import crypto from 'crypto';

dotenv.config();

const app = express();
const port = process.env.PORT || 3001;

app.use(cors());
// allow larger JSON bodies for base64 PDF uploads
app.use(express.json({ limit: '50mb' }));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

function hashPassword(password) {
  return crypto.createHash('sha256').update(password).digest('hex');
}

function getAuthenticatedUserId(req) {
  return req.get('X-User-Id') || req.query.user_id || null;
}

async function resolveTenant(req, res, next) {
  const userId = getAuthenticatedUserId(req);
  if (!userId) return res.status(401).json({ message: 'Usuário não autenticado' });
  try {
    const result = await pool.query('SELECT id, company_id FROM users WHERE id = $1', [userId]);
    if (!result.rowCount || !result.rows[0].company_id) return res.status(403).json({ message: 'Empresa do usuário não configurada' });
    req.userId = result.rows[0].id;
    req.companyId = result.rows[0].company_id;
    next();
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao identificar empresa' });
  }
}

async function extractPdfText(buffer) {
  try {
    const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.js');
    pdfjsLib.GlobalWorkerOptions.disableWorker = true;

    const typedArray = new Uint8Array(buffer);
    const loadingTask = pdfjsLib.getDocument({ data: typedArray });
    const pdf = await loadingTask.promise;
    const pageCount = Math.min(pdf.numPages, 5);

    let extractedText = '';
    for (let pageIndex = 1; pageIndex <= pageCount; pageIndex += 1) {
      const page = await pdf.getPage(pageIndex);
      const textContent = await page.getTextContent();
      const pageText = textContent.items.map((item) => item.str).join(' ').trim();
      if (pageText) {
        extractedText += `${pageText}\n\n`;
      }
    }

    return extractedText.trim();
  } catch (error) {
    console.warn('PDF text extraction failed:', error.message || error);
    return '';
  }
}

async function ocrPdfBuffer(buffer) {
  try {
    const [{ createCanvas }, { createWorker }, pdfjsLib] = await Promise.all([
      import('canvas'),
      import('tesseract.js'),
      import('pdfjs-dist/legacy/build/pdf.js'),
    ]);

    pdfjsLib.GlobalWorkerOptions.disableWorker = true;

    const typedArray = new Uint8Array(buffer);
    const loadingTask = pdfjsLib.getDocument({ data: typedArray });
    const pdf = await loadingTask.promise;
    const pageCount = Math.min(pdf.numPages, 5);
    let worker;
    try {
      worker = await createWorker('por', 1, { logger: () => {} });
    } catch (_error) {
      worker = await createWorker('eng', 1, { logger: () => {} });
    }

    let extractedText = '';
    for (let pageIndex = 1; pageIndex <= pageCount; pageIndex += 1) {
      const page = await pdf.getPage(pageIndex);
      const viewport = page.getViewport({ scale: 2.0 });
      const canvas = createCanvas(viewport.width, viewport.height);
      const ctx = canvas.getContext('2d');
      await page.render({ canvasContext: ctx, viewport }).promise;
      const imageBuffer = canvas.toBuffer('image/png');
      const { data } = await worker.recognize(imageBuffer);
      if (data && data.text) {
        extractedText += `${data.text}\n\n`;
      }
    }

    await worker.terminate();
    return extractedText.trim();
  } catch (error) {
    console.error('OCR fallback error:', error);
    return '';
  }
}

function extractCpf(text) {
  const cpfMatch = text.match(/(?:\d{3}[.\s]?\d{3}[.\s]?\d{3}[-\s]?\d{2})/);
  return cpfMatch ? cpfMatch[0].replace(/\s/g, '') : null;
}

function extractTechnicalSkills(text, providedSkills = []) {
  const normalizedText = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const knownSkills = [
    'JavaScript', 'TypeScript', 'React', 'Node.js', 'Python', 'Java', 'C#',
    'SQL', 'PostgreSQL', 'MySQL', 'MongoDB', 'AWS', 'Docker', 'Kubernetes',
    'Git', 'GitHub', 'HTML', 'CSS', 'Figma', 'Power BI', 'Excel', 'Scrum',
    'Kanban', 'REST API', 'Machine Learning', 'TensorFlow', 'Linux',
  ];
  const detectedSkills = knownSkills.filter((skill) => {
    const normalizedSkill = skill.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    return normalizedText.includes(normalizedSkill);
  });
  return [...new Set([...providedSkills, ...detectedSkills])];
}

app.get('/health', (_req, res) => {
  res.json({ ok: true, message: 'R7 API online' });
});

app.post('/auth/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: 'E-mail e senha são obrigatórios' });
  }

  try {
    const result = await pool.query(`
      SELECT u.*, c.name AS company_name
      FROM users u
      JOIN companies c ON c.id = u.company_id
      WHERE u.email = $1
    `, [email]);
    const user = result.rows[0];

    if (!user) {
      return res.status(401).json({ message: 'Credenciais inválidas' });
    }

    const valid = hashPassword(password) === user.password_hash;
    if (!valid) {
      return res.status(401).json({ message: 'Credenciais inválidas' });
    }

    res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      department: user.department,
      companyName: user.company_name,
      phone: user.phone,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao autenticar' });
  }
});

app.use(resolveTenant);

app.get('/dashboard', async (req, res) => {
  try {
    const [jobsResult, applicationsResult, applicationsByMonthResult, analysesResult, analysesByMonthResult, tokensResult] = await Promise.all([
      pool.query('SELECT COUNT(*)::int AS total_jobs FROM jobs WHERE status = $1 AND company_id = $2', ['Ativa', req.companyId]),
      pool.query('SELECT COUNT(*)::int AS total_applications FROM resumes WHERE company_id = $1', [req.companyId]),
      pool.query(`
        SELECT TO_CHAR(month_start, 'YYYY-MM') AS month, COUNT(r.id)::int AS value
        FROM generate_series(date_trunc('month', CURRENT_DATE) - INTERVAL '11 months', date_trunc('month', CURRENT_DATE), INTERVAL '1 month') AS month_start
        LEFT JOIN resumes r ON date_trunc('month', r.created_at) = month_start AND r.company_id = $1
        GROUP BY month_start
        ORDER BY month_start
      `, [req.companyId]),
      pool.query(`
        SELECT COALESCE(SUM(CASE WHEN details IS NOT NULL AND details ~ '"quantity"' THEN (details::jsonb->>'quantity')::int ELSE 1 END), 0)::int AS total_analyses
        FROM activity_logs
        WHERE action = 'analysis_completed' AND company_id = $1
      `, [req.companyId]),
      pool.query(`
        SELECT TO_CHAR(month_start, 'YYYY-MM') AS month,
               COALESCE(SUM(
                 CASE
                   WHEN a.id IS NULL THEN 0
                   WHEN a.details IS NOT NULL AND a.details ~ '"quantity"' THEN (a.details::jsonb->>'quantity')::int
                   ELSE 1
                 END
               ), 0)::int AS value
        FROM generate_series(date_trunc('month', CURRENT_DATE) - INTERVAL '11 months', date_trunc('month', CURRENT_DATE), INTERVAL '1 month') AS month_start
        LEFT JOIN activity_logs a
          ON date_trunc('month', a.created_at) = month_start
          AND a.action = 'analysis_completed'
          AND a.company_id = $1
        GROUP BY month_start
        ORDER BY month_start
      `, [req.companyId]),
      pool.query(`
        SELECT
          COALESCE(SUM(CASE WHEN details IS NOT NULL AND details ~ '"tokens_total"' THEN (details::jsonb->>'tokens_total')::bigint ELSE 0 END), 0)::bigint AS total_tokens,
          COALESCE(SUM(CASE WHEN details IS NOT NULL AND details ~ '"tempo_total"' THEN (details::jsonb->>'tempo_total')::numeric ELSE 0 END), 0)::numeric AS total_analysis_time
        FROM activity_logs
        WHERE action = 'analysis_completed' AND company_id = $1
      `, [req.companyId]),
    ]);

    res.json({
      jobsActive: jobsResult.rows[0].total_jobs,
      applicationsTotal: applicationsResult.rows[0].total_applications,
      applicationsByMonth: applicationsByMonthResult.rows,
      analysesTotal: analysesResult.rows[0].total_analyses,
      analysesByMonth: analysesByMonthResult.rows,
      tokensUsed: Number(tokensResult.rows[0].total_tokens),
      analysisTimeTotal: Number(tokensResult.rows[0].total_analysis_time),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao carregar dashboard' });
  }
});

app.post('/activity-logs', async (req, res) => {
  const { action, details } = req.body;

  if (!action) {
    return res.status(400).json({ message: 'Ação é obrigatória' });
  }

  try {
    await pool.query(
      'INSERT INTO activity_logs (user_id, company_id, action, details) VALUES ($1, $2, $3, $4)',
      [req.userId, req.companyId, action, typeof details === 'string' ? details : JSON.stringify(details || {})],
    );
    res.status(201).json({ ok: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao registrar atividade' });
  }
});

app.get('/jobs', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT id, title, department AS dept, location, contract_type AS type, work_regime AS regime, status, applicants_count AS applicants, TO_CHAR(deadline, 'DD Mon YYYY') AS deadline, description, requirements
      FROM jobs
      WHERE status IN ('Ativa', 'Finalizada') AND company_id = $1
      ORDER BY created_at DESC
    `, [req.companyId]);
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao carregar vagas' });
  }
});

app.get('/jobs/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const result = await pool.query(`
      SELECT id, title, department AS dept, location, contract_type AS type, work_regime AS regime, status, applicants_count AS applicants, TO_CHAR(deadline, 'DD Mon YYYY') AS deadline, description, requirements
      FROM jobs
      WHERE id = $1 AND company_id = $2
    `, [id, req.companyId]);

    if (result.rowCount === 0) {
      return res.status(404).json({ message: 'Vaga não encontrada' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao carregar vaga' });
  }
});

app.put('/jobs/:id', async (req, res) => {
  const { id } = req.params;
  const { title, dept, location, type, regime, description, requirements, status } = req.body;

  if (!title || !dept || !location) {
    return res.status(400).json({ message: 'Título, departamento e localização são obrigatórios' });
  }

  try {
    const result = await pool.query(`
      UPDATE jobs
      SET title = $1,
          department = $2,
          location = $3,
          contract_type = $4,
          work_regime = $5,
          description = $6,
          requirements = $7,
          status = $8,
          updated_at = NOW()
      WHERE id = $9 AND company_id = $10
      RETURNING id, title, department AS dept, location, contract_type AS type, work_regime AS regime, status, applicants_count AS applicants, TO_CHAR(deadline, 'DD Mon YYYY') AS deadline, description, requirements
    `, [title, dept, location, type || 'CLT', regime || 'Presencial', description || '', requirements || '', status || 'Ativa', id, req.companyId]);

    if (result.rowCount === 0) {
      return res.status(404).json({ message: 'Vaga não encontrada' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao atualizar vaga' });
  }
});

app.post('/jobs/:id/finalize', async (req, res) => {
  try {
    const result = await pool.query(`
      UPDATE jobs
      SET status = 'Finalizada', updated_at = NOW()
      WHERE id = $1 AND company_id = $2
      RETURNING id, title, department AS dept, location, contract_type AS type, work_regime AS regime, status, applicants_count AS applicants, TO_CHAR(deadline, 'DD Mon YYYY') AS deadline, description, requirements
    `, [req.params.id, req.companyId]);

    if (!result.rowCount) {
      return res.status(404).json({ message: 'Vaga não encontrada' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao finalizar vaga' });
  }
});

app.delete('/jobs/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const result = await pool.query('DELETE FROM jobs WHERE id = $1 AND company_id = $2 RETURNING id', [id, req.companyId]);

    if (result.rowCount === 0) {
      return res.status(404).json({ message: 'Vaga não encontrada' });
    }

    res.status(204).send();
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao excluir vaga' });
  }
});

app.post('/jobs', async (req, res) => {
  const { title, dept, location, type, regime, description, requirements } = req.body;

  if (!title || !dept || !location) {
    return res.status(400).json({ message: 'Título, departamento e localização são obrigatórios' });
  }

  try {
    const result = await pool.query(`
      INSERT INTO jobs (title, department, location, contract_type, work_regime, description, requirements, status, created_by, company_id)
      VALUES ($1, $2, $3, $4, $5, $6, $7, 'Ativa', $8, $9)
      RETURNING id, title, department AS dept, location, contract_type AS type, work_regime AS regime, description, requirements, status, applicants_count AS applicants, TO_CHAR(deadline, 'DD Mon YYYY') AS deadline
    `, [title, dept, location, type || 'CLT', regime || 'Presencial', description || '', requirements || '', req.userId, req.companyId]);

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao criar vaga' });
  }
});

app.get('/resumes', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT r.id, r.full_name AS name, r.cpf, r.role, r.score, j.title AS job, CONCAT(r.experience_years, ' anos') AS exp, r.skills, r.email, r.analysis, r.extracted_text AS "extractedText", (r.pdf_data IS NOT NULL) AS "hasFile"
      FROM resumes r
      LEFT JOIN jobs j ON j.id = r.job_id
      WHERE r.company_id = $1
      ORDER BY r.created_at DESC
    `, [req.companyId]);
    const rows = result.rows.map((row) => ({ ...row, analysis: row.analysis ?? '' }));
    res.json(rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao carregar currículos' });
  }
});

app.delete('/resumes/:id', async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM resumes WHERE id = $1 AND company_id = $2 RETURNING id', [req.params.id, req.companyId]);

    if (!result.rowCount) {
      return res.status(404).json({ message: 'Currículo não encontrado' });
    }

    res.status(204).send();
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao excluir currículo' });
  }
});

app.get('/resumes/:id/file', async (req, res) => {
  try {
    const result = await pool.query('SELECT original_name, pdf_data FROM resumes WHERE id = $1 AND company_id = $2', [req.params.id, req.companyId]);
    if (!result.rowCount) return res.status(404).json({ message: 'Currículo não encontrado' });
    if (!result.rows[0].pdf_data) return res.status(404).json({ message: 'Arquivo PDF não disponível' });
    res.type('application/pdf').set('Content-Disposition', `inline; filename="${result.rows[0].original_name || 'curriculo.pdf'}"`).send(result.rows[0].pdf_data);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao carregar currículo' });
  }
});

app.put('/resumes/:id/analysis', async (req, res) => {
  const { analysis, score } = req.body;
  if (!analysis || typeof analysis !== 'object') return res.status(400).json({ message: 'Análise inválida' });
  try {
    const numericScore = Number(score);
    const normalizedScore = Number.isFinite(numericScore) ? Math.round(numericScore) : null;
    const result = await pool.query(
      'UPDATE resumes SET analysis = $1, score = COALESCE($2, score), updated_at = NOW() WHERE id = $3 AND company_id = $4 RETURNING id',
      [JSON.stringify(analysis), normalizedScore, req.params.id, req.companyId],
    );
    if (!result.rowCount) return res.status(404).json({ message: 'Currículo não encontrado' });
    res.json({ ok: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao salvar análise do currículo' });
  }
});

app.post('/resumes', async (req, res) => {
  const { fullName, cpf, email, role, experienceYears, score, jobId, skills, fileBase64, originalName } = req.body;

  // Basic validation: if no fileBase64 provided, require minimal fields
  if (!fileBase64 && (!fullName || !email || !role)) {
    return res.status(400).json({ message: 'Nome, e-mail e função são obrigatórios' });
  }

  let extractedText = '';
  let detectedEmail = email;
  let detectedName = fullName;
  let detectedCpf = cpf || null;
  let detectedRole = role;

  if (fileBase64) {
    try {
      const buffer = Buffer.from(fileBase64, 'base64');
      // dynamic import so server doesn't crash if pdf-parse is not installed
      try {
        const pdfModule = await import('pdf-parse');
        const data = await pdfModule.default(buffer);
        extractedText = (data && data.text) ? data.text : '';

        if (!extractedText.trim()) {
          extractedText = await extractPdfText(buffer);
        }

        if (!extractedText.trim()) {
          extractedText = await ocrPdfBuffer(buffer);
        }

        if (!detectedCpf) detectedCpf = extractCpf(extractedText);

        // simple email detection
        const emailMatch = extractedText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
        if (emailMatch && !detectedEmail) detectedEmail = emailMatch[0];

        // try to pick first non-empty lines as name/role hints
        const lines = extractedText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        if (!detectedName && lines.length) detectedName = lines[0].split(' ').slice(0, 4).join(' ');
        if (!detectedRole && lines.length > 1) detectedRole = lines[1].slice(0, 80);
      } catch (impErr) {
        console.warn('pdf-parse failed or is unavailable:', impErr.message || impErr);
        extractedText = await extractPdfText(buffer);

        if (!extractedText.trim()) {
          extractedText = await ocrPdfBuffer(buffer);
        }
      }

      if (!extractedText.trim()) {
        console.warn('No text extracted from PDF after OCR fallback');
      }
    } catch (err) {
      console.error('Erro ao processar arquivo PDF:', err);
    }
  }

  if (extractedText.trim()) {
    const emailMatch = extractedText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    const lines = extractedText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    if (!detectedEmail && emailMatch) detectedEmail = emailMatch[0];
    if (!detectedCpf) detectedCpf = extractCpf(extractedText);
    if (!detectedName && lines.length) detectedName = lines[0].split(' ').slice(0, 4).join(' ');
    if (!detectedRole && lines.length > 1) detectedRole = lines[1].slice(0, 80);
  }

  try {
    let scopedJobId = jobId || null;
    if (scopedJobId) {
      const jobResult = await pool.query('SELECT id FROM jobs WHERE id = $1 AND company_id = $2', [scopedJobId, req.companyId]);
      scopedJobId = jobResult.rowCount ? scopedJobId : null;
    }
    // ensure email is not null to satisfy DB NOT NULL constraint
    if (!detectedEmail) {
      try {
        const namePart = (detectedName || 'usuario').toString().replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 20) || 'usuario';
        detectedEmail = `${namePart}@nao-informado.local`;
      } catch (e) {
        detectedEmail = 'nao-informado@r7.local';
      }
    }

    if (!detectedCpf) detectedCpf = extractCpf(extractedText);
    const detectedSkills = extractTechnicalSkills(extractedText, Array.isArray(skills) ? skills : []);

    const result = await pool.query(`
      INSERT INTO resumes (full_name, cpf, email, role, experience_years, score, job_id, skills, analysis, original_name, pdf_data, extracted_text, company_id)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NULL, $9, $10, $11, $12)
      RETURNING id, full_name AS name, cpf, role, score, job_id, skills, email, COALESCE(analysis, '') AS analysis, extracted_text AS "extractedText", (pdf_data IS NOT NULL) AS "hasFile"
    `, [detectedName || 'Nome não informado', detectedCpf, detectedEmail, detectedRole || 'Cargo não informado', experienceYears || 0, score || 0, scopedJobId, detectedSkills, originalName || 'curriculo.pdf', fileBase64 ? Buffer.from(fileBase64, 'base64') : null, extractedText, req.companyId]);

    const row = { ...result.rows[0], analysis: result.rows[0].analysis ?? '' };
    console.log('INSERT ROW', row);
    res.status(201).json(row);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao salvar currículo' });
  }
});

app.get('/profile', async (req, res) => {
  const userId = getAuthenticatedUserId(req);
  if (!userId) return res.status(401).json({ message: 'Usuário não autenticado' });
  try {
    const result = await pool.query(`
      SELECT u.id, u.name, u.email, u.role, u.department, u.phone, c.name AS company_name
      FROM users u
      JOIN companies c ON c.id = u.company_id
      WHERE u.id = $1
    `, [userId]);
    if (!result.rowCount) return res.status(404).json({ message: 'Usuário não encontrado' });
    res.json({ ...result.rows[0], companyName: result.rows[0].company_name });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao carregar perfil' });
  }
});

app.put('/profile', async (req, res) => {
  const userId = getAuthenticatedUserId(req);
  if (!userId) return res.status(401).json({ message: 'Usuário não autenticado' });
  const { name, department, phone } = req.body;

  if (!name || !department) {
    return res.status(400).json({ message: 'Nome e departamento são obrigatórios' });
  }

  try {
    const result = await pool.query(`
      UPDATE users
      SET name = $1, department = $2, phone = $3, updated_at = NOW()
      WHERE id = $4
      RETURNING id, name, email, role, department, phone
    `, [name.trim(), department.trim(), phone?.trim() || null, userId]);

    if (!result.rowCount) {
      return res.status(404).json({ message: 'Perfil não encontrado' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao atualizar perfil' });
  }
});

async function startServer() {
  await pool.query(`
    ALTER TABLE resumes ADD COLUMN IF NOT EXISTS original_name VARCHAR(255);
    ALTER TABLE resumes ADD COLUMN IF NOT EXISTS pdf_data BYTEA;
    ALTER TABLE resumes ADD COLUMN IF NOT EXISTS extracted_text TEXT;
  `);

  app.listen(port, () => {
    console.log(`API running on http://localhost:${port}`);
  });
}

startServer().catch((error) => {
  console.error('Failed to initialize API database:', error);
  process.exit(1);
});
