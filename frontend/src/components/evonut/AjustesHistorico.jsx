import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Loader2, Lock, RotateCcw } from "lucide-react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { api, formatApiError } from "@/lib/evo-api";
import { textoMudanca } from "./dieta/RegistrarAjuste";

const n0 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const n1 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
// datas com hora (UTC) viram o dia local; datas puras ficam como estão
const local = (v) => (String(v).length > 10 ? new Date(v) : new Date(`${String(v).slice(0, 10)}T12:00:00`));
const dataBR = (v) => (v ? local(v).toLocaleDateString("pt-BR") : "—");
const diaMs = (v) => { const d = local(v); d.setHours(12, 0, 0, 0); return d.getTime(); };
const SEMANA = 7 * 86400000;

/** Peso das avaliações em ordem de data. */
function pesosDe(evaluations) {
  return (evaluations || [])
    .map((e) => ({ t: diaMs(e.data_avaliacao || e.created_at), peso: e.peso != null ? Number(e.peso) : null }))
    .filter((x) => x.peso != null && !Number.isNaN(x.t))
    .sort((a, b) => a.t - b.t);
}

/** "v2 → caiu 2,1 kg em 4 semanas" / "v3 → peso parado 3 semanas": o que o peso fez enquanto cada versão valeu. */
export function notasDoPeso(ajustes, pesos) {
  const ordem = [...ajustes].sort((a, b) => a.versao - b.versao);
  return ordem.map((a, i) => {
    const ini = diaMs(a.criado_em);
    const fim = ordem[i + 1] ? diaMs(ordem[i + 1].criado_em) : Date.now();
    const antes = [...pesos].filter((p) => p.t <= ini + 86400000).pop();
    const dentro = pesos.filter((p) => p.t > ini && p.t <= fim);
    const ultimo = dentro[dentro.length - 1];
    if (!antes || !ultimo || ultimo === antes) return { versao: a.versao, texto: null };
    const semanas = Math.max(1, Math.round((ultimo.t - antes.t) / SEMANA));
    const dif = ultimo.peso - antes.peso;
    const s = `${semanas} ${semanas === 1 ? "semana" : "semanas"}`;
    const texto = Math.abs(dif) < 0.5 ? `peso parado ${s}` : dif < 0 ? `caiu ${n1.format(-dif)} kg em ${s}` : `subiu ${n1.format(dif)} kg em ${s}`;
    return { versao: a.versao, texto, dif };
  });
}

/**
 * Ficha › aba "Ajustes" (2ª etapa · hist1): linha do tempo das versões do plano com o que mudou, o motivo e o peso/gordura
 * do momento; comparar duas versões; restaurar (cria uma versão nova, nada é apagado); peso × ajustes da dieta.
 */
