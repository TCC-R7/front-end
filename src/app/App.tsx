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
  Trash2,
  Building2,
  Sparkles,
  Activity,
  Coins,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
} from "recharts";

import {
  createJob,
  createResume,
  deleteResume,
  fetchDashboard,
  fetchJob,
  fetchJobs,
  fetchProfile,
  fetchResumes,
  finalizeJob,
  loginUser,
  matchResume,
  matchResumesBatch,
  recordAnalysis,
  updateResumeAnalysis,
  getResumeFileUrl,
  type BatchAnalysisResult,
  updateJob,
  updateProfile,
  type AuthenticatedUser,
  deleteJob,
} from "./api";


// ============================================================
// TIPOS
// ============================================================

type Screen =
  | "login"
  | "dashboard"
  | "jobs"
  | "job-details"
  | "new-job"
  | "resumes"
  | "analysis"
  | "batch-analysis"
  | "profile";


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
  cpf?: string | null;
  role: string;
  score: number;
  job: string;
  exp: string;
  skills: string[];
  email: string;
  analysis?: string;
  extractedText?: string;
  hasFile?: boolean;
};


// ============================================================
// TIPOS DO RETORNO DA IA
// ============================================================

type ModelResult = {
  competencias_cv_nao_exigidas: string[];
  competencias_em_comum: string[];
  competencias_vaga_nao_encontradas: string[];

  dimensao: number;
  dimensao_cv: number;
  dimensao_vaga: number;

  match: number;

  modelo: string;
  modelo_ja_carregado: boolean;

  percentual_competencias: number;

  score: number;
  status: string;

  tempo_analise: number;
  tempo_carregamento: number;
  tempo_cosine: number;
  tempo_embeddings: number;
  tempo_tokenizacao: number;

  tokens_cv: number;
  tokens_total: number;
  tokens_vaga: number;
};


type AnalysisResult = {
  competencias: {
    cv: string[];
    cv_nao_exigidas: string[];
    em_comum: string[];
    percentual: number;
    vaga: string[];
    vaga_nao_encontradas: string[];
  };

  match_medio: number;

  modelos_executados: number;
  quantidade_modelos: number;

  resultados: ModelResult[];

  score_medio: number;

  tempo_total: number;
  tokens_total?: number;
};


// ============================================================
// CORES
// ============================================================

const NAVY = "#000D61";
const ROYAL = "#1D44B8";
const BLUE = "#427AF4";
const PERI = "#839DEB";


// ============================================================
// BADGE
// ============================================================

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
    <span
      className={`inline-block rounded px-2 py-0.5 text-[11px] font-mono font-medium ${
        map[status] ?? "bg-gray-100 text-gray-600"
      }`}
    >
      {status}
    </span>
  );
}


// ============================================================
// EMPTY STATE
// ============================================================

function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-white/80 px-6 py-10 text-center shadow-sm">
      <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-[#EEF4FF] text-[#1D44B8]">
        <Sparkles size={18} />
      </div>

      <h3 className="text-sm font-semibold text-foreground">
        {title}
      </h3>

      <p className="mt-1 text-sm text-muted-foreground">
        {description}
      </p>

      {action ? (
        <div className="mt-5 flex justify-center">
          {action}
        </div>
      ) : null}
    </div>
  );
}


// ============================================================
// DADOS DO GRÁFICO
// ============================================================

const monthLabels = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

function formatDashboardMonths(data: Array<{ month: string; value: number }>) {
  return data.map(({ month, value }) => ({
    m: `${monthLabels[Number(month.slice(5, 7)) - 1]}/${month.slice(2, 4)}`,
    v: value,
  }));
}

function formatAnalysisTime(seconds: number) {
  return seconds >= 60
    ? `${Math.floor(seconds / 60)}min ${Math.round(seconds % 60)}s`
    : `${seconds.toFixed(1)}s`;
}

function formatCurrentDate() {
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());
}

function formatCandidateName(name: string) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join(" ");
}


// ============================================================
// NAVEGAÇÃO
// ============================================================

const nav = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
  },
  {
    id: "jobs",
    label: "Vagas",
    icon: Briefcase,
  },
  {
    id: "resumes",
    label: "Currículos",
    icon: FileText,
  },
  {
    id: "analysis",
    label: "Análise",
    icon: Layers,
  },
  {
    id: "batch-analysis",
    label: "Análise em lote",
    icon: Layers,
  },
  {
    id: "profile",
    label: "Perfil",
    icon: User,
  },
];


// ============================================================
// SIDEBAR
// ============================================================

function Sidebar({
  screen,
  go,
  user,
}: {
  screen: Screen;
  go: (s: Screen) => void;
  user: AuthenticatedUser;
}) {
  return (
    <aside className="hidden w-64 shrink-0 flex-col bg-[#000D61] lg:flex">

      <div className="px-5 py-6">
        <div className="flex items-center gap-2">

          <div
            className="flex h-6 w-6 items-center justify-center rounded"
            style={{ backgroundColor: BLUE }}
          >
            <Building2 size={12} color="white" />
          </div>

          <span className="text-sm font-semibold text-white" style={{ fontFamily: "Outfit, sans-serif" }}>
            R7
          </span>

        </div>
      </div>


      <nav className="flex-1 space-y-0.5 px-3">

        {nav.map(({ id, label, icon: Icon }) => {

          const active =
            screen === id ||
            (screen === "new-job" && id === "jobs");

          return (
            <button
              key={id}
              onClick={() => go(id as Screen)}
              className={`flex w-full items-center gap-2.5 rounded px-3 py-2 text-sm transition-all ${
                active
                  ? "bg-white/10 text-white font-medium"
                  : "text-[#839DEB] hover:bg-white/5 hover:text-white"
              }`}
            >
              <Icon
                size={15}
                strokeWidth={active ? 2.5 : 2}
              />

              {label}
            </button>
          );
        })}

      </nav>


      <div className="border-t border-white/10 px-3 py-4">

        <div className="mb-1 flex items-center gap-2.5 px-3 py-1.5">

          <div
            className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-semibold text-white"
            style={{ backgroundColor: ROYAL }}
          >
            {user.name.split(" ").map((part) => part[0]).join("").slice(0, 2)}
          </div>

          <div>
            <p className="text-xs font-medium text-white">
              {user.name}
            </p>

            <p className="text-[10px] text-[#839DEB]">
              {user.role === "recruiter" ? "Recrutador" : user.role}
            </p>
          </div>

        </div>


        <button
          onClick={() => {
            window.localStorage.removeItem("r7_user_id");
            window.location.reload();
          }}
          className="flex w-full items-center gap-2 rounded px-3 py-1.5 text-xs text-[#839DEB] transition-colors hover:bg-white/5 hover:text-white"
        >
          <LogOut size={13} />
          Sair
        </button>

      </div>

    </aside>
  );
}


// ============================================================
// SHELL
// ============================================================

