const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001';
const MATCHER_BASE_URL = import.meta.env.VITE_MATCHER_URL || 'http://127.0.0.1:5050';

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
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
  return request<{ id: string; name: string; email: string; role: string; department: string; phone?: string }>(
    '/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    },
  );
}

export async function fetchDashboard() {
  return request<{ jobsActive: number; resumesCount: number; interviewsCount: number }>('/dashboard');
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

export async function deleteJob(id: string) {
  const response = await fetch(`${API_BASE_URL}/jobs/${id}`, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    throw new Error(errorBody.message || 'Erro ao excluir vaga');
  }

  return null;
}

export async function fetchResumes() {
  return request<Array<{ id: string; name: string; role: string; score: number; status: string; job: string; exp: string; skills: string[]; email: string; analysis?: string }>>('/resumes');
}

export async function createResume(payload: Record<string, unknown>) {
  return request<{ id: string; name: string; role: string; score: number; status: string; job?: string; exp?: string; skills: string[]; email: string; analysis?: string }>('/resumes', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchProfile() {
  return request<{ name: string; email: string; department: string; phone?: string } | null>('/profile');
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
  }>;
}
