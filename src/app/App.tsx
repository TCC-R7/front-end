import { useEffect, useState, type ChangeEvent, type ReactNode } from "react";
import {
  LayoutDashboard,
  Briefcase,
  FileText,
  Layers,
  User,
  LogOut,
  Plus,
  Search,
  Upload,
  Building2,
  ArrowUpRight,
  Sparkles,
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip } from "recharts";
import { createJob, createResume, fetchDashboard, fetchJob, fetchJobs, fetchProfile, fetchResumes, loginUser, matchResume, updateJob, deleteJob } from "./api";

type Screen = "login" | "dashboard" | "jobs" | "job-details" | "new-job" | "resumes" | "analysis" | "profile";

type Job = {
  id: string;
  title: string;
  dept: string;
  location: string;
  status: string;
  applicants: number;
  deadline: string | null;
  type?: string;
  regime?: string;
  description?: string;
  requirements?: string;
};

type Resume = {
  id: string;
  name: string;
  role: string;
  score: number;
  status: string;
  job: string;
  exp: string;
  skills: string[];
  email: string;
  analysis?: string;
};

const NAVY = "#000D61";
const ROYAL = "#1D44B8";
const BLUE = "#427AF4";
const PERI = "#839DEB";

function Badge({ status }: { status: string }) {
  const map: Record<string, string> = {
    Ativa: "text-[#1D44B8] bg-[#EEF4FF]",
    Pausada: "text-[#92400E] bg-[#FEF3C7]",
    Aprovada: "text-[#166534] bg-[#F0FDF4]",
    "Em análise": "text-[#1D44B8] bg-[#EEF4FF]",
    Reprovada: "text-[#991B1B] bg-[#FEF2F2]",
    Entrevista: "text-[#6B21A8] bg-[#FAF5FF]",
  };

  return (
    <span className={`inline-block rounded px-2 py-0.5 text-[11px] font-mono font-medium ${map[status] ?? "bg-gray-100 text-gray-600"}`}>
      {status}
    </span>
  );
}

function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-white/80 px-6 py-10 text-center shadow-sm">
      <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-[#EEF4FF] text-[#1D44B8]">
        <Sparkles size={18} />
      </div>
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}

const chartData = [
  { m: "Jan", v: 0 },
  { m: "Fev", v: 0 },
  { m: "Mar", v: 0 },
  { m: "Abr", v: 0 },
  { m: "Mai", v: 0 },
  { m: "Jun", v: 0 },
  { m: "Jul", v: 0 },
];

const nav = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "jobs", label: "Vagas", icon: Briefcase },
  { id: "resumes", label: "Currículos", icon: FileText },
  { id: "profile", label: "Perfil", icon: User },
];

