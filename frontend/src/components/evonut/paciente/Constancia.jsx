import React, { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Flame, Loader2, Lock, Medal, Trophy } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/evo-api";
import { Eyebrow, Folha } from "./ui";

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const SEMANA = ["S", "T", "Q", "Q", "S", "S", "D"];
const somarMes = (ym, n) => { const [a, m] = ym.split("-").map(Number); const d = new Date(a, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };

/** Chip do Hoje: "🔥 5 dias seguidos". Abre a folha de constância. */
export function ChipSequencia() {
  const [d, setD] = useState(null);
  const [aberto, setAberto] = useState(false);
  useEffect(() => { api.get("/patient/constancia").then((r) => setD(r.data)).catch(() => {}); }, []);
  if (!d) return null;
  const n = d.sequencia;
  const ganhas = d.conquistas.filter((c) => c.conquistada).length;
  return (
    <>
      <button type="button" onClick={() => setAberto(true)} className="rc-card flex w-full items-center gap-3 p-3.5 text-left" data-testid="chip-sequencia">
        <Flame className={`h-5 w-5 shrink-0 ${n ? "text-rc-amber" : "text-gray-600"}`} />
        <span className="flex-1 text-[14px] text-white">
          {n ? <><b className="tabular">{n}</b> {n === 1 ? "dia seguido" : "dias seguidos"}</> : "Comece sua sequência hoje"}
          {!d.hoje_ativo && n > 0 && <span className="ml-1 text-[12px] text-gray-400">· falta o de hoje</span>}
        </span>
        <span className="text-[12.5px] text-gray-400"><Trophy className="-mt-0.5 mr-1 inline h-3.5 w-3.5 text-rc-amber" />{ganhas}/{d.conquistas.length}</span>
        <ChevronRight className="h-4 w-4 text-gray-500" />
      </button>
      {aberto && <FolhaConstancia inicial={d} onFechar={() => setAberto(false)} />}
    </>
  );
}

/** Sequência, calendário do mês (dia com treino, dieta e água) e conquistas. */
export function FolhaConstancia({ inicial, onFechar }) {
  const [d, setD] = useState(inicial);
  const [mes, setMes] = useState(inicial?.mes);
  const [carregando, setCarregando] = useState(false);
  const carregar = useCallback((m) => {
    setCarregando(true);
    api.get("/patient/constancia", { params: { mes: m } }).then((r) => setD(r.data)).catch(() => {}).finally(() => setCarregando(false));
  }, []);
  useEffect(() => { if (mes && d && mes !== d.mes) carregar(mes); }, [mes, d, carregar]);
  if (!d) return null;
  const hoje = new Date().toLocaleDateString("en-CA");
  const primeiro = new Date(`${d.calendario[0].data}T12:00:00`);
  const vazios = (primeiro.getDay() + 6) % 7; // segunda = 0
  const [ano, m] = d.mes.split("-").map(Number);
  const mesAtual = hoje.slice(0, 7);

  return (
    <Folha titulo="Minha constância" onFechar={onFechar} testid="folha-constancia">
      <div className="grid grid-cols-2 gap-2">
        <div className="border border-[#1A1F26] p-3"><Eyebrow>Sequência atual</Eyebrow><div className="mt-1 flex items-center gap-1.5 text-[24px] font-semibold tabular text-white"><Flame className="h-5 w-5 text-rc-amber" />{d.sequencia}</div></div>
        <div className="border border-[#1A1F26] p-3"><Eyebrow>Melhor sequência</Eyebrow><div className="mt-1 text-[24px] font-semibold tabular text-white">{d.melhor}</div></div>
      </div>
      <p className="mt-2 text-[12px] text-gray-500">{d.regra}</p>

      <div className="mt-4 flex items-center justify-between">
        <button type="button" onClick={() => setMes(somarMes(d.mes, -1))} className="rc-btn-ghost h-9 w-9 p-0" aria-label="Mês anterior"><ChevronLeft className="h-4 w-4" /></button>
        <span className="text-[14px] font-semibold capitalize text-white">{MESES[m - 1]} {ano}{carregando && <Loader2 className="ml-2 inline h-3.5 w-3.5 animate-spin text-gray-400" />}</span>
        <button type="button" onClick={() => setMes(somarMes(d.mes, 1))} disabled={d.mes >= mesAtual} className="rc-btn-ghost h-9 w-9 p-0" aria-label="Próximo mês"><ChevronRight className="h-4 w-4" /></button>
      </div>
      <div className="mt-2 grid grid-cols-7 gap-1 text-center text-[11px] text-gray-500">{SEMANA.map((x, i) => <span key={i}>{x}</span>)}</div>
      <div className="mt-1 grid grid-cols-7 gap-1" data-testid="calendario-constancia">
        {Array.from({ length: vazios }, (_, i) => <span key={`v${i}`} />)}
        {d.calendario.map((x) => {
          const futuro = x.data > hoje;
          const marcas = [x.treino && "treino", x.refeicoes && `${x.refeicoes} ${x.refeicoes === 1 ? "refeição" : "refeições"} no plano`, x.agua && "água na meta"].filter(Boolean);
          return (
            <div key={x.data} title={marcas.join(" · ") || undefined} aria-label={`Dia ${Number(x.data.slice(8))}: ${marcas.join(", ") || "sem registro"}`}
              className={`flex aspect-square flex-col items-center justify-center border text-[12px] tabular ${x.ativo ? "border-rc-blue bg-rc-blue/20 text-white" : futuro ? "border-transparent text-gray-700" : "border-[#1A1F26] text-gray-500"} ${x.data === hoje ? "ring-1 ring-white/40" : ""}`}>
              {Number(x.data.slice(8))}
              <span className="mt-0.5 flex h-1.5 gap-0.5">
                {x.treino && <span className="h-1.5 w-1.5 rounded-full bg-rc-blue" />}
                {x.refeicoes >= 2 && <span className="h-1.5 w-1.5 rounded-full bg-[#3DDC84]" />}
                {x.agua && <span className="h-1.5 w-1.5 rounded-full bg-[#4DA6FF]" />}
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-[11.5px] text-gray-400">
        <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-rc-blue" />treino</span>
        <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-[#3DDC84]" />dieta</span>
        <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-[#4DA6FF]" />água</span>
      </div>

      <Ranking />

      <Eyebrow className="mt-5">Conquistas</Eyebrow>
      <ul className="mt-2 grid grid-cols-2 gap-2" data-testid="conquistas">
        {d.conquistas.map((c) => (
          <li key={c.chave} className={`border p-3 ${c.conquistada ? "border-rc-amber/40 bg-rc-amber/[0.06]" : "border-[#1A1F26] opacity-60"}`}>
            <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-white">
              {c.conquistada ? <Trophy className="h-4 w-4 text-rc-amber" /> : <Lock className="h-3.5 w-3.5 text-gray-500" />}{c.titulo}</div>
            <div className="mt-0.5 text-[12px] text-gray-400">{c.descricao}</div>
            {c.conquistada && c.em && <div className="mt-0.5 text-[11px] text-gray-500">{new Date(c.em).toLocaleDateString("pt-BR")}</div>}
          </li>
        ))}
      </ul>
    </Folha>
  );
}

/** Ranking do mês (só se o Rogério ligou; o aluno escolhe participar). Nome curto: "Maria L." */
function Ranking() {
  const [r, setR] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const carregar = useCallback(() => { api.get("/patient/ranking").then((x) => setR(x.data)).catch(() => setR({ ativo: false })); }, []);
  useEffect(() => { carregar(); }, [carregar]);
  if (!r?.ativo) return null;
  const participar = async (sim) => {
    setSalvando(true);
    try { await api.put("/patient/ranking", { participar: sim }); toast.success(sim ? "Você entrou no ranking do mês." : "Você saiu do ranking."); carregar(); }
    catch { toast.error("Não foi possível agora."); } finally { setSalvando(false); }
  };
  return (
    <div className="mt-5" data-testid="ranking">
      <Eyebrow>Ranking do mês</Eyebrow>
      {!r.participa ? (
        <div className="mt-2 border border-[#1A1F26] p-3 text-[13px] text-gray-300">
          Entre no ranking com os outros alunos do Rogério. Aparece só o seu primeiro nome e a inicial do sobrenome.
          <button type="button" onClick={() => participar(true)} disabled={salvando} className="rc-btn-secondary mt-2 h-10 w-full" data-testid="entrar-ranking"><Medal className="h-4 w-4" /> Quero participar</button>
        </div>
      ) : (
        <>
          <ol className="mt-2 divide-y divide-[#1A1F26] border border-[#1A1F26]">
            {r.top.map((l) => (
              <li key={`${l.posicao}-${l.nome}`} className={`flex items-center gap-3 px-3 py-2 text-[13.5px] ${l.eu ? "bg-rc-blue/10" : ""}`}>
                <span className={`w-6 text-center font-semibold tabular ${l.posicao <= 3 ? "text-rc-amber" : "text-gray-500"}`}>{l.posicao}</span>
                <span className={`min-w-0 flex-1 truncate ${l.eu ? "font-semibold text-white" : "text-gray-200"}`}>{l.nome}{l.eu ? " (você)" : ""}</span>
                <span className="shrink-0 text-[12px] tabular text-gray-500">{l.treinos} {l.treinos === 1 ? "treino" : "treinos"} · {l.sequencia} {l.sequencia === 1 ? "dia" : "dias"}</span>
                <b className="w-12 shrink-0 text-right tabular text-white">{l.pontos}</b>
              </li>
            ))}
          </ol>
          {r.eu && r.eu.posicao > 10 && <p className="mt-1 text-[12.5px] text-gray-300">Você está em {r.eu.posicao}º com {r.eu.pontos} pontos.</p>}
          <p className="mt-1 text-[11.5px] text-gray-500">{r.regra}</p>
          <button type="button" onClick={() => participar(false)} disabled={salvando} className="mt-1 text-[12px] text-gray-500 underline">sair do ranking</button>
        </>
      )}
    </div>
  );
}