export default function AjustesHistorico({ d, onMudou }) {
  const pid = d.patient.id;
  const [lista, setLista] = useState(null);
  const [motivo, setMotivo] = useState("");
  const [comparando, setComparando] = useState(false);
  const [ab, setAb] = useState([null, null]);
  const [comp, setComp] = useState(null);
  const [restaurando, setRestaurando] = useState(null);

  const carregar = useCallback(() => {
    api.get(`/patients/${pid}/ajustes`).then((r) => setLista(r.data || [])).catch(() => setLista([]));
  }, [pid]);
  useEffect(() => { carregar(); }, [carregar]);

  const versoes = useMemo(() => (lista || []).map((a) => a.versao).sort((x, y) => x - y), [lista]);
  useEffect(() => {
    if (versoes.length >= 2) setAb([versoes[versoes.length - 2], versoes[versoes.length - 1]]);
  }, [versoes]);
  useEffect(() => {
    if (!comparando || ab[0] == null || ab[1] == null || ab[0] === ab[1]) { setComp(null); return; }
    api.get(`/patients/${pid}/ajustes/comparar`, { params: { a: ab[0], b: ab[1] } }).then((r) => setComp(r.data)).catch(() => setComp(null));
  }, [comparando, ab, pid]);

  const restaurar = async (v) => {
    const nova = (versoes[versoes.length - 1] || 0) + 1;
    if (!window.confirm(`Restaurar a v${v}? Isso cria uma v${nova} igual à v${v} (nada é apagado) e o aluno vê o que mudou.`)) return;
    setRestaurando(v);
    try {
      const { data } = await api.post(`/patients/${pid}/ajustes/${v}/restaurar`);
      toast.success(`v${v} restaurada como v${data.versao}.`);
      carregar();
      onMudou?.();
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); } finally { setRestaurando(null); }
  };

  const pesos = useMemo(() => pesosDe(d.evaluations), [d.evaluations]);
  const notas = useMemo(() => notasDoPeso(lista || [], pesos), [lista, pesos]);
  const motivosUsados = useMemo(() => [...new Set((lista || []).flatMap((a) => a.motivos || []))], [lista]);

  if (!lista) return <div className="rc-card flex items-center justify-center gap-2 p-10 text-gray-400"><Loader2 className="h-4 w-4 animate-spin" /> Carregando ajustes…</div>;
  if (!lista.length) {
    return (
      <div className="rc-card p-8 text-center" data-testid="ajustes-vazio">
        <h3 className="rc-h3">Nenhum ajuste registrado ainda</h3>
        <p className="mx-auto mt-2 max-w-md text-[13.5px] text-gray-400">Ao salvar o plano na Prescrição, registre o ajuste: o que mudou entra sozinho, você marca o motivo e o peso do momento fica guardado.</p>
      </div>
    );
  }
  const visiveis = motivo ? lista.filter((a) => (a.motivos || []).includes(motivo)) : lista;
  const ultima = versoes[versoes.length - 1];

  return (
    <div className="space-y-4" data-testid="aba-ajustes">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="rc-h3 mr-auto">Ajustes · {lista.length}</h3>
        <select className="rc-input h-10 w-auto text-[13px]" value={motivo} onChange={(e) => setMotivo(e.target.value)} aria-label="Filtrar por motivo" data-testid="filtro-motivo">
          <option value="">Filtrar por motivo</option>
          {motivosUsados.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <button type="button" className={comparando ? "rc-btn-primary h-10" : "rc-btn-secondary h-10"} onClick={() => setComparando((v) => !v)} disabled={versoes.length < 2} data-testid="comparar-versoes">
          <ArrowLeftRight className="h-4 w-4" /> Comparar duas versões
        </button>
      </div>

      {comparando && (
        <section className="rc-card p-4 sm:p-5" data-testid="painel-comparar">
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <span className="text-gray-400">Comparar</span>
            {[0, 1].map((k) => (
              <select key={k} className="rc-input h-9 w-auto" value={ab[k] ?? ""} onChange={(e) => setAb((cur) => (k ? [cur[0], Number(e.target.value)] : [Number(e.target.value), cur[1]]))} aria-label={k ? "Versão B" : "Versão A"}>
                {versoes.map((v) => <option key={v} value={v}>v{v}</option>)}
              </select>
            ))}
          </div>
          {ab[0] === ab[1] && <p className="mt-3 text-[13px] text-gray-500">Escolha duas versões diferentes.</p>}
          {comp && (
            <>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full table-fixed text-[13px]">
                  <thead><tr className="text-left text-[10.5px] uppercase tracking-[0.12em] text-gray-500">
                    <th className="w-[28%] py-1.5 pr-3 font-medium" />
                    <th className="py-1.5 pr-3 font-medium">v{comp.a.versao} · {dataBR(comp.a.criado_em)}</th>
                    <th className="py-1.5 font-medium">v{comp.b.versao} · {dataBR(comp.b.criado_em)}</th>
                  </tr></thead>
                  <tbody>
                    {comp.linhas.map((l, i) => (
                      <tr key={i} className="border-t border-[#1A1F26]">
                        <td className="py-1.5 pr-3 align-top text-gray-400">{l.campo}</td>
                        <td className="break-words py-1.5 pr-3 align-top tabular text-gray-300">{l.a}</td>
                        <td className={`break-words py-1.5 align-top tabular ${l.mudou ? "font-semibold text-white" : "text-gray-300"}`}>{l.b}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {comp.a.versao !== ultima && (
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <button type="button" className="rc-btn-secondary h-10" onClick={() => restaurar(comp.a.versao)} disabled={restaurando != null}>
                    <RotateCcw className="h-4 w-4" /> Restaurar a v{comp.a.versao}
                  </button>
                  <span className="text-[12px] text-gray-500">Restaurar cria uma v{ultima + 1} igual à v{comp.a.versao} (nada é apagado).</span>
                </div>
              )}
            </>
          )}
        </section>
      )}

      <GraficoPesoAjustes pesos={pesos} ajustes={lista} notas={notas} />

      <ol className="space-y-3" data-testid="linha-do-tempo-ajustes">
        {visiveis.map((a) => {
          const nota = notas.find((n) => n.versao === a.versao)?.texto;
          const dm = a.dados_momento || {};
          const dif = a.kcal != null && a.kcal_antes != null ? Math.round(a.kcal - a.kcal_antes) : null;
          return (
            <li key={a.id} className="rc-card p-4 sm:p-5" data-testid={`ajuste-v${a.versao}`}>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="bg-rc-blue px-2 py-0.5 text-[12px] font-bold text-black">v{a.versao}</span>
                <span className="text-[13px] text-gray-400">{dataBR(a.criado_em)}</span>
                <span className="text-[14px] font-semibold tabular text-white">{a.kcal != null ? `${n0.format(a.kcal)} kcal` : "—"}</span>
                {dif != null && dif !== 0 && <span className={`text-[12.5px] font-semibold tabular ${dif < 0 ? "text-rc-blueLight" : "text-rc-amber"}`}>({dif > 0 ? "+" : "−"}{n0.format(Math.abs(dif))})</span>}
                {a.plano_titulo && <span className="text-[12.5px] text-gray-500">· {a.plano_titulo}</span>}
                <span className="ml-auto text-[12.5px] tabular text-gray-400">Peso {dm.peso != null ? `${n1.format(dm.peso)} kg` : "—"}{dm.pct_gordura != null ? ` · Gordura ${n1.format(dm.pct_gordura)}%` : ""}</span>
              </div>
              {(a.motivos || []).length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {a.motivos.map((m) => <span key={m} className="border border-rc-blue/40 bg-rc-blue/10 px-2 py-0.5 text-[11.5px] text-rc-blueLight">{m}</span>)}
                </div>
              )}
              <ul className="mt-2 space-y-0.5 text-[13px]">
                {(a.mudancas || []).slice(0, 8).map((m, i) => <li key={i}><span className="text-gray-400">{m.campo}:</span> <span className="text-gray-100">{textoMudanca(m)}</span></li>)}
                {(a.mudancas || []).length > 8 && <li className="text-gray-500">+ {a.mudancas.length - 8} mudanças</li>}
              </ul>
              {a.observacao && <p className="mt-2 border-l-2 border-[#2B3440] pl-2 text-[12.5px] text-gray-400"><Lock className="-mt-0.5 mr-1 inline h-3 w-3" />{a.observacao}</p>}
              {a.recado && <p className="mt-1 text-[12.5px] text-gray-500">Recado ao aluno: “{a.recado}”</p>}
              <div className="mt-2 flex flex-wrap items-center gap-3">
                {nota && <span className="text-[12.5px] text-gray-300" data-testid={`nota-v${a.versao}`}>Resultado: {nota}</span>}
                {dm.fase && <span className="text-[12px] text-gray-500">{dm.fase}</span>}
                {a.versao !== ultima && (
                  <button type="button" className="rc-btn-ghost ml-auto h-9 text-[12.5px]" onClick={() => restaurar(a.versao)} disabled={restaurando != null}>
                    {restaurando === a.versao ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />} Restaurar
                  </button>
                )}
              </div>
            </li>
          );
        })}
        {!visiveis.length && <li className="rc-card p-5 text-[13px] text-gray-400">Nenhum ajuste com o motivo “{motivo}”.</li>}
      </ol>
    </div>
  );
}

/** Peso por semana com as versões da dieta marcadas (linhas azuis verticais v1…vN) e o que o peso fez em cada uma. */
function GraficoPesoAjustes({ pesos, ajustes, notas }) {
  const marcas = [...ajustes].sort((a, b) => a.versao - b.versao).map((a) => ({ v: a.versao, t: diaMs(a.criado_em) }));
  if (pesos.length < 1) {
    return <section className="rc-card p-5 text-[13px] text-gray-400">Peso × ajustes da dieta: lance o peso nas avaliações para ver o efeito de cada versão.</section>;
  }
  const ts = [...pesos.map((p) => p.t), ...marcas.map((m) => m.t)];
  const dominio = [Math.min(...ts) - 3 * 86400000, Math.max(...ts) + 3 * 86400000];
  const comNota = notas.filter((n) => n.texto);
  return (
    <section className="rc-card p-4 sm:p-5" data-testid="grafico-peso-ajustes">
      <h4 className="mb-3 text-[13px] font-semibold text-white">Peso × ajustes da dieta</h4>
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={pesos} margin={{ top: 16, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="2 4" stroke="rgba(255,255,255,0.06)" vertical={false} />
          <XAxis dataKey="t" type="number" scale="time" domain={dominio} stroke="#4C5766" tick={{ fill: "#8A97A6" }} tickLine={false} axisLine={false} fontSize={11}
            tickFormatter={(t) => new Date(t).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} />
          <YAxis stroke="#4C5766" tick={{ fill: "#8A97A6" }} tickLine={false} axisLine={false} fontSize={11} width={40} domain={["dataMin - 1", "dataMax + 1"]}
            tickFormatter={(v) => n1.format(v)} />
          <Tooltip formatter={(v) => [`${n1.format(v)} kg`, "Peso"]} labelFormatter={(t) => new Date(t).toLocaleDateString("pt-BR")}
            contentStyle={{ background: "#0B0D10", border: "1px solid #1A1F26", borderRadius: 0, fontSize: 12 }} />
          {marcas.map((m) => (
            <ReferenceLine key={m.v} x={m.t} stroke="#0081FD" strokeWidth={1.5} ifOverflow="extendDomain"
              label={{ value: `v${m.v}`, position: "top", fill: "#4DA6FF", fontSize: 11, fontWeight: 700 }} />
          ))}
          <Line type="monotone" dataKey="peso" stroke="#FFFFFF" strokeWidth={2} dot={{ r: 3, fill: "#FFFFFF", strokeWidth: 0 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
      {comNota.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-gray-400">
          {comNota.map((n) => <li key={n.versao}><b className="text-rc-blueLight">v{n.versao}</b> → {n.texto}</li>)}
        </ul>
      )}
    </section>
  );
}
