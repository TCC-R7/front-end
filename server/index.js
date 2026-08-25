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
    const worker = createWorker({ logger: () => {} });

    await worker.load();
    await worker.loadLanguage('eng');
    await worker.initialize('eng');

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

app.get('/health', (_req, res) => {
  res.json({ ok: true, message: 'R7 API online' });
});

app.post('/auth/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: 'E-mail e senha são obrigatórios' });
  }

  try {
    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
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
      phone: user.phone,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao autenticar' });
  }
});

app.get('/dashboard', async (_req, res) => {
  try {
    const jobsResult = await pool.query('SELECT COUNT(*)::int AS total_jobs FROM jobs WHERE status = $1', ['Ativa']);
    const resumesResult = await pool.query('SELECT COUNT(*)::int AS total_resumes FROM resumes');
    const interviewsResult = await pool.query("SELECT COUNT(*)::int AS interviews FROM resumes WHERE status = 'Entrevista'");

    res.json({
      jobsActive: jobsResult.rows[0].total_jobs,
      resumesCount: resumesResult.rows[0].total_resumes,
      interviewsCount: interviewsResult.rows[0].interviews,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao carregar dashboard' });
  }
});

app.get('/jobs', async (_req, res) => {
  try {
    const result = await pool.query(`
      SELECT id, title, department AS dept, location, contract_type AS type, work_regime AS regime, status, applicants_count AS applicants, TO_CHAR(deadline, 'DD Mon YYYY') AS deadline, description, requirements
      FROM jobs
      ORDER BY created_at DESC
    `);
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
      WHERE id = $1
    `, [id]);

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
      WHERE id = $9
      RETURNING id, title, department AS dept, location, contract_type AS type, work_regime AS regime, status, applicants_count AS applicants, TO_CHAR(deadline, 'DD Mon YYYY') AS deadline, description, requirements
    `, [title, dept, location, type || 'CLT', regime || 'Presencial', description || '', requirements || '', status || 'Ativa', id]);

    if (result.rowCount === 0) {
      return res.status(404).json({ message: 'Vaga não encontrada' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao atualizar vaga' });
  }
});

app.delete('/jobs/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const result = await pool.query('DELETE FROM jobs WHERE id = $1 RETURNING id', [id]);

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
      INSERT INTO jobs (title, department, location, contract_type, work_regime, description, requirements, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, 'Ativa')
      RETURNING id, title, department AS dept, location, contract_type AS type, work_regime AS regime, description, requirements, status, applicants_count AS applicants, TO_CHAR(deadline, 'DD Mon YYYY') AS deadline
    `, [title, dept, location, type || 'CLT', regime || 'Presencial', description || '', requirements || '']);

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao criar vaga' });
  }
});

app.get('/resumes', async (_req, res) => {
  try {
    const result = await pool.query(`
      SELECT r.id, r.full_name AS name, r.role, r.score, r.status, j.title AS job, CONCAT(r.experience_years, ' anos') AS exp, r.skills, r.email, COALESCE(r.analysis, '') AS analysis
      FROM resumes r
      LEFT JOIN jobs j ON j.id = r.job_id
      ORDER BY r.created_at DESC
    `);
    const rows = result.rows.map((row) => ({ ...row, analysis: row.analysis ?? '' }));
    console.log('RESUMES QUERY ROW0 KEYS', rows[0] && Object.keys(rows[0]));
    console.log('RESUMES QUERY ROW0 ANALYSIS', rows[0] && JSON.stringify(rows[0].analysis));
    res.json(rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao carregar currículos' });
  }
});

app.post('/resumes', async (req, res) => {
  const { fullName, email, role, experienceYears, score, jobId, skills, fileBase64, originalName } = req.body;

  // Basic validation: if no fileBase64 provided, require minimal fields
  if (!fileBase64 && (!fullName || !email || !role)) {
    return res.status(400).json({ message: 'Nome, e-mail e função são obrigatórios' });
  }

  let extractedText = '';
  let detectedEmail = email;
  let detectedName = fullName;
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

  try {
    // ensure email is not null to satisfy DB NOT NULL constraint
    if (!detectedEmail) {
      try {
        const namePart = (detectedName || 'usuario').toString().replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 20) || 'usuario';
        detectedEmail = `${namePart}@nao-informado.local`;
      } catch (e) {
        detectedEmail = 'nao-informado@r7.local';
      }
    }

    const result = await pool.query(`
      INSERT INTO resumes (full_name, email, role, experience_years, score, job_id, skills, analysis, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Em análise')
      RETURNING id, full_name AS name, role, score, status, job_id, skills, email, COALESCE(analysis, '') AS analysis
    `, [detectedName || 'Nome não informado', detectedEmail, detectedRole || 'Cargo não informado', experienceYears || 0, score || 0, jobId || null, skills || [], extractedText || '']);

    const row = { ...result.rows[0], analysis: result.rows[0].analysis ?? '' };
    console.log('INSERT ROW', row);
    res.status(201).json(row);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao salvar currículo' });
  }
});

app.get('/profile', async (_req, res) => {
  try {
    const result = await pool.query('SELECT name, email, department, phone FROM users ORDER BY created_at ASC LIMIT 1');
    res.json(result.rows[0] || null);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erro ao carregar perfil' });
  }
});

app.listen(port, () => {
  console.log(`API running on http://localhost:${port}`);
});
