const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001';
const MATCHER_BASE_URL = import.meta.env.VITE_MATCHER_URL || 'http://127.0.0.1:5050';

export type AuthenticatedUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string;
  companyName: string;
  phone?: string;
};

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const userId = typeof window !== 'undefined' ? window.localStorage.getItem('r7_user_id') : null;
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(userId ? { 'X-User-Id': userId } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    throw new Error(errorBody.message || 'Erro na requisição');
  }

  return response.json() as Promise<T>;
}
export async function loginUser(email: string, password: string) {
  return request<AuthenticatedUser>(
    '/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    },
  );
}

export async function fetchDashboard() {
  return request<{
    jobsActive: number;
    applicationsTotal: number;
    applicationsByMonth: Array<{ month: string; value: number }>;
    analysesTotal: number;
    analysesByMonth: Array<{ month: string; value: number }>;
    tokensUsed: number;
    analysisTimeTotal: number;
  }>('/dashboard');
}

export async function recordAnalysis(quantity: number, tokensTotal: number, analysisTimeTotal: number) {
  return request<{ ok: boolean }>('/activity-logs', {
    method: 'POST',
    body: JSON.stringify({
      action: 'analysis_completed',
      details: JSON.stringify({ quantity, tokens_total: tokensTotal, tempo_total: analysisTimeTotal }),
    }),
  });
}

export async function fetchJobs() {
  return request<Array<{ id: string; title: string; dept: string; location: string; status: string; applicants: number; deadline: string; type?: string; regime?: string; description?: string; requirements?: string }>>('/jobs');
}

export async function createJob(payload: Record<string, unknown>) {
  return request<{ id: string; title: string; dept: string; location: string; status: string; applicants: number; deadline: string; type?: string; regime?: string; description?: string; requirements?: string }>('/jobs', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateJob(id: string, payload: Record<string, unknown>) {
  return request<{ id: string; title: string; dept: string; location: string; status: string; applicants: number; deadline: string | null; type?: string; regime?: string; description?: string; requirements?: string }>(`/jobs/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function finalizeJob(id: string) {
  return request<{ id: string; title: string; dept: string; location: string; status: string; applicants: number; deadline: string | null; type?: string; regime?: string; description?: string; requirements?: string }>(`/jobs/${id}/finalize`, {
    method: 'POST',
  });
}

export async function deleteJob(id: string) {
  const response = await fetch(`${API_BASE_URL}/jobs/${id}`, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      'X-User-Id': window.localStorage.getItem('r7_user_id') || '',
    },
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    throw new Error(errorBody.message || 'Erro ao excluir vaga');
  }

  return null;
}

export async function fetchResumes() {
  return request<Array<{ id: string; name: string; cpf?: string | null; role: string; score: number; job: string; exp: string; skills: string[]; email: string; analysis?: string; extractedText?: string; hasFile?: boolean }>>('/resumes');
}

export async function createResume(payload: Record<string, unknown>) {
  return request<{ id: string; name: string; cpf?: string | null; role: string; score: number; job?: string; exp?: string; skills: string[]; email: string; analysis?: string; extractedText?: string; hasFile?: boolean }>('/resumes', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateResumeAnalysis(id: string, analysis: Record<string, unknown>, score?: number) {
  return request<{ ok: boolean }>(`/resumes/${id}/analysis`, {
    method: 'PUT',
    body: JSON.stringify({ analysis, score }),
  });
}

export function getResumeFileUrl(id: string) {
  const userId = typeof window !== 'undefined' ? window.localStorage.getItem('r7_user_id') : null;
  return `${API_BASE_URL}/resumes/${id}/file${userId ? `?user_id=${encodeURIComponent(userId)}` : ''}`;
}

export async function deleteResume(id: string) {
  const response = await fetch(`${API_BASE_URL}/resumes/${id}`, {
    method: 'DELETE',
    headers: {
      'X-User-Id': window.localStorage.getItem('r7_user_id') || '',
    },
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    throw new Error(errorBody.message || 'Erro ao excluir currículo');
  }
}

export async function fetchProfile(userId: string) {
  return request<AuthenticatedUser | null>('/profile', {
    headers: { 'X-User-Id': userId },
  });
}

export async function updateProfile(userId: string, payload: { name: string; department: string; phone: string }) {
  return request<{ name: string; email: string; department: string; phone?: string }>('/profile', {
    method: 'PUT',
    headers: { 'X-User-Id': userId },
    body: JSON.stringify(payload),
  });
}

export async function fetchJob(id: string) {
  return request<{ id: string; title: string; dept: string; location: string; status: string; applicants: number; deadline: string | null; description?: string; requirements?: string }>(`/jobs/${id}`);
}

export async function matchResume(payload: { cv: string; vaga: string }) {
  const response = await fetch(`${MATCHER_BASE_URL}/match`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    throw new Error(errorBody.message || 'Erro na requisição do matcher');
  }

  return response.json() as Promise<{
    pontuacao_match: number;
    pontuacao_embeddings: number;
    pontuacao_palavras_chave: number;
    habilidades_comuns: string[];
    tokens_total?: number;
    tempo_total?: number;
    resultados?: Array<{ tokens_total?: number; tempo_total?: number }>;
  }>;
}

export type BatchAnalysisResult = {
  quantidade_analises: number;
  tokens_total?: number;
  tempo_total?: number;
  analises: Array<{
    nome_curriculo: string;
    nome_vaga: string;
    resultado: Record<string, unknown>;
  }>;
};

export async function matchResumesBatch(payload: {
  curriculos: Array<{ nome: string; texto: string }>;
  vagas: Array<{ nome: string; texto: string }>;
}) {
  const response = await fetch(`${MATCHER_BASE_URL}/match`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    throw new Error(errorBody.message || 'Erro na análise em lote');
  }

  return response.json() as Promise<BatchAnalysisResult>;
}