function Shell({
  screen,
  go,
  user,
  children,
}: {
  screen: Screen;
  go: (s: Screen) => void;
  user: AuthenticatedUser;
  children: ReactNode;
}) {
  const titles: Record<Screen, string> = {
    login: "",
    dashboard: "Dashboard",
    jobs: "Vagas",
    "job-details": "Detalhes da vaga",
    "new-job": "Nova Vaga",
    resumes: "Currículos",
    analysis: "Análise",
    "batch-analysis": "Análise em lote",
    profile: "Perfil",
  };

  const isWideScreen = screen === "analysis" || screen === "batch-analysis";

  return (
    <div
      className="flex min-h-screen bg-[#F8F9FC]"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >

      <Sidebar
        screen={screen}
        go={go}
        user={user}
      />

      <div className="flex min-w-0 flex-1 flex-col">

        <header className="flex h-16 shrink-0 items-center gap-3 border-b border-[rgba(0,13,97,0.10)] bg-white px-4 sm:px-6 lg:px-8">

          <span className="text-[13px] font-semibold uppercase tracking-[0.12em] text-[#000D61]" style={{ fontFamily: "Outfit, sans-serif" }}>
            {titles[screen]}
          </span>

          <div className="flex-1" />

          <div className="hidden text-right sm:block">
            <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[#9AA3B8]">Empresa</p>
            <p className="text-xs font-medium text-[#27345F]">{user.companyName}</p>
          </div>

          <button
            onClick={() => go("profile")}
            className="flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-semibold text-white transition-opacity hover:opacity-80"
            style={{ backgroundColor: ROYAL }}
          >
            {user.name.split(" ").map((part) => part[0]).join("").slice(0, 2)}
          </button>

        </header>


        <main className="flex-1 overflow-auto px-4 py-6 sm:px-6 lg:px-8">

          <div className={`w-full ${isWideScreen ? "" : "mx-auto max-w-7xl"}`}>
            {children}
          </div>

        </main>

      </div>

    </div>
  );
}


// ============================================================
// LOGIN
// ============================================================

function Login({
  onLogin,
}: {
  onLogin: (user: AuthenticatedUser) => void;
}) {
  const [email, setEmail] = useState(
    "ana.ribeiro@empresa.com.br"
  );

  const [password, setPassword] = useState("password");

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState<string | null>(null);


  async function handleSubmit() {

    setLoading(true);
    setError(null);

    try {

      const authenticatedUser = await loginUser(email, password);
      onLogin(authenticatedUser);

    } catch (err) {

      setError(
        err instanceof Error
          ? err.message
          : "Erro ao entrar"
      );

    } finally {

      setLoading(false);

    }
  }


  return (
    <div
      className="flex min-h-screen items-center justify-center bg-[#F8F9FC] px-4"
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >

      <div className="w-full max-w-sm rounded-[5px] border border-[rgba(0,13,97,0.08)] bg-white p-8 shadow-[0_12px_30px_rgba(0,13,97,0.07)]">

        <div className="mb-10 flex items-center gap-2">

          <div
            className="flex h-6 w-6 items-center justify-center rounded"
            style={{ backgroundColor: BLUE }}
          >
            <Building2 size={12} color="white" />
          </div>

          <span className="text-sm font-semibold text-[#000D61]" style={{ fontFamily: "Outfit, sans-serif" }}>
            R7
          </span>

        </div>


        <h1 className="mb-1 text-2xl font-semibold text-[#000D61]">
          Entrar
        </h1>

        <p className="mb-7 text-sm text-[#6B7280]">
          Acesse o painel de recrutamento
        </p>


        <div className="space-y-4">

          <div>

            <label className="mb-1.5 block text-xs font-medium text-foreground">
              E-mail
            </label>

            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-10 w-full rounded-[5px] border border-transparent bg-[#F0F2FA] px-3 text-sm focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#427AF4]"
            />

          </div>


          <div>

            <label className="mb-1.5 block text-xs font-medium text-foreground">
              Senha
            </label>

            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-10 w-full rounded-[5px] border border-transparent bg-[#F0F2FA] px-3 text-sm focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#427AF4]"
            />

          </div>


          {error ? (
            <p className="text-sm text-red-600">
              {error}
            </p>
          ) : null}


          <button
            onClick={handleSubmit}
            disabled={loading}
            className="mt-2 h-10 w-full rounded-[5px] text-sm font-medium text-white transition-all hover:bg-[#1D44B8] disabled:cursor-not-allowed disabled:opacity-70"
            style={{ backgroundColor: NAVY }}
          >
            {loading ? "Entrando..." : "Entrar"}
          </button>

        </div>


        <p className="mt-10 text-center text-[10px] font-mono text-muted-foreground">
          R7 · v1.0 · © 2026
        </p>

      </div>

    </div>
  );
}


// ============================================================
// DASHBOARD
// ============================================================

function Dashboard({
  go,
}: {
  go: (s: Screen) => void;
}) {
  const [metrics, setMetrics] = useState({
    jobsActive: 0,
    applicationsTotal: 0,
    applicationsByMonth: [] as Array<{ month: string; value: number }>,
    analysesTotal: 0,
    analysesByMonth: [] as Array<{ month: string; value: number }>,
    tokensUsed: 0,
    analysisTimeTotal: 0,
  });

  const [loading, setLoading] = useState(true);

  useEffect(() => {

    async function load() {

      try {

        const data = await fetchDashboard();
        const legacyData = data as typeof data & { resumesCount?: number };

        setMetrics((current) => ({
          ...current,
          ...data,
          applicationsTotal: data.applicationsTotal ?? legacyData.resumesCount ?? current.applicationsTotal,
          applicationsByMonth: data.applicationsByMonth || current.applicationsByMonth,
          analysesByMonth: data.analysesByMonth || current.analysesByMonth,
          analysesTotal: data.analysesTotal ?? current.analysesTotal,
          tokensUsed: data.tokensUsed ?? current.tokensUsed,
          analysisTimeTotal: data.analysisTimeTotal ?? current.analysisTimeTotal,
        }));

      } finally {

        setLoading(false);

      }
    }

    load();

  }, []);


  return (
    <div className="w-full space-y-8">

      <div>

        <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-[#7D88A3]">
          {formatCurrentDate()}
        </p>

        <h2 className="text-2xl font-semibold tracking-[-0.02em] text-[#101B45]">
          Visão geral
        </h2>

        <p className="mt-1 max-w-xl text-sm leading-6 text-[#69738D]">
          Acompanhe o ritmo das vagas, candidaturas e análises realizadas pela equipe.
        </p>

      </div>


      <section className="space-y-4">
        <h3 className="border-l-2 border-[#427AF4] pl-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#27345F]">Vagas e candidaturas</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          {[
            { label: "Vagas ativas", value: loading ? "..." : String(metrics.jobsActive), icon: Briefcase },
            { label: "Candidaturas", value: loading ? "..." : String(metrics.applicationsTotal), icon: FileText },
          ].map(({ label, value, icon: Icon }) => (
            <div key={label} className="border-y border-border bg-white px-5 py-4 first:border-l-2 first:border-l-[#427AF4] sm:first:border-y">
              <div className="flex items-start justify-between gap-3">
                <p className="text-xl font-semibold font-mono text-foreground">{value}</p>
                <Icon size={17} className="text-[#427AF4]" />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{label}</p>
            </div>
          ))}
        </div>

        <div className="border-y border-border bg-white px-5 py-4">
          <p className="mb-4 text-xs font-medium text-muted-foreground">Candidaturas por mês</p>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={formatDashboardMonths(metrics.applicationsByMonth)} barSize={24}>
              <XAxis dataKey="m" tick={{ fontSize: 11, fill: "#9CA3AF" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "#9CA3AF" }} axisLine={false} tickLine={false} width={28} />
              <Tooltip contentStyle={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 4, fontSize: 12 }} cursor={{ fill: "#F0F2FA" }} />
              <Bar dataKey="v" fill={BLUE} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="space-y-4">
        <h3 className="border-l-2 border-[#839DEB] pl-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#6278C4]">Análises e uso</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          {[
            { label: "Análises realizadas no total", value: loading ? "..." : String(metrics.analysesTotal), icon: Activity },
            { label: "Tokens utilizados pela IA", value: loading ? "..." : metrics.tokensUsed.toLocaleString("pt-BR"), detail: loading ? "" : `Tempo total: ${formatAnalysisTime(metrics.analysisTimeTotal)}`, icon: Coins },
          ].map(({ label, value, detail, icon: Icon }) => (
            <div key={label} className="border-y border-[#C8D4F6] bg-white px-5 py-4 first:border-l-2 first:border-l-[#839DEB] sm:first:border-y">
              <div className="flex items-start justify-between gap-3">
                <p className="text-xl font-semibold font-mono text-foreground">{value}</p>
                <Icon size={17} className="text-[#427AF4]" />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{label}</p>
              {detail ? <p className="mt-2 text-[10px] text-[#6278C4]">{detail}</p> : null}
            </div>
          ))}
        </div>

        <div className="border-y border-[#C8D4F6] bg-white px-5 py-4">
          <p className="mb-4 text-xs font-medium text-[#6278C4]">Análises realizadas por mês</p>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={formatDashboardMonths(metrics.analysesByMonth)} barSize={24}>
              <XAxis dataKey="m" tick={{ fontSize: 11, fill: "#9CA3AF" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "#9CA3AF" }} axisLine={false} tickLine={false} width={28} />
              <Tooltip contentStyle={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 4, fontSize: 12 }} cursor={{ fill: "#F0F2FA" }} />
              <Bar dataKey="v" fill="#839DEB" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

    </div>
  );
}


// ============================================================
// JOBS
// ============================================================

function Jobs({
  go,
  onSelectJob,
}: {
  go: (s: Screen) => void;
  onSelectJob: (job: Job) => void;
}) {
  const [q, setQ] = useState("");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"active" | "finished">("active");


  useEffect(() => {

    async function load() {

      try {

        const data = await fetchJobs();

        setJobs((data as Job[]).filter((job) => job.status === "Ativa" || job.status === "Finalizada"));

      } finally {

        setLoading(false);

      }
    }

    load();

  }, []);


  const list = jobs
    .filter((j) => (tab === "finished" ? j.status === "Finalizada" : j.status === "Ativa"))
    .filter((j) => j.title.toLowerCase().includes(q.toLowerCase()));


  return (
    <div className="w-full space-y-6">

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">

        <div>

          <h2 className="text-lg font-semibold text-foreground">
            Vagas
          </h2>

          <p className="mt-0.5 text-xs text-muted-foreground">
            {jobs.length} vagas cadastradas
          </p>

        </div>


        <button
          onClick={() => go("new-job")}
          className="flex h-8 items-center gap-1.5 rounded px-4 text-xs font-medium text-white transition-all hover:opacity-90"
          style={{ backgroundColor: BLUE }}
        >
          <Plus size={13} />
          Nova vaga
        </button>

      </div>


      <div className="relative">

        <Search
          size={13}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
        />

        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar vaga..."
          className="h-8 w-full rounded border border-border bg-white pl-8 pr-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]"
        />

      </div>

      <div className="flex gap-1 border-b border-border">
        {[
          { id: "active" as const, label: "Vagas ativas" },
          { id: "finished" as const, label: "Vagas finalizadas" },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`border-b-2 px-3 py-2 text-xs font-medium transition ${tab === item.id ? "border-[#427AF4] text-[#1D44B8]" : "border-transparent text-muted-foreground hover:text-foreground"}`}
          >
            {item.label} ({jobs.filter((job) => item.id === "finished" ? job.status === "Finalizada" : job.status === "Ativa").length})
          </button>
        ))}
      </div>


      {loading ? (

        <EmptyState
          title="Carregando vagas"
          description="Aguarde enquanto buscamos as informações do backend."
        />

      ) : list.length === 0 ? (

        <EmptyState
          title={
            q
              ? "Nenhuma vaga encontrada"
              : "Nenhuma vaga cadastrada"
          }
          description={
            q
              ? "Tente outra palavra-chave."
              : "Adicione a primeira vaga para começar a organização."
          }
          action={
            <button
              onClick={() => go("new-job")}
              className="rounded bg-[#1D44B8] px-3 py-2 text-sm font-medium text-white"
            >
              Criar vaga
            </button>
          }
        />

      ) : (

        <div className="divide-y divide-border rounded-lg border border-border bg-white">

          {list.map((j) => (

            <div
              key={j.id}
              className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-[#FAFBFF] sm:flex-row sm:items-center sm:justify-between"
            >

              <div className="min-w-0 flex-1">

                <p className="text-sm font-medium text-foreground">
                  {j.title}
                </p>

                <p className="mt-0.5 text-xs text-muted-foreground">
                  {j.dept} · {j.location}
                </p>

              </div>


              <div className="flex items-center gap-3">

                <button
                  onClick={() => {
                    onSelectJob(j);
                    go("job-details");
                  }}
                  className="rounded border border-[#1D4ED8] px-3 py-1.5 text-xs font-medium text-[#1D4ED8] transition hover:bg-[#EEF4FF]"
                >
                  Detalhes
                </button>


                {j.status !== "Finalizada" ? (
                  <button
                    onClick={() => {
                      onSelectJob(j);
                      go("analysis");
                    }}
                    className="rounded border border-[#427AF4] px-3 py-1.5 text-xs font-medium text-[#427AF4] transition hover:bg-[#EEF4FF]"
                  >
                    Analisar
                  </button>
                ) : (
                  <Badge status="Finalizada" />
                )}

              </div>

            </div>

          ))}

        </div>

      )}

    </div>
  );
}


// ============================================================
// NOVA VAGA
// ============================================================

function NewJob({
  go,
}: {
  go: (s: Screen) => void;
}) {
  const [step, setStep] = useState(1);

  const [f, setF] = useState({
    title: "",
    dept: "",
    location: "",
    type: "CLT",
    regime: "Presencial",
    description: "",
    requirements: "",
  });

  const [saving, setSaving] = useState(false);

  const [error, setError] = useState<string | null>(null);


  const set =
    (k: string) =>
    (
      e: ChangeEvent<
        HTMLInputElement |
        HTMLTextAreaElement |
        HTMLSelectElement
      >
    ) =>
      setF((prev) => ({
        ...prev,
        [k]: e.target.value,
      }));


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

      setError(
        err instanceof Error
          ? err.message
          : "Erro ao criar vaga"
      );

    } finally {

      setSaving(false);

    }
  }


  return (
    <div className="w-full max-w-3xl space-y-7">

      <div>

        <button
          onClick={() => go("jobs")}
          className="mb-3 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          ← Voltar
        </button>

        <h2 className="text-lg font-semibold text-foreground">
          Nova vaga
        </h2>

        <p className="mt-0.5 text-xs text-muted-foreground">
          Etapa {step} de 3
        </p>

      </div>


      <div className="flex gap-1">

        {[1, 2, 3].map((i) => (

          <div
            key={i}
            className="h-0.5 flex-1 rounded-full transition-all"
            style={{
              backgroundColor:
                i <= step ? BLUE : "#D9D9D9",
            }}
          />

        ))}

      </div>


      <div className="space-y-4 rounded-lg border border-border bg-white p-6 shadow-sm">

        {step === 1 && (
          <>

            <div>

              <label className="mb-1.5 block text-xs font-medium text-foreground">
                Título da vaga
              </label>

              <input
                value={f.title}
                onChange={set("title")}
                placeholder="ex: Engenheiro de Software Sênior"
                className="h-9 w-full rounded border border-border bg-white px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]"
              />

            </div>


            <div className="grid gap-3 md:grid-cols-2">

              <div>

                <label className="mb-1.5 block text-xs font-medium text-foreground">
                  Departamento
                </label>

                <select
                  value={f.dept}
                  onChange={set("dept")}
                  className="h-9 w-full rounded border border-border bg-white px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]"
                >

                  <option value="">
                    Selecionar...
                  </option>

                  {[
                    "Tecnologia",
                    "Comercial",
                    "Jurídico",
                    "RH",
                    "Financeiro",
                  ].map((d) => (

                    <option
                      key={d}
                      value={d}
                    >
                      {d}
                    </option>

                  ))}

                </select>

              </div>


              <div>

                <label className="mb-1.5 block text-xs font-medium text-foreground">
                  Localização
                </label>

                <input
                  value={f.location}
                  onChange={set("location")}
                  placeholder="Cidade, UF ou Remoto"
                  className="h-9 w-full rounded border border-border bg-white px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]"
                />

              </div>

            </div>


            <div>

              <label className="mb-2 block text-xs font-medium text-foreground">
                Contrato
              </label>

              <div className="flex flex-wrap gap-2">

                {["CLT", "PJ", "Estágio"].map((t) => (

                  <button
                    key={t}
                    onClick={() =>
                      setF((prev) => ({
                        ...prev,
                        type: t,
                      }))
                    }
                    className={`h-8 flex-1 rounded border text-xs transition-all ${
                      f.type === t
                        ? "border-[#427AF4] bg-[#EEF4FF] text-[#1D44B8] font-medium"
                        : "border-border text-muted-foreground hover:border-[#839DEB]"
                    }`}
                  >
                    {t}
                  </button>

                ))}

              </div>

            </div>


            <div>

              <label className="mb-2 block text-xs font-medium text-foreground">
                Regime
              </label>

              <div className="flex flex-wrap gap-2">

                {[
                  "Presencial",
                  "Remoto",
                  "Híbrido",
                ].map((r) => (

                  <button
                    key={r}
                    onClick={() =>
                      setF((prev) => ({
                        ...prev,
                        regime: r,
                      }))
                    }
                    className={`h-8 flex-1 rounded border text-xs transition-all ${
                      f.regime === r
                        ? "border-[#427AF4] bg-[#EEF4FF] text-[#1D44B8] font-medium"
                        : "border-border text-muted-foreground hover:border-[#839DEB]"
                    }`}
                  >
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

              <label className="mb-1.5 block text-xs font-medium text-foreground">
                Descrição da vaga
              </label>

              <textarea
                value={f.description}
                onChange={set("description")}
                placeholder="Responsabilidades e contexto da posição..."
                rows={5}
                className="w-full resize-none rounded border border-border bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]"
              />

            </div>


            <div>

              <label className="mb-1.5 block text-xs font-medium text-foreground">
                Requisitos
              </label>

              <textarea
                value={f.requirements}
                onChange={set("requirements")}
                placeholder="Habilidades, experiências e formação necessárias..."
                rows={4}
                className="w-full resize-none rounded border border-border bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]"
              />

            </div>

          </>
        )}


        {step === 3 && (
          <>

            <p className="mb-2 text-sm text-muted-foreground">
              Revise antes de publicar.
            </p>

            {[
              ["Cargo", f.title || "—"],
              ["Departamento", f.dept || "—"],
              ["Local", f.location || "—"],
              ["Contrato", f.type],
              ["Regime", f.regime],
            ].map(([label, value]) => (

              <div
                key={label as string}
                className="flex items-center justify-between border-b border-border py-2.5 last:border-0"
              >

                <span className="text-xs text-muted-foreground">
                  {label as string}
                </span>

                <span className="text-sm font-medium text-foreground">
                  {value as string}
                </span>

              </div>

            ))}

          </>
        )}

      </div>


      <div className="flex justify-between gap-3">

        <button
          onClick={() =>
            step > 1
              ? setStep((s) => s - 1)
              : go("jobs")
          }
          className="h-8 rounded border border-border px-4 text-xs text-muted-foreground transition-colors hover:bg-white"
        >
          {step > 1 ? "Anterior" : "Cancelar"}
        </button>


        {error ? (
          <p className="text-sm text-red-600">
            {error}
          </p>
        ) : null}


        <button
          onClick={() =>
            step < 3
              ? setStep((s) => s + 1)
              : handleSave()
          }
          disabled={saving}
          className="h-8 rounded px-5 text-xs font-medium text-white transition-all hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-70"
          style={{
            backgroundColor:
              step === 3 ? ROYAL : BLUE,
          }}
        >
          {saving
            ? "Salvando..."
            : step === 3
              ? "Publicar"
              : "Continuar"}
        </button>

      </div>

    </div>
  );
}


// ============================================================
// CURRÍCULOS
// ============================================================

function Resumes({
  go,
  onSelectResume,
}: {
  go: (s: Screen) => void;
  onSelectResume?: (r: Resume) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const [files, setFiles] = useState<string[]>([]);
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [loading, setLoading] = useState(true);

  async function handleFiles(selectedFiles: File[]) {
    const pdfFiles = selectedFiles.filter(
      (file) => file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")
    );

    setFiles((previous) => [
      ...previous,
      ...pdfFiles.map((file) => file.name),
    ]);

    for (const file of pdfFiles) {
      try {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error("FileReader error"));
          reader.onload = () => {
            const result = reader.result as string;
            const parts = result.split(",");
            resolve(parts.length > 1 ? parts[1] : parts[0]);
          };
          reader.readAsDataURL(file);
        });

        const created = await createResume({
          fileBase64: base64,
          originalName: file.name,
          jobId: null,
        });

        setResumes((previous) => [created, ...previous]);
      } catch (error) {
        console.error("Erro ao enviar currículo:", error);
        window.alert(
          "Erro ao enviar currículo: " +
            (error instanceof Error ? error.message : String(error))
        );
      }
    }
  }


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

        <h2 className="text-lg font-semibold text-foreground">
          Currículos
        </h2>

        <p className="mt-0.5 text-xs text-muted-foreground">
          {resumes.length} recebidos
        </p>

      </div>


      <label
        htmlFor="resume-upload"
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={async (e) => {

          e.preventDefault();
          setDragging(false);

          await handleFiles(Array.from(e.dataTransfer.files));
        }}
        className={`block w-full cursor-pointer rounded-lg border-2 border-dashed px-6 py-8 text-center transition-all ${
          dragging
            ? "border-[#427AF4] bg-[#EEF4FF]"
            : "border-[#D9D9D9] hover:border-[#839DEB]"
        }`}
      >

        <Upload
          size={18}
          className="mx-auto mb-2"
          style={{
            color: dragging ? BLUE : PERI,
          }}
        />

        <p className="text-sm font-medium text-foreground">
          {dragging
            ? "Solte aqui"
            : "Arraste currículos ou clique"}
        </p>

        <p className="mt-0.5 text-xs text-muted-foreground">
          Selecione um ou mais arquivos PDF · até 10 MB cada
        </p>

        <input
          id="resume-upload"
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="sr-only"
          onChange={(e) => {
            void handleFiles(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />


        {files.map((f, i) => (

          <div
            key={`${f}-${i}`}
            className="mt-2 font-mono text-xs text-[#1D44B8]"
          >
            {f}
          </div>

        ))}

      </label>


      {loading ? (

        <EmptyState
          title="Carregando currículos"
          description="Buscando os candidatos cadastrados no backend."
        />

      ) : resumes.length === 0 ? (

        <EmptyState
          title="Nenhum currículo recebido"
          description="Os candidatos aparecerão aqui assim que forem enviados."
          action={
            <button
              onClick={() => go("analysis")}
              className="rounded bg-[#1D44B8] px-3 py-2 text-sm font-medium text-white"
            >
              Ir para análise
            </button>
          }
        />

      ) : (

        <div className="divide-y divide-border rounded-lg border border-border bg-white">

          {resumes.map((r) => (

            <div
              key={r.id}
              className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-[#FAFBFF] sm:flex-row sm:items-center"
            >

              <div
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white"
                style={{
                  backgroundColor:
                    [NAVY, ROYAL, BLUE, PERI, NAVY][
                      Number(r.id) % 5
                    ],
                }}
              >
                {formatCandidateName(r.name)
                  .split(" ")
                  .map((n) => n[0])
                  .join("")
                  .slice(0, 2)}
              </div>


              <div className="min-w-0 flex-1">

                <p className="text-sm font-medium text-foreground">
                  {formatCandidateName(r.name)}
                </p>

              </div>


              <div className="flex items-center gap-2">

                {r.hasFile && (
                  <button
                    type="button"
                    onClick={() => window.open(getResumeFileUrl(r.id), "_blank", "noopener,noreferrer")}
                    className="rounded border border-[#839DEB] px-3 py-1.5 text-xs font-medium text-[#1D44B8] transition hover:bg-[#EEF4FF]"
                  >
                    Visualizar currículo
                  </button>
                )}

                <button
                  onClick={async () => {

                    if (onSelectResume) {

                      try {

                        const all =
                          await fetchResumes();

                        const fresh =
                          (all as Resume[]).find(
                            (x) => x.id === r.id
                          ) || r;

                        onSelectResume(
                          fresh as Resume
                        );

                      } catch (e) {

                        onSelectResume(r);

                      }

                    } else {

                      go("analysis");

                    }

                  }}
                  className="rounded border border-[#427AF4] px-3 py-1.5 text-xs font-medium text-[#427AF4] transition hover:bg-[#EEF4FF]"
                >
                  Usar na análise
                </button>

                <button
                  type="button"
                  title="Excluir currículo"
                  aria-label={`Excluir currículo de ${formatCandidateName(r.name)}`}
                  onClick={async () => {
                    if (!window.confirm(`Excluir o currículo de ${formatCandidateName(r.name)}?`)) {
                      return;
                    }

                    try {
                      await deleteResume(r.id);
                      setResumes((previous) =>
                        previous.filter((resume) => resume.id !== r.id)
                      );
                    } catch (error) {
                      window.alert(
                        error instanceof Error
                          ? error.message
                          : "Erro ao excluir currículo"
                      );
                    }
                  }}
                  className="rounded border border-[#FCA5A5] p-1.5 text-[#B91C1C] transition hover:bg-[#FEF2F2]"
                >
                  <Trash2 size={15} />
                </button>


              </div>

            </div>

          ))}

        </div>

      )}

    </div>
  );
}


// ============================================================
// DETALHES DA VAGA
// ============================================================

function JobDetails({
  job,
  go,
  setSelectedJob,
}: {
  job: Job | null;
  go: (s: Screen) => void;
  setSelectedJob: (job: Job | null) => void;
}) {
  const [jobDetails, setJobDetails] =
    useState<Job | null>(job);

  const [loading, setLoading] =
    useState(!job);

  const [editing, setEditing] =
    useState(false);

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

  const [saving, setSaving] =
    useState(false);

  const [error, setError] =
    useState<string | null>(null);

  useEffect(() => {

    async function load() {

      if (!job) {
        setLoading(false);
        return;
      }

      setJobDetails(job);
      setError(null);

      const needsFetch =
        !job.description ||
        !job.requirements ||
        !job.type ||
        !job.regime;

      if (!needsFetch) {
        setLoading(false);
        return;
      }

      try {

        const data =
          await fetchJob(job.id);

        setJobDetails(data);

      } catch (err) {

        setError(
          err instanceof Error
            ? err.message
            : "Erro ao carregar detalhes da vaga"
        );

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
        regime:
          jobDetails.regime ||
          "Presencial",
        description:
          jobDetails.description || "",
        requirements:
          jobDetails.requirements || "",
        status: jobDetails.status,
      });

    }

  }, [jobDetails]);


  const setField =
    (key: keyof typeof form) =>
    (
      e: ChangeEvent<
        HTMLInputElement |
        HTMLTextAreaElement |
        HTMLSelectElement
      >
    ) =>
      setForm((prev) => ({
        ...prev,
        [key]: e.target.value,
      }));


  async function handleSave() {

    if (!jobDetails) {
      return;
    }

    setSaving(true);
    setError(null);

    try {

      const updated =
        await updateJob(jobDetails.id, {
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

      setError(
        err instanceof Error
          ? err.message
          : "Erro ao atualizar vaga"
      );

    } finally {

      setSaving(false);

    }
  }


  async function handleDelete() {

    if (!jobDetails) {
      return;
    }

    const confirmed =
      window.confirm(
        "Tem certeza de que deseja excluir esta vaga? Esta ação é irreversível."
      );

    if (!confirmed) {
      return;
    }

    setSaving(true);
    setError(null);

    try {

      await deleteJob(jobDetails.id);

      setSelectedJob(null);

      go("jobs");

    } catch (err) {

      setError(
        err instanceof Error
          ? err.message
          : "Erro ao excluir vaga"
      );

    } finally {

      setSaving(false);

    }
  }

  async function handleFinalize() {
    if (!jobDetails || jobDetails.status === "Finalizada") return;

    if (!window.confirm("Finalizar esta vaga? Ela continuará disponível na aba de vagas finalizadas.")) {
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const finalized = await finalizeJob(jobDetails.id);
      setJobDetails(finalized);
      setSelectedJob(finalized);
      go("jobs");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao finalizar vaga");
    } finally {
      setSaving(false);
    }
  }


  return (
    <div className="w-full max-w-3xl space-y-6">

      <button
        onClick={() => go("jobs")}
        className="text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        ← Voltar para vagas
      </button>


      <div className="rounded-xl border border-border bg-white p-6 shadow-sm">

        <div className="mb-5 flex items-center justify-between gap-3">

          <div>

            <h2 className="text-lg font-semibold text-foreground">
              Detalhes da vaga
            </h2>

            <p className="mt-1 text-sm text-muted-foreground">
              Veja e edite as informações desta vaga.
            </p>

          </div>


          <button
            onClick={() =>
              setEditing((prev) => !prev)
            }
            className="rounded border border-[#427AF4] px-3 py-1.5 text-xs font-medium text-[#427AF4] transition hover:bg-[#EEF4FF]"
          >
            {editing ? "Cancelar" : "Editar"}
          </button>

        </div>


        {loading ? (

          <p className="text-sm text-muted-foreground">
            Carregando detalhes da vaga...
          </p>

        ) : error ? (

          <p className="text-sm text-red-600">
            {error}
          </p>

        ) : jobDetails ? (

          <div className="space-y-4">

            <div>

              <div>

                <label className="mb-2 block text-xs font-medium text-foreground">
                  Título
                </label>

                {editing ? (

                  <input
                    value={form.title}
                    onChange={setField("title")}
                    className="h-9 w-full rounded border border-border bg-white px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]"
                  />

                ) : (

                  <p className="text-sm text-foreground">
                    {jobDetails.title}
                  </p>

                )}

              </div>


              <div>

                <label className="mb-2 block text-xs font-medium text-foreground">
                  Departamento
                </label>

                {editing ? (

                  <input
                    value={form.dept}
                    onChange={setField("dept")}
                    className="h-9 w-full rounded border border-border bg-white px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]"
                  />

                ) : (

                  <p className="text-sm text-foreground">
                    {jobDetails.dept}
                  </p>

                )}

              </div>

            </div>


            <div className="grid gap-4 md:grid-cols-2">

              <div>

                <label className="mb-2 block text-xs font-medium text-foreground">
                  Localização
                </label>

                {editing ? (

                  <input
                    value={form.location}
                    onChange={setField("location")}
                    className="h-9 w-full rounded border border-border bg-white px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]"
                  />

                ) : (

                  <p className="text-sm text-foreground">
                    {jobDetails.location}
                  </p>

                )}

              </div>

            </div>


            <div>

              <label className="mb-2 block text-xs font-medium text-foreground">
                Contrato
              </label>

              {editing ? (

                <select
                  value={form.type}
                  onChange={setField("type")}
                  className="h-9 w-full rounded border border-border bg-white px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]"
                >

                  {[
                    "CLT",
                    "PJ",
                    "Estágio",
                  ].map((option) => (

                    <option
                      key={option}
                      value={option}
                    >
                      {option}
                    </option>

                  ))}

                </select>

              ) : (

                <p className="text-sm text-foreground">
                  {jobDetails.type || "CLT"}
                </p>

              )}

            </div>


            <div>

              <label className="mb-2 block text-xs font-medium text-foreground">
                Regime
              </label>

              {editing ? (

                <select
                  value={form.regime}
                  onChange={setField("regime")}
                  className="h-9 w-full rounded border border-border bg-white px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]"
                >

                  {[
                    "Presencial",
                    "Remoto",
                    "Híbrido",
                  ].map((option) => (

                    <option
                      key={option}
                      value={option}
                    >
                      {option}
                    </option>

                  ))}

                </select>

              ) : (

                <p className="text-sm text-foreground">
                  {jobDetails.regime ||
                    "Presencial"}
                </p>

              )}

            </div>


            <div>

              <label className="mb-2 block text-xs font-medium text-foreground">
                Descrição
              </label>

              {editing ? (

                <textarea
                  value={form.description}
                  onChange={setField("description")}
                  rows={4}
                  className="w-full resize-none rounded border border-border bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]"
                />

              ) : (

                <p className="whitespace-pre-line text-sm text-foreground">
                  {jobDetails.description || "—"}
                </p>

              )}

            </div>


            <div>

              <label className="mb-2 block text-xs font-medium text-foreground">
                Requisitos
              </label>

              {editing ? (

                <textarea
                  value={form.requirements}
                  onChange={setField("requirements")}
                  rows={4}
                  className="w-full resize-none rounded border border-border bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]"
                />

              ) : (

                <p className="whitespace-pre-line text-sm text-foreground">
                  {jobDetails.requirements || "—"}
                </p>

              )}

            </div>


            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">

              {editing ? (

                <div className="flex gap-2">

                  <button
                    onClick={handleSave}
                    disabled={saving}
                    className="rounded bg-[#427AF4] px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    {saving
                      ? "Salvando..."
                      : "Salvar alterações"}
                  </button>


                  <button
                    onClick={() =>
                      setEditing(false)
                    }
                    className="rounded border border-border px-4 py-2 text-sm text-muted-foreground transition hover:bg-[#F7F8FC]"
                  >
                    Cancelar
                  </button>

                </div>

              ) : (

                <div className="flex flex-wrap gap-2">
                  {jobDetails.status !== "Finalizada" ? (
                    <button
                      onClick={handleFinalize}
                      disabled={saving}
                      className="rounded border border-[#D97706] px-4 py-2 text-sm font-medium text-[#B45309] transition hover:bg-[#FFFBEB] disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      {saving ? "Finalizando..." : "Finalizar vaga"}
                    </button>
                  ) : (
                    <Badge status="Finalizada" />
                  )}
                  <button
                    onClick={handleDelete}
                    disabled={saving}
                    className="rounded border border-[#EF4444] px-4 py-2 text-sm font-medium text-[#B91C1C] transition hover:bg-[#FEF2F2] disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    {saving ? "Excluindo..." : "Excluir vaga"}
                  </button>
                </div>

              )}

            </div>

          </div>

        ) : (

          <p className="text-sm text-muted-foreground">
            Vaga não encontrada ou ainda não carregada.
          </p>

        )}

      </div>

    </div>
  );
}


// ============================================================
// ANÁLISE DE CURRÍCULO
// ============================================================

function BatchAnalysis() {
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [selectedResumeIds, setSelectedResumeIds] = useState<string[]>([]);
  const [selectedJobIds, setSelectedJobIds] = useState<string[]>([]);
  const [result, setResult] = useState<BatchAnalysisResult | null>(null);
  const [selectedResultJob, setSelectedResultJob] = useState<string | null>(null);
  const [openResumePdf, setOpenResumePdf] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([fetchResumes(), fetchJobs()])
      .then(([loadedResumes, loadedJobs]) => {
        setResumes(loadedResumes as Resume[]);
        setJobs((loadedJobs as Job[]).filter((job) => job.status === "Ativa"));
      })
      .catch(() => setError("Não foi possível carregar currículos e vagas."))
      .finally(() => setLoading(false));
  }, []);

  function toggleSelection(
    id: string,
    selected: string[],
    setSelected: (ids: string[]) => void,
  ) {
    setSelected(
      selected.includes(id)
        ? selected.filter((selectedId) => selectedId !== id)
        : [...selected, id],
    );
  }

  async function handleBatchAnalysis() {
    if (!selectedResumeIds.length || !selectedJobIds.length) {
      setError("Selecione pelo menos um currículo e uma vaga.");
      return;
    }

    setAnalyzing(true);
    setError(null);
    setResult(null);
    setSelectedResultJob(null);

    try {
      const response = await matchResumesBatch({
        curriculos: resumes
          .filter((resume) => selectedResumeIds.includes(resume.id))
          .map((resume) => ({
            nome: formatCandidateName(resume.name),
            texto: resume.extractedText || resume.skills.join(", "),
          })),
        vagas: jobs
          .filter((job) => selectedJobIds.includes(job.id))
          .map((job) => ({
            nome: job.title,
            texto: job.requirements || job.description || "",
          })),
      });
      setResult(response);
      await Promise.all(response.analises.map(async (analysis) => {
        const resume = resumes.find((item) => formatCandidateName(item.name) === analysis.nome_curriculo);
        if (resume) {
          const resultData = analysis.resultado || {};
          const score = typeof resultData.score_medio === "number" ? resultData.score_medio : undefined;
          await updateResumeAnalysis(resume.id, resultData, score);
        }
      }));
      const modelTokensTotal = response.analises.reduce((total, analysis) => {
        const result = analysis.resultado;
        if (!result || typeof result !== "object") return total;

        const resultData = result as Record<string, unknown>;
        const tokens = Number(resultData.tokens_total);
        if (Number.isFinite(tokens)) return total + tokens;

        const modelResults = Array.isArray(resultData.resultados) ? resultData.resultados : [];
        return total + modelResults.reduce((modelTotal, model) => {
          if (!model || typeof model !== "object") return modelTotal;
          const modelTokens = Number((model as Record<string, unknown>).tokens_total);
          return modelTotal + (Number.isFinite(modelTokens) ? modelTokens : 0);
        }, 0);
      }, 0);
      const tokensTotal = Number.isFinite(response.tokens_total) ? response.tokens_total ?? 0 : modelTokensTotal;
      const resultTimeTotal = response.analises.reduce((total, analysis) => {
        const result = analysis.resultado;
        const time = result && typeof result === "object" && "tempo_total" in result
          ? Number(result.tempo_total)
          : 0;
        return total + (Number.isFinite(time) ? time : 0);
      }, 0);
      const analysisTimeTotal = Number.isFinite(response.tempo_total) ? response.tempo_total ?? 0 : resultTimeTotal;
      await recordAnalysis(response.quantidade_analises, tokensTotal, analysisTimeTotal);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Erro na análise em lote.");
    } finally {
      setAnalyzing(false);
    }
  }

  return (
    <div className="w-full space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Análise em lote</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Compare vários currículos com várias vagas de uma só vez.
        </p>
      </div>

      {loading ? (
        <EmptyState title="Carregando dados" description="Buscando currículos e vagas disponíveis." />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {[
            {
              title: "Currículos",
              items: resumes,
              selected: selectedResumeIds,
              setSelected: setSelectedResumeIds,
              label: (resume: Resume) => formatCandidateName(resume.name),
              detail: (resume: Resume) => resume.skills.length ? resume.skills.join(", ") : "Nenhuma habilidade identificada",
              selectAll: true,
            },
            {
              title: "Vagas",
              items: jobs,
              selected: selectedJobIds,
              setSelected: setSelectedJobIds,
              label: (job: Job) => job.title,
              detail: (job: Job) => job.requirements || job.description || "Sem requisitos cadastrados",
              selectAll: false,
            },
          ].map(({ title, items, selected, setSelected, label, detail, selectAll }) => (
            <section key={title} className="rounded-xl border border-border bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-foreground">{title}</h3>
                <div className="flex items-center gap-3">
                  {selectAll && items.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelected(selected.length === items.length ? [] : items.map((item) => item.id))}
                      className="text-xs font-medium text-[#1D44B8] hover:underline"
                    >
                      {selected.length === items.length ? "Limpar seleção" : "Selecionar todos"}
                    </button>
                  )}
                  <span className="text-xs text-muted-foreground">{selected.length} selecionado(s)</span>
                </div>
              </div>
              <div className="max-h-72 space-y-2 overflow-y-auto">
                {items.length ? items.map((item) => (
                  <label key={item.id} className="flex cursor-pointer gap-3 rounded-lg border border-border p-3 transition-colors hover:bg-[#FAFBFF]">
                    <input
                      type="checkbox"
                      checked={selected.includes(item.id)}
                      onChange={() => toggleSelection(item.id, selected, setSelected)}
                      className="mt-1 h-4 w-4 accent-[#427AF4]"
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-foreground">{label(item)}</span>
                      <span className="mt-1 block line-clamp-2 text-xs text-muted-foreground">{detail(item)}</span>
                    </span>
                  </label>
                )) : (
                  <p className="py-6 text-center text-sm text-muted-foreground">Nenhum item cadastrado.</p>
                )}
              </div>
            </section>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <button
          onClick={handleBatchAnalysis}
          disabled={loading || analyzing || !selectedResumeIds.length || !selectedJobIds.length}
          className="rounded bg-[#427AF4] px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {analyzing ? "Analisando combinações..." : "Analisar selecionados"}
        </button>
        {selectedResumeIds.length > 0 && selectedJobIds.length > 0 && (
          <span className="text-xs text-muted-foreground">
            Serão realizadas {selectedResumeIds.length * selectedJobIds.length} análise(s).
          </span>
        )}
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {result && (
        <section className="border-y border-border bg-white p-5 shadow-sm">
          {(() => {
            const getMatchPercent = (analysis: BatchAnalysisResult["analises"][number]) => {
              const data = analysis.resultado || {};
              const match = typeof data.match_medio === "number" ? data.match_medio : 0;
              return match <= 1 ? match * 100 : match;
            };
            const sortedAnalyses = [...result.analises].sort((left, right) => {
              const matchOrder = getMatchPercent(right) - getMatchPercent(left);
              return matchOrder || left.nome_vaga.localeCompare(right.nome_vaga, "pt-BR");
            });
            const analysesByJob = sortedAnalyses.reduce((groups, analysis) => {
              const existing = groups.get(analysis.nome_vaga) || [];
              existing.push(analysis);
              groups.set(analysis.nome_vaga, existing);
              return groups;
            }, new Map<string, BatchAnalysisResult["analises"]>());
            const selectedAnalyses = selectedResultJob ? analysesByJob.get(selectedResultJob) || [] : [];

            return (
              <>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    {selectedResultJob && (
                      <button
                        type="button"
                        onClick={() => setSelectedResultJob(null)}
                        className="mb-2 text-xs font-medium text-[#1D44B8] hover:underline"
                      >
                        ← Voltar para vagas
                      </button>
                    )}
                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#427AF4]">
                      Triagem por vaga
                    </p>
                    <h3 className="text-xl font-semibold tracking-[-0.02em] text-[#101B45]">
                      {selectedResultJob || "Resultados por vaga"}
                    </h3>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {selectedResultJob ? `${selectedAnalyses.length} análise(s)` : `${result.quantidade_analises} análise(s)`}
                  </span>
                </div>
                {!selectedResultJob ? (
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {Array.from(analysesByJob.entries()).map(([jobName, analyses]) => {
                      const topMatch = getMatchPercent(analyses[0]);
                      return (
                        <button
                          key={jobName}
                          type="button"
                          onClick={() => setSelectedResultJob(jobName)}
                          className="group border-l-2 border-[#DCE5FA] bg-[#FBFCFE] p-4 text-left transition hover:border-[#427AF4] hover:bg-[#F4F7FF]"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <h4 className="text-sm font-semibold text-foreground">{jobName}</h4>
                            <span className="text-lg text-[#427AF4] transition-transform group-hover:translate-x-1">→</span>
                          </div>
                          <p className="mt-3 text-xs text-muted-foreground">{analyses.length} candidato(s) analisado(s)</p>
                          <p className="mt-1 text-xs text-muted-foreground">Maior match: <span className="font-semibold text-[#1D44B8]">{topMatch.toFixed(1)}%</span></p>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="max-h-[38rem] space-y-3 overflow-y-auto pr-1">
                {selectedAnalyses.map((analysis, index) => {
                  const data = analysis.resultado || {};
                  const match = typeof data.match_medio === "number" ? data.match_medio : 0;
                  const score = typeof data.score_medio === "number" ? data.score_medio : 0;
                  const matchPercent = match <= 1 ? match * 100 : match;
                  const competencies = data.competencias && typeof data.competencias === "object"
                    ? Object.entries(data.competencias as Record<string, unknown>)
                    : [];
                  const models = Array.isArray(data.resultados) ? data.resultados : [];
                  const statusColor = matchPercent >= 70
                    ? "text-emerald-700 bg-emerald-50"
                    : matchPercent >= 40
                      ? "text-amber-700 bg-amber-50"
                      : "text-rose-700 bg-rose-50";

                  return (
                    <article key={`${analysis.nome_curriculo}-${analysis.nome_vaga}-${index}`} className="overflow-hidden border-b border-border bg-[#FBFCFE] last:border-b-0">
                      <div className="flex flex-col gap-3 border-b border-border bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <p className="truncate text-[15px] font-semibold text-[#101B45]">{formatCandidateName(analysis.nome_curriculo)}</p>
                          <p className="mt-1 truncate text-xs text-muted-foreground">Comparação com {analysis.nome_vaga}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          {(() => {
                            const resume = resumes.find((item) => formatCandidateName(item.name) === analysis.nome_curriculo);
                            return resume?.hasFile ? (
                              <button
                                type="button"
                                onClick={() => setOpenResumePdf((current) => current === resume.id ? null : resume.id)}
                                className="shrink-0 rounded border border-[#839DEB] px-3 py-1.5 text-xs font-medium text-[#1D44B8] transition hover:bg-[#EEF4FF]"
                              >
                                {openResumePdf === resume.id ? "Ocultar currículo" : "Visualizar currículo"}
                              </button>
                            ) : null;
                          })()}
                          <div className={`flex w-fit items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold ${statusColor}`}>
                            <span className="text-[10px] font-medium uppercase">Match</span>
                            {matchPercent.toFixed(1)}%
                          </div>
                        </div>
                      </div>

                      {(() => {
                        const resume = resumes.find((item) => formatCandidateName(item.name) === analysis.nome_curriculo);
                        return resume?.hasFile && openResumePdf === resume.id ? (
                          <iframe
                            title={`Currículo completo de ${formatCandidateName(resume.name)}`}
                            src={getResumeFileUrl(resume.id)}
                            className="h-[70vh] min-h-[30rem] w-full border-b border-border bg-white"
                          />
                        ) : null;
                      })()}

                      <div className="grid border-y border-border bg-white sm:grid-cols-2 lg:grid-cols-4">
                        <div className="border-b-2 border-[#427AF4] p-3 sm:border-r">
                          <p className="text-[10px] font-medium uppercase text-muted-foreground">Match médio</p>
                          <p className="mt-1 text-xl font-semibold text-[#1D44B8]">{matchPercent.toFixed(1)}%</p>
                        </div>
                        <div className="border-b border-border p-3 sm:border-r">
                          <p className="text-[10px] font-medium uppercase text-muted-foreground">Score médio</p>
                          <p className="mt-1 text-xl font-semibold text-foreground">{score.toFixed(3)}</p>
                        </div>
                        <div className="border-b border-border p-3 lg:border-r">
                          <p className="text-[10px] font-medium uppercase text-muted-foreground">Modelos</p>
                          <p className="mt-1 text-xl font-semibold text-foreground">{data.modelos_executados ?? 0}<span className="text-sm font-normal text-muted-foreground"> / {data.quantidade_modelos ?? 0}</span></p>
                        </div>
                        <div className="p-3">
                          <p className="text-[10px] font-medium uppercase text-muted-foreground">Tempo total</p>
                          <p className="mt-1 text-xl font-semibold text-foreground">{typeof data.tempo_total === "number" ? data.tempo_total.toFixed(2) : "0.00"}<span className="text-sm font-normal text-muted-foreground">s</span></p>
                        </div>
                      </div>

                      {(competencies.length > 0 || models.length > 0) && (
                        <div className="border-t border-border px-4 pb-2">
                          {competencies.length > 0 && (
                            <details className="border-b border-border">
                              <summary className="cursor-pointer py-3 text-xs font-semibold text-[#27345F]">Competências identificadas</summary>
                              <div className="grid gap-3 border-t border-border p-4 sm:grid-cols-2">
                                {competencies.map(([name, value]) => (
                                  <div key={name}>
                                    <p className="text-[10px] font-medium uppercase text-muted-foreground">{name.replaceAll("_", " ")}</p>
                                    <p className="mt-1 text-xs text-foreground">
                                      {Array.isArray(value) ? value.join(", ") || "Nenhuma" : typeof value === "object" ? JSON.stringify(value) : String(value)}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            </details>
                          )}
                          {models.length > 0 && (
                            <details className="border-b border-border">
                              <summary className="cursor-pointer py-3 text-xs font-semibold text-[#27345F]">Detalhes dos modelos executados</summary>
                              <div className="border-t border-border">
                                {models.map((model, modelIndex) => {
                                  const modelData = typeof model === "object" && model !== null ? model as Record<string, unknown> : {};
                                  const modelMatch = typeof modelData.match === "number" ? modelData.match : null;
                                  return (
                                    <div key={modelIndex} className="flex flex-col gap-1 border-b border-border py-3 last:border-b-0 sm:flex-row sm:items-center sm:justify-between">
                                      <span className="text-xs font-medium text-foreground">{String(modelData.modelo || modelData.nome || `Modelo ${modelIndex + 1}`)}</span>
                                      <span className="text-xs text-muted-foreground">{modelMatch === null ? "Resultado disponível" : `${(modelMatch <= 1 ? modelMatch * 100 : modelMatch).toFixed(1)}% de match`}</span>
                                    </div>
                                  );
                                })}
                              </div>
                            </details>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
                  </div>
                )}
              </>
            );
          })()}
        </section>
      )}
    </div>
  );
}


// ============================================================
// ANÁLISE DE CURRÍCULO
// ============================================================

function Analysis({
  job,
  setJob,
  resume,
  setResume,
  go,
}: {
  job: Job | null;
  setJob: (job: Job | null) => void;
  resume: Resume | null;
  setResume: (r: Resume | null) => void;
  go: (s: Screen) => void;
}) {
  const [cv, setCv] =
    useState<string>(resume?.extractedText || resume?.skills.join(", ") || "");

  const [result, setResult] =
    useState<AnalysisResult | null>(null);

  const [loading, setLoading] =
    useState(false);

  const [error, setError] =
    useState<string | null>(null);

  const [showResumePdf, setShowResumePdf] =
    useState(false);

  const [availableJobs, setAvailableJobs] =
    useState<Job[]>([]);

  useEffect(() => {
    if (job) return;

    fetchJobs().then((jobs) => {
      setAvailableJobs((jobs as Job[]).filter((availableJob) => availableJob.status === "Ativa"));
    }).catch(() => {
      setAvailableJobs([]);
    });
  }, [job]);


  // ==========================================================
  // CHAMADA DA IA
  // ==========================================================

  async function handleAnalyze() {

    if (!job) {

      setError(
        "Selecione uma vaga antes de analisar o currículo."
      );

      return;
    }

    if (job.status === "Finalizada") {
      setError("Vagas finalizadas não podem receber novas análises.");
      return;
    }


    const usedCv = cv.trim();


    if (!usedCv) {

      setError(
        resume
          ? "O currículo selecionado não possui texto extraído. Cole o texto ou selecione outro currículo."
          : "Insira o texto do currículo para análise."
      );

      return;
    }


    async function loadRequirements() {

      if (
        job.requirements &&
        job.requirements.trim()
      ) {

        return job.requirements.trim();

      }


      const detailedJob =
        await fetchJob(job.id);

      return (
        detailedJob.requirements?.trim() ||
        ""
      );
    }


    setLoading(true);
    setError(null);
    setResult(null);


    try {

      const requirements =
        await loadRequirements();


      if (!requirements) {

        setError(
          "A vaga selecionada não possui requisitos definidos. Preencha o campo de requisitos na vaga."
        );

        return;
      }


      const usedCvForRequest = cv;


      // ========================================================
      // AQUI PEGAMOS O RETORNO DA IA
      // ========================================================

      const data = await matchResume({
        cv: usedCvForRequest,
        vaga: requirements,
      });


      // ========================================================
      // SALVA O RETORNO NO ESTADO
      // ========================================================

      const analysisData = data as unknown as AnalysisResult;
      setResult(analysisData);
      if (resume) {
        const score = Number.isFinite(analysisData.score_medio) ? analysisData.score_medio : undefined;
        await updateResumeAnalysis(resume.id, analysisData as unknown as Record<string, unknown>, score);
      }
      const modelTokensTotal = Array.isArray(analysisData.resultados)
        ? analysisData.resultados.reduce((total, model) => total + (Number.isFinite(model.tokens_total) ? model.tokens_total : 0), 0)
        : 0;
      const tokensTotal = Number.isFinite(analysisData.tokens_total) ? analysisData.tokens_total : modelTokensTotal;
      const analysisTimeTotal = Number.isFinite(analysisData.tempo_total) ? analysisData.tempo_total ?? 0 : 0;
      await recordAnalysis(1, tokensTotal, analysisTimeTotal);


    } catch (err) {

      setError(
        err instanceof Error
          ? err.message
          : "Erro ao analisar currículo"
      );

    } finally {

      setLoading(false);

    }
  }


  // ==========================================================
  // ATUALIZA CV QUANDO TROCA O CURRÍCULO
  // ==========================================================

  useEffect(() => {

    setCv(resume?.extractedText || resume?.skills.join(", ") || "");

  }, [resume]);


  const hasCv = Boolean(
    cv && cv.trim()
  );


  return (
    <div className="w-full space-y-6">

      {/* ======================================================
          VOLTAR
         ====================================================== */}

      <button
        onClick={() => go("jobs")}
        className="text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        ← Voltar para vagas
      </button>


      {/* ======================================================
          DADOS DA ANÁLISE
         ====================================================== */}

      <div className="rounded-xl border border-border bg-white p-6 shadow-sm">

        <div className="mb-5">

          <h2 className="text-lg font-semibold text-foreground">
            Análise de currículo
          </h2>


          {job ? (

            <p className="mt-1 text-sm text-muted-foreground">
              Usando a vaga selecionada:{" "}
              <span className="font-medium text-foreground">
                {job.title}
              </span>{" "}
              · {job.dept} · {job.location}
            </p>

          ) : (

            <p className="mt-1 text-sm text-muted-foreground">
              Selecione uma vaga para iniciar a análise.
            </p>

          )}


          {/* CURRÍCULO SELECIONADO */}

          <div className="mt-4 flex items-center justify-between gap-3">

            {resume ? (

              <div className="flex items-center gap-3">

                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EEF4FF] font-semibold text-[#1D44B8]">
                  {formatCandidateName(resume.name)
                    .split(" ")
                    .map((n) => n[0])
                    .join("")
                    .slice(0, 2)}
                </div>


                <div>

                  <p className="text-sm font-medium text-foreground">
                    {formatCandidateName(resume.name)}
                  </p>

                  <p className="text-xs text-muted-foreground">
                    {resume.email}
                  </p>

                </div>

              </div>

            ) : (

              <p className="text-sm text-muted-foreground">
                Nenhum currículo selecionado para análise.
              </p>

            )}


            <button
              onClick={() => {
                setResume(null);
                go("resumes");
              }}
              className="h-8 rounded border border-[#427AF4] px-3 py-1.5 text-xs font-medium text-[#427AF4] transition hover:bg-[#EEF4FF]"
            >
              {resume
                ? "Trocar currículo"
                : "Selecionar currículo"}
            </button>

          </div>

        </div>


        {job ? null : (
          <div className="mb-4">
            <label className="mb-2 block text-xs font-medium text-foreground">
              Vaga para comparação
            </label>
            <select
              value=""
              onChange={(event) => {
                const selected = availableJobs.find(
                  (availableJob) => availableJob.id === event.target.value,
                );
                if (selected) setJob(selected);
              }}
              className="h-10 w-full rounded border border-border bg-white px-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]"
            >
              <option value="" disabled>
                Selecione uma vaga
              </option>
              {availableJobs.map((availableJob) => (
                <option key={availableJob.id} value={availableJob.id}>
                  {availableJob.title} · {availableJob.location}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* ====================================================
          TEXTO DO CURRÍCULO
           ==================================================== */}

        <div className="space-y-4">

          <div>

            <label className="mb-2 block text-xs font-medium text-foreground">
              Texto do currículo
            </label>

            <textarea
              value={resume?.hasFile ? "" : cv}
              onChange={(event) => setCv(event.target.value)}
              placeholder={resume?.hasFile ? "O texto extraído está disponível para a análise. Visualize o PDF completo no resultado." : "Escreva ou cole aqui o texto do currículo..."}
              readOnly={Boolean(resume?.hasFile)}
              rows={6}
              className="w-full resize-none rounded border border-border bg-[#FAFBFF] px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4] read-only:cursor-default"
            />

          </div>


          <button
            onClick={handleAnalyze}
            disabled={
              !job ||
              !hasCv ||
              loading
            }
            className="rounded bg-[#427AF4] px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {loading
              ? "Analisando..."
              : "Analisar currículo"}
          </button>


          {error ? (

            <p className="text-sm text-red-600">
              {error}
            </p>

          ) : null}

        </div>

      </div>


      {/* ======================================================
          RESULTADO DA IA
         ====================================================== */}

      <div className="border-y border-border bg-white p-6 shadow-sm">

        <div className="mb-6 flex flex-col gap-2 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">

          <div>
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#427AF4]">
              Parecer de compatibilidade
            </p>
            <h3 className="text-xl font-semibold tracking-[-0.02em] text-[#101B45]">
              Resultado da análise
            </h3>
          </div>

          <p className="text-xs text-muted-foreground">
            {result?.modelos_executados || 0} modelos · {result ? formatAnalysisTime(result.tempo_total) : "aguardando processamento"}
          </p>

        </div>


        {/* ====================================================
            CARREGANDO
           ==================================================== */}

        {loading ? (

          <div className="rounded-lg border border-border bg-slate-50 p-6 text-center">

            <p className="text-sm font-medium text-foreground">
              Analisando currículo...
            </p>

            <p className="mt-1 text-xs text-muted-foreground">
              Executando os modelos de IA e calculando os resultados.
            </p>

          </div>

        ) : result ? (

          <div className="space-y-6">

            {resume?.hasFile ? (
              <div className="rounded-lg border border-[#C8D4F6] bg-[#FAFBFF] p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      Currículo analisado
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Visualize o arquivo PDF completo de {formatCandidateName(resume.name)}.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowResumePdf((visible) => !visible)}
                    className="w-fit rounded border border-[#427AF4] px-3 py-1.5 text-xs font-medium text-[#1D44B8] transition hover:bg-[#EEF4FF]"
                  >
                    {showResumePdf ? "Ocultar currículo" : "Visualizar currículo completo"}
                  </button>
                </div>
                {showResumePdf ? (
                  <iframe
                    title={`Currículo completo de ${formatCandidateName(resume.name)}`}
                    src={getResumeFileUrl(resume.id)}
                    className="mt-4 h-[70vh] min-h-[30rem] w-full rounded border border-border bg-white"
                  />
                ) : null}
              </div>
            ) : (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
                O PDF deste currículo não está disponível. Currículos antigos precisam ser enviados novamente para armazenar o arquivo.
              </p>
            )}

            {/* ==================================================
                RESUMO GERAL
               ================================================== */}

            <div className="grid border-y border-border bg-[#FBFCFE] md:grid-cols-4">

              {/* MATCH MÉDIO */}

              <div className="border-b-2 border-[#427AF4] p-4 md:border-b-0 md:border-r">

                <p className="text-[10px] font-medium uppercase text-muted-foreground">
                  Match médio
                </p>

                <p className="mt-2 text-3xl font-semibold text-[#1D44B8]">
                  {result.match_medio.toFixed(2)}%
                </p>

                <p className="mt-1 text-[11px] text-muted-foreground">
                  Média dos modelos
                </p>

              </div>


              {/* COMPETÊNCIAS */}

              <div className="border-b border-border p-4 md:border-b-0 md:border-r">

                <p className="text-[10px] font-medium uppercase text-muted-foreground">
                  Competências
                </p>

                <p className="mt-2 text-3xl font-semibold text-foreground">
                  {result.competencias.percentual.toFixed(2)}%
                </p>

                <p className="mt-1 text-[11px] text-muted-foreground">
                  Requisitos encontrados
                </p>

              </div>


              {/* MODELOS */}

              <div className="border-b border-border p-4 md:border-b-0 md:border-r">

                <p className="text-[10px] font-medium uppercase text-muted-foreground">
                  Modelos
                </p>

                <p className="mt-2 text-3xl font-semibold text-foreground">
                  {result.modelos_executados}
                </p>

                <p className="mt-1 text-[11px] text-muted-foreground">
                  de {result.quantidade_modelos} disponíveis
                </p>

              </div>


              {/* TEMPO */}

              <div className="p-4">

                <p className="text-[10px] font-medium uppercase text-muted-foreground">
                  Tempo total
                </p>

                <p className="mt-2 text-3xl font-semibold text-foreground">
                  {result.tempo_total.toFixed(3)}s
                </p>

                <p className="mt-1 text-[11px] text-muted-foreground">
                  Processamento da análise
                </p>

              </div>

            </div>


            {/* ==================================================
                ANÁLISE DE COMPETÊNCIAS
               ================================================== */}

            <div className="border-t-2 border-[#DCE5FA] pt-5">

              <div className="mb-4">

                <h4 className="text-base font-semibold text-[#101B45]">
                  Análise de competências
                </h4>

                <p className="mt-1 text-xs text-muted-foreground">
                  Comparação entre as competências encontradas no currículo e os requisitos da vaga.
                </p>

              </div>


              <div className="grid gap-4 md:grid-cols-3">

                {/* EM COMUM */}

                <div className="border-l-2 border-emerald-400 bg-emerald-50/40 p-4">

                  <p className="text-[10px] font-medium uppercase text-green-600">
                    Em comum
                  </p>

                  {result.competencias.em_comum.length > 0 ? (

                    <div className="mt-3 flex flex-wrap gap-2">

                      {result.competencias.em_comum.map(
                        (skill) => (

                          <span
                            key={skill}
                            className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700"
                          >
                            {skill}
                          </span>

                        )
                      )}

                    </div>

                  ) : (

                    <p className="mt-3 text-xs text-muted-foreground">
                      Nenhuma competência em comum.
                    </p>

                  )}

                </div>


                {/* CV NÃO EXIGIDAS */}

                <div className="border-l-2 border-[#839DEB] bg-[#F3F6FF] p-4">

                  <p className="text-[10px] font-medium uppercase text-blue-600">
                    CV não exigidas
                  </p>

                  {result.competencias.cv_nao_exigidas.length > 0 ? (

                    <div className="mt-3 flex flex-wrap gap-2">

                      {result.competencias.cv_nao_exigidas.map(
                        (skill) => (

                          <span
                            key={skill}
                            className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700"
                          >
                            {skill}
                          </span>

                        )
                      )}

                    </div>

                  ) : (

                    <p className="mt-3 text-xs text-muted-foreground">
                      Nenhuma.
                    </p>

                  )}

                </div>


                {/* VAGA NÃO ENCONTRADAS */}

                <div className="border-l-2 border-rose-300 bg-rose-50/40 p-4">

                  <p className="text-[10px] font-medium uppercase text-red-600">
                    Requisitos não encontrados
                  </p>

                  {result.competencias.vaga_nao_encontradas.length > 0 ? (

                    <div className="mt-3 flex flex-wrap gap-2">

                      {result.competencias.vaga_nao_encontradas.map(
                        (skill) => (

                          <span
                            key={skill}
                            className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700"
                          >
                            {skill}
                          </span>

                        )
                      )}

                    </div>

                  ) : (

                    <p className="mt-3 text-xs text-muted-foreground">
                      Todos os requisitos foram encontrados.
                    </p>

                  )}

                </div>

              </div>


              {/* COMPETÊNCIAS DO CV */}

              <div className="mt-4 border-t border-border pt-4">

                <p className="text-[10px] font-medium uppercase text-muted-foreground">
                  Competências encontradas no currículo
                </p>

                <div className="mt-3 flex flex-wrap gap-2">

                  {result.competencias.cv.map(
                    (skill) => (

                      <span
                        key={skill}
                        className="rounded-full bg-[#EEF4FF] px-2.5 py-1 text-xs font-medium text-[#1D44B8]"
                      >
                        {skill}
                      </span>

                    )
                  )}

                </div>

              </div>


              {/* COMPETÊNCIAS DA VAGA */}

              <div className="mt-4 border-t border-border pt-4">

                <p className="text-[10px] font-medium uppercase text-muted-foreground">
                  Competências exigidas pela vaga
                </p>

                <div className="mt-3 flex flex-wrap gap-2">

                  {result.competencias.vaga.map(
                    (skill) => (

                      <span
                        key={skill}
                        className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
                      >
                        {skill}
                      </span>

                    )
                  )}

                </div>

              </div>

            </div>


            {/* ==================================================
                RESULTADO POR MODELO
               ================================================== */}

            <div>

              <div className="mb-4">

                <h4 className="text-base font-semibold text-[#101B45]">
                  Resultado por modelo
                </h4>

                <p className="mt-1 text-xs text-muted-foreground">
                  Comparação individual dos modelos utilizados na análise.
                </p>

              </div>


              <div className="space-y-4">

                {result.resultados.map(
                  (model) => (

                    <div
                      key={model.modelo}
                      className="border-b border-border py-4 last:border-b-0"
                    >

                      {/* CABEÇALHO */}

                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">

                        <div>

                          <p className="text-sm font-semibold text-foreground">
                            {model.modelo}
                          </p>

                          <p className="mt-1 text-[11px] text-muted-foreground">
                            Status:{" "}
                            <span className="font-medium text-green-600">
                              {model.status}
                            </span>
                          </p>

                        </div>


                        <div className="text-left sm:text-right">

                          <p className="text-[10px] uppercase text-muted-foreground">
                            Match
                          </p>

                          <p className="text-2xl font-semibold text-[#1D44B8]">
                            {model.match.toFixed(2)}%
                          </p>

                        </div>

                      </div>


                      {/* INFORMAÇÕES */}

                      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">

                        <div className="rounded border border-border bg-slate-50 p-3">

                          <p className="text-[10px] uppercase text-muted-foreground">
                            Competências
                          </p>

                          <p className="mt-1 text-sm font-semibold text-foreground">
                            {model.percentual_competencias.toFixed(2)}%
                          </p>

                        </div>


                        <div className="rounded border border-border bg-slate-50 p-3">

                          <p className="text-[10px] uppercase text-muted-foreground">
                            Dimensão
                          </p>

                          <p className="mt-1 text-sm font-semibold text-foreground">
                            {model.dimensao}
                          </p>

                        </div>


                        <div className="rounded border border-border bg-slate-50 p-3">

                          <p className="text-[10px] uppercase text-muted-foreground">
                            Tokens CV
                          </p>

                          <p className="mt-1 text-sm font-semibold text-foreground">
                            {model.tokens_cv}
                          </p>

                        </div>


                        <div className="rounded border border-border bg-slate-50 p-3">

                          <p className="text-[10px] uppercase text-muted-foreground">
                            Tokens vaga
                          </p>

                          <p className="mt-1 text-sm font-semibold text-foreground">
                            {model.tokens_vaga}
                          </p>

                        </div>

                      </div>


                      {/* COMPETÊNCIAS DO MODELO */}

                      <div className="mt-5 grid gap-4 md:grid-cols-3">

                        {/* EM COMUM */}

                        <div>

                          <p className="text-[10px] font-medium uppercase text-green-600">
                            Em comum
                          </p>

                          <div className="mt-2 flex flex-wrap gap-1.5">

                            {model.competencias_em_comum.length > 0 ? (

                              model.competencias_em_comum.map(
                                (skill) => (

                                  <span
                                    key={skill}
                                    className="rounded-full bg-green-50 px-2 py-1 text-[11px] text-green-700"
                                  >
                                    {skill}
                                  </span>

                                )
                              )

                            ) : (

                              <span className="text-xs text-muted-foreground">
                                Nenhuma
                              </span>

                            )}

                          </div>

                        </div>


                        {/* CV NÃO EXIGIDAS */}

                        <div>

                          <p className="text-[10px] font-medium uppercase text-blue-600">
                            CV não exigidas
                          </p>

                          <div className="mt-2 flex flex-wrap gap-1.5">

                            {model.competencias_cv_nao_exigidas.length > 0 ? (

                              model.competencias_cv_nao_exigidas.map(
                                (skill) => (

                                  <span
                                    key={skill}
                                    className="rounded-full bg-blue-50 px-2 py-1 text-[11px] text-blue-700"
                                  >
                                    {skill}
                                  </span>

                                )
                              )

                            ) : (

                              <span className="text-xs text-muted-foreground">
                                Nenhuma
                              </span>

                            )}

                          </div>

                        </div>


                        {/* NÃO ENCONTRADAS */}

                        <div>

                          <p className="text-[10px] font-medium uppercase text-red-600">
                            Não encontradas
                          </p>

                          <div className="mt-2 flex flex-wrap gap-1.5">

                            {model.competencias_vaga_nao_encontradas.length > 0 ? (

                              model.competencias_vaga_nao_encontradas.map(
                                (skill) => (

                                  <span
                                    key={skill}
                                    className="rounded-full bg-red-50 px-2 py-1 text-[11px] text-red-700"
                                  >
                                    {skill}
                                  </span>

                                )
                              )

                            ) : (

                              <span className="text-xs text-muted-foreground">
                                Nenhuma
                              </span>

                            )}

                          </div>

                        </div>

                      </div>


                      {/* PERFORMANCE */}

                      <div className="mt-5 border-t border-border pt-4">

                        <p className="mb-3 text-[10px] font-medium uppercase text-muted-foreground">
                          Performance
                        </p>


                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">

                          <div>

                            <p className="text-[10px] text-muted-foreground">
                              Análise
                            </p>

                            <p className="mt-1 text-xs font-medium text-foreground">
                              {model.tempo_analise.toFixed(4)}s
                            </p>

                          </div>


                          <div>

                            <p className="text-[10px] text-muted-foreground">
                              Embeddings
                            </p>

                            <p className="mt-1 text-xs font-medium text-foreground">
                              {model.tempo_embeddings.toFixed(4)}s
                            </p>

                          </div>


                          <div>

                            <p className="text-[10px] text-muted-foreground">
                              Cosine
                            </p>

                            <p className="mt-1 text-xs font-medium text-foreground">
                              {model.tempo_cosine.toFixed(6)}s
                            </p>

                          </div>


                          <div>

                            <p className="text-[10px] text-muted-foreground">
                              Tokenização
                            </p>

                            <p className="mt-1 text-xs font-medium text-foreground">
                              {model.tempo_tokenizacao.toFixed(4)}s
                            </p>

                          </div>


                          <div>

                            <p className="text-[10px] text-muted-foreground">
                              Score
                            </p>

                            <p className="mt-1 text-xs font-medium text-foreground">
                              {model.score.toFixed(4)}
                            </p>

                          </div>

                        </div>

                      </div>

                    </div>

                  )
                )}

              </div>

            </div>

          </div>

        ) : (

          /* ====================================================
             SEM RESULTADO
             ==================================================== */

          <div className="rounded-lg border border-border bg-slate-50 p-6 text-center">

            <p className="text-sm font-medium text-foreground">
              Nenhum resultado disponível ainda.
            </p>

            <p className="mt-1 text-xs text-muted-foreground">
              Clique em "Analisar currículo" para executar os modelos de IA.
            </p>

          </div>

        )}

      </div>

    </div>
  );
}


// ============================================================
// PERFIL
// ============================================================

function Profile({ userId }: { userId: string }) {
  const [editing, setEditing] =
    useState(false);

  const [profile, setProfile] =
    useState<{
      name: string;
      email: string;
      department: string;
      phone?: string;
    } | null>(null);

  const [form, setForm] = useState({
    name: "",
    email: "",
    department: "",
    phone: "",
  });

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);


  useEffect(() => {

    async function load() {

      const data = await fetchProfile(userId);

      setProfile(data);
      if (data) {
        setForm({
          name: data.name,
          email: data.email,
          department: data.department,
          phone: data.phone || "",
        });
      }

    }

    load();

  }, [userId]);

  async function handleSave() {
    if (!form.name.trim() || !form.department.trim()) {
      setError("Nome e departamento são obrigatórios.");
      setMessage(null);
      return;
    }

    setSaving(true);
    setError(null);
    setMessage(null);

    try {
      const updated = await updateProfile(userId, {
        name: form.name,
        department: form.department,
        phone: form.phone,
      });
      setProfile(updated);
      setForm({ ...form, email: updated.email, phone: updated.phone || "" });
      setEditing(false);
      setMessage("Perfil atualizado com sucesso.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao atualizar perfil");
    } finally {
      setSaving(false);
    }
  }


  return (
    <div className="w-full max-w-3xl space-y-5">

      <h2 className="text-lg font-semibold text-foreground">
        Perfil
      </h2>


      <div className="rounded-lg border border-border bg-white p-6 shadow-sm">

        <div className="mb-5 flex items-center gap-3 border-b border-border pb-5">

          <div
            className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold text-white"
            style={{
              background: `linear-gradient(135deg, ${NAVY}, ${BLUE})`,
            }}
          >
            AR
          </div>


          <div className="flex-1">

            <p className="text-sm font-semibold text-foreground">
              {profile?.name || "Ana Ribeiro"}
            </p>

            <p className="text-xs text-muted-foreground">
              {profile?.department ||
                "Gerente de Recursos Humanos"}
            </p>

          </div>


          <button
            onClick={() => {
              setMessage(null);
              setError(null);
              setEditing((e) => !e);
            }}
            className="h-7 rounded border border-border px-3 text-xs text-muted-foreground transition-colors hover:bg-[#F7F8FC]"
          >
            {editing
              ? "Cancelar"
              : "Editar"}
          </button>

        </div>


        <div className="space-y-4">

          {[
            ["Nome", "name"],
            ["E-mail", "email"],
            ["Departamento", "department"],
            ["Telefone", "phone"],
          ].map(([label, field]) => (

            <div
              key={label as string}
              className="flex flex-col gap-2 sm:flex-row sm:items-center"
            >

              <span className="w-24 text-xs text-muted-foreground">
                {label as string}
              </span>


              {editing ? (

                <input
                  value={form[field as keyof typeof form]}
                  onChange={(event) => setForm((current) => ({ ...current, [field]: event.target.value }))}
                  disabled={field === "email"}
                  className="h-8 flex-1 rounded border border-border bg-white px-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-[#427AF4]"
                />

              ) : (

                <span className="text-sm text-foreground">
                  {form[field as keyof typeof form] || "—"}
                </span>

              )}

            </div>

          ))}

        </div>


        {editing && (

          <div className="mt-5 flex justify-end gap-2 border-t border-border pt-4">

            <button
              onClick={() => {
                setEditing(false);
                setError(null);
              }}
              className="h-7 rounded border border-border px-3 text-xs text-muted-foreground transition-colors hover:bg-[#F7F8FC]"
            >
              Cancelar
            </button>


            <button
              onClick={handleSave}
              disabled={saving}
              className="h-7 rounded px-4 text-xs text-white transition-opacity hover:opacity-90"
              style={{
                backgroundColor: BLUE,
              }}
              >
              {saving ? "Salvando..." : "Salvar"}
            </button>

          </div>

        )}

        {message ? <p className="mt-4 text-xs text-emerald-700">{message}</p> : null}
        {error ? <p className="mt-4 text-xs text-red-600">{error}</p> : null}

      </div>

    </div>
  );
}


// ============================================================
// APP
// ============================================================

export default function App() {

  const [screen, setScreen] =
    useState<Screen>("login");

  const [selectedJob, setSelectedJob] =
    useState<Job | null>(null);

  const [selectedResume, setSelectedResume] =
    useState<Resume | null>(null);

  const [user, setUser] =
    useState<AuthenticatedUser | null>(null);


  if (screen === "login") {

    return (
      <Login
        onLogin={(authenticatedUser) => {
          window.localStorage.setItem("r7_user_id", authenticatedUser.id);
          setUser(authenticatedUser);
          setScreen("dashboard");
        }}
      />
    );

  }


  return (
    <Shell
      screen={screen}
      go={setScreen}
      user={user!}
    >

      {screen === "dashboard" && (
        <Dashboard go={setScreen} />
      )}


      {screen === "jobs" && (
        <Jobs
          go={setScreen}
          onSelectJob={(job) =>
            setSelectedJob(job)
          }
        />
      )}


      {screen === "job-details" && (
        <JobDetails
          job={selectedJob}
          go={setScreen}
          setSelectedJob={setSelectedJob}
        />
      )}


      {screen === "new-job" && (
        <NewJob go={setScreen} />
      )}


      {screen === "resumes" && (
        <Resumes
          go={setScreen}
          onSelectResume={(r: Resume) => {
            setSelectedResume(r);
            setScreen("analysis");
          }}
        />
      )}


      {screen === "analysis" && (
        <Analysis
          job={selectedJob}
          setJob={setSelectedJob}
          resume={selectedResume}
          setResume={setSelectedResume}
          go={setScreen}
        />
      )}


      {screen === "batch-analysis" && (
        <BatchAnalysis />
      )}


      {screen === "profile" && (
        <Profile userId={user!.id} />
      )}

    </Shell>
  );
}