function Sidebar({ screen, go }: { screen: Screen; go: (s: Screen) => void }) {
  return (
    <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-white lg:flex">
      <div className="px-5 py-6">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded" style={{ backgroundColor: BLUE }}>
            <Building2 size={12} color="white" />
          </div>
          <span className="text-sm font-semibold text-[#000D61]">R7</span>
        </div>
      </div>

      <nav className="flex-1 space-y-0.5 px-3">
        {nav.map(({ id, label, icon: Icon }) => {
          const active = screen === id || (screen === "new-job" && id === "jobs");
          return (
            <button
              key={id}
              onClick={() => go(id as Screen)}
              className={`flex w-full items-center gap-2.5 rounded px-3 py-2 text-sm transition-all ${
                active ? "bg-[#EEF4FF] text-[#1D44B8] font-medium" : "text-[#6B7280] hover:bg-[#F7F8FC] hover:text-foreground"
              }`}
            >
              <Icon size={15} strokeWidth={active ? 2.5 : 2} />
              {label}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-border px-3 py-4">
        <div className="mb-1 flex items-center gap-2.5 px-3 py-1.5">
          <div className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-semibold text-white" style={{ backgroundColor: ROYAL }}>
            AR
          </div>
          <div>
            <p className="text-xs font-medium text-foreground">Ana Ribeiro</p>
            <p className="text-[10px] text-muted-foreground">Gerente de RH</p>
          </div>
        </div>
        <button className="flex w-full items-center gap-2 rounded px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-[#F7F8FC] hover:text-foreground">
          <LogOut size={13} />
          Sair
        </button>
      </div>
    </aside>
  );
}

function Shell({ screen, go, children }: { screen: Screen; go: (s: Screen) => void; children: ReactNode }) {
  const titles: Record<Screen, string> = {
    login: "",
    dashboard: "Dashboard",
    jobs: "Vagas",
    "job-details": "Detalhes da vaga",
    "new-job": "Nova Vaga",
    resumes: "Currículos",
    analysis: "Análise",
    profile: "Perfil",
  };

  return (
    <div className="flex min-h-screen bg-background" style={{ fontFamily: "'DM Sans', sans-serif" }}>
      <Sidebar screen={screen} go={go} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-white px-4 sm:px-6 lg:px-8">
          <span className="text-sm font-medium text-foreground">{titles[screen]}</span>
          <div className="flex-1" />
          <div className="relative hidden md:block">
            <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input placeholder="Buscar..." className="h-7 w-44 rounded border border-border bg-[#F7F8FC] pl-7 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-[#427AF4]" />
          </div>
          <button onClick={() => go("profile")} className="flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-semibold text-white transition-opacity hover:opacity-80" style={{ backgroundColor: ROYAL }}>
            AR
          </button>
        </header>
        <main className="flex-1 overflow-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}

function Login({ onLogin }: { onLogin: () => void }) {
  const [email, setEmail] = useState("ana.ribeiro@empresa.com.br");
  const [password, setPassword] = useState("password");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    setLoading(true);
    setError(null);

    try {
      await loginUser(email, password);
      onLogin();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao entrar");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-white" style={{ fontFamily: "'DM Sans', sans-serif" }}>
      <div className="w-full max-w-sm rounded-2xl border border-border bg-white p-8 shadow-sm">
        <div className="mb-10 flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded" style={{ backgroundColor: BLUE }}>
            <Building2 size={12} color="white" />
          </div>
          <span className="text-sm font-semibold text-[#000D61]">R7</span>
        </div>

        <h1 className="mb-1 text-xl font-semibold text-[#000D61]">Entrar</h1>
        <p className="mb-7 text-sm text-[#6B7280]">Acesse o painel de recrutamento</p>

        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground">E-mail</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-9 w-full rounded border border-border bg-white px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]" />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground">Senha</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="h-9 w-full rounded border border-border bg-white px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]" />
          </div>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <button onClick={handleSubmit} disabled={loading} className="mt-2 h-9 w-full rounded text-sm font-medium text-white transition-all hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-70" style={{ backgroundColor: NAVY }}>
            {loading ? "Entrando..." : "Entrar"}
          </button>
        </div>

        <p className="mt-10 text-center text-[10px] font-mono text-muted-foreground">R7 · v2.4 · © 2026</p>
      </div>
    </div>
  );
}

function Dashboard({ go }: { go: (s: Screen) => void }) {
  const [metrics, setMetrics] = useState({ jobsActive: 0, resumesCount: 0, interviewsCount: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const data = await fetchDashboard();
        setMetrics(data);
      } finally {
        setLoading(false);
      }
    }

    load();
  }, []);

  return (
    <div className="w-full space-y-8">
      <div>
        <p className="mb-1 text-xs font-mono text-muted-foreground">Terça-feira, 1 de julho de 2026</p>
        <h2 className="text-xl font-semibold text-foreground">Olá, Ana.</h2>
        <p className="mt-1 text-sm text-muted-foreground">Acompanhe as operações de recrutamento em uma visão mais ampla.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {[
          { label: "Vagas ativas", value: loading ? "..." : String(metrics.jobsActive) },
          { label: "Candidaturas", value: loading ? "..." : String(metrics.resumesCount) },
          { label: "Em entrevista", value: loading ? "..." : String(metrics.interviewsCount) },
        ].map(({ label, value }) => (
          <div key={label} className="rounded-lg border border-border bg-white px-5 py-4 shadow-sm">
            <p className="text-2xl font-semibold font-mono text-foreground">{value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="rounded-lg border border-border bg-white px-5 py-4 shadow-sm">
          <p className="mb-4 text-xs font-medium text-muted-foreground">Candidaturas por mês</p>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={chartData} barSize={24}>
              <XAxis dataKey="m" tick={{ fontSize: 11, fill: "#9CA3AF" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "#9CA3AF" }} axisLine={false} tickLine={false} width={28} />
              <Tooltip contentStyle={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 4, fontSize: 12 }} cursor={{ fill: "#F0F2FA" }} />
              <Bar dataKey="v" fill={BLUE} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="rounded-lg border border-border bg-white px-5 py-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs font-medium text-foreground">Vagas recentes</p>
            <button onClick={() => go("jobs")} className="flex items-center gap-0.5 text-xs text-[#427AF4] transition-colors hover:text-[#1D44B8]">
              Ver todas <ArrowUpRight size={11} />
            </button>
          </div>
          <EmptyState title="Ainda não há vagas cadastradas" description="Comece adicionando a primeira posição para montar o painel." />
        </div>
      </div>
    </div>
  );
}

function Jobs({ go, onSelectJob }: { go: (s: Screen) => void; onSelectJob: (job: Job) => void }) {
  const [q, setQ] = useState("");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const data = await fetchJobs();
        setJobs(data as Job[]);
      } finally {
        setLoading(false);
      }
    }

    load();
  }, []);

  const list = jobs.filter((j) => j.title.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Vagas</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{jobs.length} vagas cadastradas</p>
        </div>
        <button onClick={() => go("new-job")} className="flex h-8 items-center gap-1.5 rounded px-4 text-xs font-medium text-white transition-all hover:opacity-90" style={{ backgroundColor: BLUE }}>
          <Plus size={13} />
          Nova vaga
        </button>
      </div>

      <div className="relative">
        <Search size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar vaga..." className="h-8 w-full rounded border border-border bg-white pl-8 pr-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]" />
      </div>

      {loading ? <EmptyState title="Carregando vagas" description="Aguarde enquanto buscamos as informações do backend." /> : list.length === 0 ? (
        <EmptyState title={q ? "Nenhuma vaga encontrada" : "Nenhuma vaga cadastrada"} description={q ? "Tente outra palavra-chave." : "Adicione a primeira vaga para começar a organização."} action={<button onClick={() => go("new-job")} className="rounded bg-[#1D44B8] px-3 py-2 text-sm font-medium text-white">Criar vaga</button>} />
      ) : (
        <div className="divide-y divide-border rounded-lg border border-border bg-white">
          {list.map((j) => (
            <div key={j.id} className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-[#FAFBFF] sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">{j.title}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{j.dept} · {j.location}</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-left sm:text-right">
                  <p className="text-xs font-mono text-muted-foreground">{j.applicants} candidatos</p>
                  <p className="mt-0.5 text-[10px] text-muted-foreground">Prazo {j.deadline}</p>
                </div>
                      <button onClick={() => { onSelectJob(j); go("job-details"); }} className="rounded border border-[#1D4ED8] px-3 py-1.5 text-xs font-medium text-[#1D4ED8] transition hover:bg-[#EEF4FF]">
                  Detalhes
                </button>
                <button onClick={() => { onSelectJob(j); go("analysis"); }} className="rounded border border-[#427AF4] px-3 py-1.5 text-xs font-medium text-[#427AF4] transition hover:bg-[#EEF4FF]">
                  Analisar
                </button>
                <Badge status={j.status} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function NewJob({ go }: { go: (s: Screen) => void }) {
  const [step, setStep] = useState(1);
  const [f, setF] = useState({ title: "", dept: "", location: "", type: "CLT", regime: "Presencial", description: "", requirements: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: string) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((prev) => ({ ...prev, [k]: e.target.value }));

  async function handleSave() {
    setSaving(true);
    setError(null);

    try {
      await createJob({
        title: f.title,
        dept: f.dept,
        location: f.location,
        type: f.type,
        regime: f.regime,
        description: f.description,
        requirements: f.requirements,
      });
      go("jobs");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao criar vaga");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="w-full max-w-3xl space-y-7">
      <div>
        <button onClick={() => go("jobs")} className="mb-3 text-xs text-muted-foreground transition-colors hover:text-foreground">
          ← Voltar
        </button>
        <h2 className="text-lg font-semibold text-foreground">Nova vaga</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">Etapa {step} de 3</p>
      </div>

      <div className="flex gap-1">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-0.5 flex-1 rounded-full transition-all" style={{ backgroundColor: i <= step ? BLUE : "#D9D9D9" }} />
        ))}
      </div>

      <div className="space-y-4 rounded-lg border border-border bg-white p-6 shadow-sm">
        {step === 1 && (
          <>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground">Título da vaga</label>
              <input value={f.title} onChange={set("title")} placeholder="ex: Engenheiro de Software Sênior" className="h-9 w-full rounded border border-border bg-white px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]" />
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground">Departamento</label>
                <select value={f.dept} onChange={set("dept")} className="h-9 w-full rounded border border-border bg-white px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]">
                  <option value="">Selecionar...</option>
                  {['Tecnologia', 'Comercial', 'Jurídico', 'RH', 'Financeiro'].map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground">Localização</label>
                <input value={f.location} onChange={set("location")} placeholder="Cidade, UF ou Remoto" className="h-9 w-full rounded border border-border bg-white px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]" />
              </div>
            </div>
            <div>
              <label className="mb-2 block text-xs font-medium text-foreground">Contrato</label>
              <div className="flex flex-wrap gap-2">
                {['CLT', 'PJ', 'Estágio'].map((t) => (
                  <button key={t} onClick={() => setF((prev) => ({ ...prev, type: t }))} className={`h-8 flex-1 rounded border text-xs transition-all ${f.type === t ? "border-[#427AF4] bg-[#EEF4FF] text-[#1D44B8] font-medium" : "border-border text-muted-foreground hover:border-[#839DEB]"}`}>
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="mb-2 block text-xs font-medium text-foreground">Regime</label>
              <div className="flex flex-wrap gap-2">
                {['Presencial', 'Remoto', 'Híbrido'].map((r) => (
                  <button key={r} onClick={() => setF((prev) => ({ ...prev, regime: r }))} className={`h-8 flex-1 rounded border text-xs transition-all ${f.regime === r ? "border-[#427AF4] bg-[#EEF4FF] text-[#1D44B8] font-medium" : "border-border text-muted-foreground hover:border-[#839DEB]"}`}>
                    {r}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground">Descrição da vaga</label>
              <textarea value={f.description} onChange={set("description")} placeholder="Responsabilidades e contexto da posição..." rows={5} className="w-full resize-none rounded border border-border bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground">Requisitos</label>
              <textarea value={f.requirements} onChange={set("requirements")} placeholder="Habilidades, experiências e formação necessárias..." rows={4} className="w-full resize-none rounded border border-border bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]" />
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <p className="mb-2 text-sm text-muted-foreground">Revise antes de publicar.</p>
            {[['Cargo', f.title || '—'], ['Departamento', f.dept || '—'], ['Local', f.location || '—'], ['Contrato', f.type], ['Regime', f.regime]].map(([label, value]) => (
              <div key={label as string} className="flex items-center justify-between border-b border-border py-2.5 last:border-0">
                <span className="text-xs text-muted-foreground">{label as string}</span>
                <span className="text-sm font-medium text-foreground">{value as string}</span>
              </div>
            ))}
          </>
        )}
      </div>

      <div className="flex justify-between gap-3">
        <button onClick={() => (step > 1 ? setStep((s) => s - 1) : go("jobs"))} className="h-8 rounded border border-border px-4 text-xs text-muted-foreground transition-colors hover:bg-white">
          {step > 1 ? "Anterior" : "Cancelar"}
        </button>
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        <button onClick={() => (step < 3 ? setStep((s) => s + 1) : handleSave())} disabled={saving} className="h-8 rounded px-5 text-xs font-medium text-white transition-all hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-70" style={{ backgroundColor: step === 3 ? ROYAL : BLUE }}>
          {saving ? "Salvando..." : step === 3 ? "Publicar" : "Continuar"}
        </button>
      </div>
    </div>
  );
}

function Resumes({ go, onSelectResume }: { go: (s: Screen) => void; onSelectResume?: (r: Resume) => void }) {
  const [dragging, setDragging] = useState(false);
  const [files, setFiles] = useState<string[]>([]);
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const data = await fetchResumes();
        setResumes(data as Resume[]);
      } finally {
        setLoading(false);
      }
    }

    load();
  }, []);

  return (
    <div className="w-full space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Currículos</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">{resumes.length} recebidos</p>
      </div>

      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={async (e) => {
          e.preventDefault();
          setDragging(false);
          const dropped = Array.from(e.dataTransfer.files);
          setFiles((p) => [...p, ...dropped.map((f) => f.name)]);

          function fileToBase64(file: File) {
            return new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onerror = () => reject(new Error('FileReader error'));
              reader.onload = () => {
                const res = reader.result as string;
                const parts = res.split(',');
                resolve(parts.length > 1 ? parts[1] : parts[0]);
              };
              reader.readAsDataURL(file);
            });
          }

          for (const f of dropped) {
            try {
              // only process PDFs for now
              if (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')) {
                const base64 = await fileToBase64(f as File);

                const created = await createResume({ fileBase64: base64, originalName: f.name, jobId: null });
                setResumes((prev) => [created, ...prev]);
              } else {
                // not a PDF: just add filename to list
                setFiles((p) => [...p, f.name]);
              }
            } catch (err) {
              console.error('Erro ao enviar currículo:', err);
              try {
                const msg = err instanceof Error ? err.message : String(err);
                window.alert('Erro ao enviar currículo: ' + msg);
              } catch {}
            }
          }
        }}
        className={`cursor-pointer rounded-lg border-2 border-dashed px-6 py-8 text-center transition-all ${dragging ? "border-[#427AF4] bg-[#EEF4FF]" : "border-[#D9D9D9] hover:border-[#839DEB]"}`}
      >
        <Upload size={18} className="mx-auto mb-2" style={{ color: dragging ? BLUE : PERI }} />
        <p className="text-sm font-medium text-foreground">{dragging ? "Solte aqui" : "Arraste currículos ou clique"}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">PDF ou DOCX · até 10 MB</p>
        {files.map((f, i) => (
          <div key={`${f}-${i}`} className="mt-2 font-mono text-xs text-[#1D44B8]">
            {f}
          </div>
        ))}
      </div>

      {loading ? <EmptyState title="Carregando currículos" description="Buscando os candidatos cadastrados no backend." /> : resumes.length === 0 ? (
        <EmptyState title="Nenhum currículo recebido" description="Os candidatos aparecerão aqui assim que forem enviados." action={<button onClick={() => go("analysis")} className="rounded bg-[#1D44B8] px-3 py-2 text-sm font-medium text-white">Ir para análise</button>} />
      ) : (
        <div className="divide-y divide-border rounded-lg border border-border bg-white">
          {resumes.map((r) => (
            <div key={r.id} className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-[#FAFBFF] sm:flex-row sm:items-center">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white" style={{ backgroundColor: [NAVY, ROYAL, BLUE, PERI, NAVY][r.id % 5] }}>
                {r.name.split(" ").map((n) => n[0]).join("").slice(0, 2)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">{r.name}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{r.job}</p>
              </div>
              <span className="shrink-0 text-sm font-mono font-semibold" style={{ color: r.score >= 85 ? ROYAL : r.score >= 70 ? BLUE : PERI }}>{r.score}</span>
              <div className="flex items-center gap-2">
                <button onClick={async () => {
                  if (onSelectResume) {
                    try {
                      const all = await fetchResumes();
                      const fresh = (all as Resume[]).find((x) => x.id === r.id) || r;
                      onSelectResume(fresh as Resume);
                    } catch (e) {
                      onSelectResume(r);
                    }
                  } else {
                    go('analysis');
                  }
                }} className="rounded border border-[#427AF4] px-3 py-1.5 text-xs font-medium text-[#427AF4] transition hover:bg-[#EEF4FF]">
                  Usar na análise
                </button>
                <Badge status={r.status} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function JobDetails({ job, go, setSelectedJob }: { job: Job | null; go: (s: Screen) => void; setSelectedJob: (job: Job | null) => void }) {
  const [jobDetails, setJobDetails] = useState<Job | null>(job);
  const [loading, setLoading] = useState(!job);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    title: job?.title || "",
    dept: job?.dept || "",
    location: job?.location || "",
    type: job?.type || "CLT",
    regime: job?.regime || "Presencial",
    description: job?.description || "",
    requirements: job?.requirements || "",
    status: job?.status || "Ativa",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      if (!job) {
        setLoading(false);
        return;
      }

      setJobDetails(job);
      setError(null);

      const needsFetch = !job.description || !job.requirements || !job.type || !job.regime;
      if (!needsFetch) {
        setLoading(false);
        return;
      }

      try {
        const data = await fetchJob(job.id);
        setJobDetails(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Erro ao carregar detalhes da vaga");
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [job]);

  useEffect(() => {
    if (jobDetails) {
      setForm({
        title: jobDetails.title,
        dept: jobDetails.dept,
        location: jobDetails.location,
        type: jobDetails.type || "CLT",
        regime: jobDetails.regime || "Presencial",
        description: jobDetails.description || "",
        requirements: jobDetails.requirements || "",
        status: jobDetails.status,
      });
    }
  }, [jobDetails]);

  const setField = (key: keyof typeof form) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
  };

  async function handleSave() {
    if (!jobDetails) {
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const updated = await updateJob(jobDetails.id, {
        title: form.title,
        dept: form.dept,
        location: form.location,
        type: form.type,
        regime: form.regime,
        description: form.description,
        requirements: form.requirements,
        status: form.status,
      });
      setJobDetails(updated);
      setSelectedJob(updated);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao atualizar vaga");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!jobDetails) {
      return;
    }

    const confirmed = window.confirm('Tem certeza de que deseja excluir esta vaga? Esta ação é irreversível.');
    if (!confirmed) {
      return;
    }

    setSaving(true);
    setError(null);

    try {
      await deleteJob(jobDetails.id);
      setSelectedJob(null);
      go('jobs');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir vaga');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="w-full max-w-3xl space-y-6">
      <button onClick={() => go("jobs")} className="text-xs text-muted-foreground transition-colors hover:text-foreground">
        ← Voltar para vagas
      </button>
      <div className="rounded-xl border border-border bg-white p-6 shadow-sm">
        <div className="mb-5 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Detalhes da vaga</h2>
            <p className="mt-1 text-sm text-muted-foreground">Veja e edite as informações desta vaga.</p>
          </div>
          <button onClick={() => setEditing((prev) => !prev)} className="rounded border border-[#427AF4] px-3 py-1.5 text-xs font-medium text-[#427AF4] transition hover:bg-[#EEF4FF]">
            {editing ? "Cancelar" : "Editar"}
          </button>
        </div>

        {loading ? (
          <p className="text-sm text-muted-foreground">Carregando detalhes da vaga...</p>
        ) : error ? (
          <p className="text-sm text-red-600">{error}</p>
        ) : jobDetails ? (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-xs font-medium text-foreground">Título</label>
                {editing ? (
                  <input value={form.title} onChange={setField("title")} className="h-9 w-full rounded border border-border bg-white px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]" />
                ) : (
                  <p className="text-sm text-foreground">{jobDetails.title}</p>
                )}
              </div>
              <div>
                <label className="mb-2 block text-xs font-medium text-foreground">Departamento</label>
                {editing ? (
                  <input value={form.dept} onChange={setField("dept")} className="h-9 w-full rounded border border-border bg-white px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]" />
                ) : (
                  <p className="text-sm text-foreground">{jobDetails.dept}</p>
                )}
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-xs font-medium text-foreground">Localização</label>
                {editing ? (
                  <input value={form.location} onChange={setField("location")} className="h-9 w-full rounded border border-border bg-white px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]" />
                ) : (
                  <p className="text-sm text-foreground">{jobDetails.location}</p>
                )}
              </div>
              <div>
                <label className="mb-2 block text-xs font-medium text-foreground">Status</label>
                {editing ? (
                  <select value={form.status} onChange={setField("status")} className="h-9 w-full rounded border border-border bg-white px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]">
                    {['Ativa', 'Pausada', 'Aprovada', 'Em análise', 'Reprovada', 'Entrevista'].map((status) => (
                      <option key={status} value={status}>{status}</option>
                    ))}
                  </select>
                ) : (
                  <p className="text-sm text-foreground">{jobDetails.status}</p>
                )}
              </div>
            </div>
            <div>
              <label className="mb-2 block text-xs font-medium text-foreground">Contrato</label>
              {editing ? (
                <select value={form.type} onChange={setField("type")} className="h-9 w-full rounded border border-border bg-white px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]">
                  {['CLT', 'PJ', 'Estágio'].map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </select>
              ) : (
                <p className="text-sm text-foreground">{jobDetails.type || 'CLT'}</p>
              )}
            </div>
            <div>
              <label className="mb-2 block text-xs font-medium text-foreground">Regime</label>
              {editing ? (
                <select value={form.regime} onChange={setField("regime")} className="h-9 w-full rounded border border-border bg-white px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]">
                  {['Presencial', 'Remoto', 'Híbrido'].map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </select>
              ) : (
                <p className="text-sm text-foreground">{jobDetails.regime || 'Presencial'}</p>
              )}
            </div>
            <div>
              <label className="mb-2 block text-xs font-medium text-foreground">Descrição</label>
              {editing ? (
                <textarea value={form.description} onChange={setField("description")} rows={4} className="w-full resize-none rounded border border-border bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]" />
              ) : (
                <p className="text-sm text-foreground whitespace-pre-line">{jobDetails.description || '—'}</p>
              )}
            </div>
            <div>
              <label className="mb-2 block text-xs font-medium text-foreground">Requisitos</label>
              {editing ? (
                <textarea value={form.requirements} onChange={setField("requirements")} rows={4} className="w-full resize-none rounded border border-border bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]" />
              ) : (
                <p className="text-sm text-foreground whitespace-pre-line">{jobDetails.requirements || '—'}</p>
              )}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              {editing ? (
                <div className="flex gap-2">
                  <button onClick={handleSave} disabled={saving} className="rounded bg-[#427AF4] px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-70">
                    {saving ? 'Salvando...' : 'Salvar alterações'}
                  </button>
                  <button onClick={() => setEditing(false)} className="rounded border border-border px-4 py-2 text-sm text-muted-foreground transition hover:bg-[#F7F8FC]">
                    Cancelar
                  </button>
                </div>
              ) : (
                <button onClick={handleDelete} disabled={saving} className="rounded border border-[#EF4444] px-4 py-2 text-sm font-medium text-[#B91C1C] transition hover:bg-[#FEF2F2] disabled:cursor-not-allowed disabled:opacity-70">
                  {saving ? 'Excluindo...' : 'Excluir vaga'}
                </button>
              )}
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Vaga não encontrada ou ainda não carregada.</p>
        )}
      </div>
    </div>
  );
}

function Analysis({ job, resume, setResume, go }: { job: Job | null; resume: Resume | null; setResume: (r: Resume | null) => void; go: (s: Screen) => void }) {
  const [cv, setCv] = useState<string>(resume?.analysis || "");
  const [result, setResult] = useState<{
    pontuacao_match: number;
    pontuacao_embeddings: number;
    pontuacao_palavras_chave: number;
    habilidades_comuns: string[];
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAnalyze() {
    if (!job) {
      setError("Selecione uma vaga antes de analisar o currículo.");
      return;
    }

    const usedCv = (cv && cv.trim()) ? cv.trim() : (resume?.analysis || '').trim();
    if (!usedCv) {
      setError(resume ? "O currículo selecionado não possui texto extraído. Cole o texto ou selecione outro currículo." : "Insira o texto do currículo para análise.");
      return;
    }

    async function loadRequirements() {
      if (job.requirements && job.requirements.trim()) {
        return job.requirements.trim();
      }

      const detailedJob = await fetchJob(job.id);
      return detailedJob.requirements?.trim() || "";
    }

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const requirements = await loadRequirements();
      if (!requirements) {
        setError("A vaga selecionada não possui requisitos definidos. Preencha o campo de requisitos na vaga.");
        return;
      }

      const usedCvForRequest = (cv && cv.trim()) ? cv : (resume?.analysis || '');
      const data = await matchResume({ cv: usedCvForRequest, vaga: requirements });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao analisar currículo");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setCv(resume?.analysis || "");
  }, [resume]);

  const hasCv = Boolean((cv && cv.trim()) || Boolean(resume));

  return (
    <div className="w-full max-w-3xl space-y-6">
      <button onClick={() => go("jobs")} className="text-xs text-muted-foreground transition-colors hover:text-foreground">
        ← Voltar para vagas
      </button>

      <div className="rounded-xl border border-border bg-white p-6 shadow-sm">
        <div className="mb-5">
          <h2 className="text-lg font-semibold text-foreground">Análise de currículo</h2>
          {job ? (
            <p className="mt-1 text-sm text-muted-foreground">Usando a vaga selecionada: {job.title} · {job.dept} · {job.location}</p>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">Selecione uma vaga na tela de Vagas para iniciar a análise.</p>
          )}

          <div className="mt-3 flex items-center justify-between gap-3">
            {resume ? (
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EEF4FF] text-[#1D44B8] font-semibold">{resume.name.split(' ').map(n=>n[0]).join('').slice(0,2)}</div>
                <div>
                  <p className="text-sm font-medium text-foreground">{resume.name}</p>
                  <p className="text-xs text-muted-foreground">{resume.email}</p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Nenhum currículo selecionado para análise.</p>
            )}

            <div>
              <button onClick={() => { setResume(null); go('resumes'); }} className="h-8 rounded border border-[#427AF4] px-3 py-1.5 text-xs font-medium text-[#427AF4] transition hover:bg-[#EEF4FF]">
                {resume ? 'Trocar currículo' : 'Selecionar currículo'}
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label className="mb-2 block text-xs font-medium text-foreground">Texto do currículo</label>
            <textarea value={cv} onChange={(e) => setCv(e.target.value)} placeholder="Cole aqui o texto do currículo..." rows={6} className="w-full resize-none rounded border border-border bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]" />
          </div>
          <button onClick={handleAnalyze} disabled={!job || !hasCv || loading} className="rounded bg-[#427AF4] px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-70">
            {loading ? "Analisando..." : "Analisar currículo"}
          </button>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}

          <div className="rounded-lg border border-border bg-slate-50 p-4 text-sm">
            <p className="text-sm font-medium text-foreground">Resultado da IA</p>
            {loading ? (
              <p className="mt-3 text-sm text-muted-foreground">Carregando resultado...</p>
            ) : result ? (
              <>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div className="rounded border border-border bg-white p-3">
                    <p className="text-[10px] uppercase text-muted-foreground">Match</p>
                    <p className="mt-2 text-2xl font-semibold text-foreground">{result.pontuacao_match.toFixed(2)}</p>
                  </div>
                  <div className="rounded border border-border bg-white p-3">
                    <p className="text-[10px] uppercase text-muted-foreground">Habilidades comuns</p>
                    <p className="mt-2 text-sm text-foreground">{result.habilidades_comuns.length > 0 ? result.habilidades_comuns.join(", ") : "Nenhuma"}</p>
                  </div>
                </div>
              </>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">Nenhum resultado disponível ainda. Clique em "Analisar currículo" para buscar os dados da IA.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Profile() {
  const [editing, setEditing] = useState(false);
  const [profile, setProfile] = useState<{ name: string; email: string; department: string; phone?: string } | null>(null);

  useEffect(() => {
    async function load() {
      const data = await fetchProfile();
      setProfile(data);
    }

    load();
  }, []);

  return (
    <div className="w-full max-w-3xl space-y-5">
      <h2 className="text-lg font-semibold text-foreground">Perfil</h2>

      <div className="rounded-lg border border-border bg-white p-6 shadow-sm">
        <div className="mb-5 flex items-center gap-3 border-b border-border pb-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold text-white" style={{ background: `linear-gradient(135deg, ${NAVY}, ${BLUE})` }}>
            AR
          </div>
          <div className="flex-1">
            <p className="text-sm font-semibold text-foreground">{profile?.name || "Ana Ribeiro"}</p>
            <p className="text-xs text-muted-foreground">{profile?.department || "Gerente de Recursos Humanos"}</p>
          </div>
          <button onClick={() => setEditing((e) => !e)} className="h-7 rounded border border-border px-3 text-xs text-muted-foreground transition-colors hover:bg-[#F7F8FC]">
            {editing ? "Cancelar" : "Editar"}
          </button>
        </div>

        <div className="space-y-4">
          {[["Nome", profile?.name || "Ana Ribeiro"], ["E-mail", profile?.email || "ana.ribeiro@empresa.com.br"], ["Departamento", profile?.department || "Recursos Humanos"], ["Telefone", profile?.phone || "+55 11 98765-4321"]].map(([label, value]) => (
            <div key={label as string} className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <span className="w-24 text-xs text-muted-foreground">{label as string}</span>
              {editing ? <input defaultValue={value as string} className="h-8 flex-1 rounded border border-border bg-white px-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]" /> : <span className="text-sm text-foreground">{value as string}</span>}
            </div>
          ))}
        </div>

        {editing && (
          <div className="mt-5 flex justify-end gap-2 border-t border-border pt-4">
            <button onClick={() => setEditing(false)} className="h-7 rounded border border-border px-3 text-xs text-muted-foreground transition-colors hover:bg-[#F7F8FC]">Cancelar</button>
            <button onClick={() => setEditing(false)} className="h-7 rounded px-4 text-xs text-white transition-opacity hover:opacity-90" style={{ backgroundColor: BLUE }}>Salvar</button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const [screen, setScreen] = useState<Screen>("login");
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [selectedResume, setSelectedResume] = useState<Resume | null>(null);

  if (screen === "login") return <Login onLogin={() => setScreen("dashboard")} />;

  return (
    <Shell screen={screen} go={setScreen}>
      {screen === "dashboard" && <Dashboard go={setScreen} />}
      {screen === "jobs" && <Jobs go={setScreen} onSelectJob={(job) => setSelectedJob(job)} />}
      {screen === "job-details" && <JobDetails job={selectedJob} go={setScreen} setSelectedJob={setSelectedJob} />}
      {screen === "new-job" && <NewJob go={setScreen} />}
      {screen === "resumes" && <Resumes go={setScreen} onSelectResume={(r: Resume) => { setSelectedResume(r); setScreen('analysis'); }} />}
      {screen === "analysis" && <Analysis job={selectedJob} resume={selectedResume} setResume={setSelectedResume} go={setScreen} />}
      {screen === "profile" && <Profile />}
    </Shell>
  );
}
