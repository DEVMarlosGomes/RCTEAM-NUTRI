import React, { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Check, ChevronDown, Download, Info, Loader2, Minus } from "lucide-react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { api } from "@/lib/evo-api";
import { selosAvaliacao } from "@/lib/gordura";
import { POSES_FOTO } from "@/lib/fotos";

const n1 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 1 });
const r1 = (v) => (v == null ? null : Math.round(Number(v) * 10) / 10);
const dm = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "—");
const dmy = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "—");
const tempo = (iso) => new Date(`${iso}T12:00:00`).getTime();

/** ⓘ de cada termo (ava1). */
export const TERMOS = {
  peso: "Peso total do corpo. Sozinho não diz se você perdeu gordura ou músculo; por isso olhamos a composição junto.",
  pct_gordura: "% de gordura: quanto do seu peso é gordura. Cair é o principal sinal de que o plano está funcionando.",
  massa_gorda: "Massa gorda: quilos de gordura do corpo (peso × % de gordura). Cair é ótimo.",
  massa_magra: "Massa magra: tudo o que não é gordura: músculos, ossos, órgãos e água. Manter ou subir é ótimo.",
  cintura: "Cintura: medida na altura do umbigo. Cair indica menos gordura na barriga, a mais ligada à saúde.",
  quadril: "Quadril: medida na parte mais larga do quadril.",
  imc: "IMC: peso ÷ altura². É uma referência geral; não separa músculo de gordura.",
  rcq: "Cintura ÷ quadril: mostra como a gordura está distribuída. Quanto menor, menor o risco para a saúde.",
  dobras: "Dobras cutâneas: espessura da pele e da gordura logo abaixo, medida com o adipômetro. Cair é menos gordura.",
};

// medidas do gráfico e do resumo: [chave, rótulo, unidade, leitura, sentido bom]
const MEDIDAS = [
  ["peso", "Peso", "kg", (e) => e.peso, "objetivo"],
  ["pct_gordura", "% gordura", "%", (e) => e.composicao?.pct_gordura, "desce"],
  ["massa_magra", "Massa magra", "kg", (e) => e.composicao?.massa_magra, "sobe"],
  ["massa_gorda", "Massa gorda", "kg", (e) => e.composicao?.massa_gorda, "desce"],
  ["cintura", "Cintura", "cm", (e) => e.perimetria?.cintura, "desce"],
  ["quadril", "Quadril", "cm", (e) => e.perimetria?.quadril, "desce"],
];
const ROTULOS = {
  braco_relaxado_d: "Braço relaxado dir.", braco_relaxado_e: "Braço relaxado esq.", braco_contraido_d: "Braço contraído dir.",
  braco_contraido_e: "Braço contraído esq.", antebraco_d: "Antebraço dir.", antebraco_e: "Antebraço esq.", punho_d: "Punho dir.",
  punho_e: "Punho esq.", pescoco: "Pescoço", ombro: "Ombro", torax: "Tórax", cintura: "Cintura", abdomen: "Abdômen", quadril: "Quadril",
  panturrilha_d: "Panturrilha dir.", panturrilha_e: "Panturrilha esq.", coxa_d: "Coxa direita", coxa_e: "Coxa esquerda",
  coxa_proximal_d: "Coxa proximal dir.", coxa_proximal_e: "Coxa proximal esq.",
  bicipital: "Bicipital", abdominal: "Abdominal", tricipital: "Tricipital", triceps: "Tricipital", suprailiaca: "Suprailíaca",
  axilar: "Axilar média", axilar_media: "Axilar média", subescapular: "Subescapular", peitoral: "Peitoral", coxa: "Coxa", panturrilha: "Panturrilha",
};
const rotulo = (k) => ROTULOS[k] || k.replace(/_d$/, " dir.").replace(/_e$/, " esq.").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

function InfoTermo({ termo }) {
  const [aberto, setAberto] = useState(false);
  if (!TERMOS[termo]) return null;
  return (
    <span className="relative inline-block align-middle">
      <button type="button" onClick={() => setAberto((v) => !v)} className="ml-1 p-0.5 text-gray-500 hover:text-white" aria-label="O que é isto?" aria-expanded={aberto}>
        <Info className="h-3.5 w-3.5" />
      </button>
      {aberto && (
        <span role="note" className="absolute left-1/2 top-6 z-30 w-[240px] -translate-x-1/2 border border-[#2B3440] bg-black p-2.5 text-left text-[12px] normal-case leading-snug tracking-normal text-gray-200 shadow-lg">
          {TERMOS[termo]}
        </span>
      )}
    </span>
  );
}

/** Seta e cor pelo que é bom: gordura caindo = verde; massa magra subindo = verde. */
function Delta({ dif, sentido, unidade, pts }) {
  if (dif == null) return <span className="text-gray-500">—</span>;
  const d = r1(dif);
  if (Math.abs(d) < (sentido === "sobe" && unidade === "kg" ? 0.3 : 0.1)) {
    return <span className="inline-flex items-center gap-1 text-gray-300"><Minus className="h-3.5 w-3.5" />mantida</span>;
  }
  const bom = sentido === "sobe" ? d > 0 : d < 0;
  const Icone = d > 0 ? ArrowUp : ArrowDown;
  return (
    <span className={`inline-flex items-center gap-0.5 font-semibold tabular ${bom ? "text-[#3DDC84]" : "text-rc-amber"}`}>
      <Icone className="h-3.5 w-3.5" />{d > 0 ? "+" : "−"}{n1.format(Math.abs(d))} {pts ? "pts" : unidade}
    </span>
  );
}

/**
 * Aluno › Evolução (2ª etapa · ava1 e cli0 item 6): resumo 1ª × última, gráfico interativo com as versões do plano,
 * linha do tempo das avaliações (Composição · Perímetros · Dobras · Fotos), comparar A × B, antes e depois com
 * deslizador nas 4 posições e o PDF da evolução na mesma tela. Só avaliações publicadas, sem avaliação vazia.
 */
export default function MinhasAvaliacoes() {
  const [dados, setDados] = useState(null);
  const [baixando, setBaixando] = useState(false);
  useEffect(() => { api.get("/patient/avaliacoes").then((r) => setDados(r.data)).catch(() => setDados({ avaliacoes: [] })); }, []);

  const baixarPdf = async () => {
    setBaixando(true);
    try {
      const r = await api.get("/patient/evolucao/pdf", { responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([r.data], { type: "application/pdf" }));
      const a = document.createElement("a"); a.href = url; a.download = "minha-evolucao.pdf";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 60000);
    } catch { toast.error("Ainda não há evolução para baixar."); } finally { setBaixando(false); }
  };

  if (!dados) return <div className="rc-card flex items-center justify-center gap-2 p-10 text-gray-400"><Loader2 className="h-4 w-4 animate-spin" /> Carregando sua evolução…</div>;
  const avs = dados.avaliacoes || [];
  if (!avs.length) {
    return (
      <div className="rc-card p-8 text-center" data-testid="evolucao-vazia">
        <h2 className="rc-h3">Sua evolução aparece aqui</h2>
        <p className="mx-auto mt-2 max-w-sm text-[13.5px] text-gray-400">Depois da sua avaliação, {dados.avaliador || "seu nutricionista"} publica os resultados e você recebe um aviso.</p>
      </div>
    );
  }
  return <Evolucao dados={dados} avs={avs} baixarPdf={baixarPdf} baixando={baixando} />;
}

function Evolucao({ dados, avs, baixarPdf, baixando }) {
  const primeira = avs[0];
  const ultima = avs[avs.length - 1];
  const ganho = dados.paciente?.fase_treino === "off";
  const sentidoPeso = ganho ? "sobe" : "desce";
  const sentidoDe = (s) => (s === "objetivo" ? sentidoPeso : s);
  const semanas = Math.max(0, Math.round((tempo(ultima.data) - tempo(primeira.data)) / (7 * 86400000)));
  const difPeso = avs.length > 1 ? r1(ultima.peso - primeira.peso) : null;

  return (
    <div className="space-y-4" data-testid="minhas-avaliacoes">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="rc-eyebrow">Minha evolução</div>
          <h2 className="rc-h2 mt-1">{difPeso != null && Math.abs(difPeso) >= 0.1 ? `${difPeso > 0 ? "+" : "−"}${n1.format(Math.abs(difPeso))} kg em ${semanas} sem` : `${avs.length} ${avs.length === 1 ? "avaliação" : "avaliações"}`}</h2>
        </div>
        <button type="button" onClick={baixarPdf} disabled={baixando} className="rc-btn-secondary h-11" data-testid="baixar-evolucao-pdf">
          {baixando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Baixar minha evolução (PDF)
        </button>
      </header>

      {/* 1. Resumo primeira × última */}
      <section className="rc-card p-4 sm:p-5" data-testid="resumo-evolucao">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-[13px] font-semibold text-white">{avs.length > 1 ? `1ª avaliação (${dm(primeira.data)}) · última (${dm(ultima.data)})` : `Avaliação de ${dmy(ultima.data)}`}</h3>
          <span className="border border-[#1A1F26] px-2 py-0.5 text-[11.5px] text-gray-400"><Check className="-mt-0.5 mr-1 inline h-3 w-3 text-rc-blue" />{avs.length} {avs.length === 1 ? "avaliação" : "avaliações"} · feitas por {dados.avaliador}</span>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {MEDIDAS.filter(([k]) => k !== "quadril").map(([k, rot, un, ler, sentido]) => {
            const a = ler(primeira); const b = ler(ultima);
            if (b == null) return null;
            return (
              <div key={k} className="border border-[#1A1F26] bg-black p-3">
                <dt className="text-[10.5px] uppercase tracking-[0.12em] text-gray-500">{rot}<InfoTermo termo={k} /></dt>
                <dd className="mt-1 text-[15px] font-semibold tabular text-white">{n1.format(b)} {un}</dd>
                {avs.length > 1 && a != null && (
                  <dd className="mt-0.5 text-[12.5px]"><Delta dif={b - a} sentido={sentidoDe(sentido)} unidade={un} pts={k === "pct_gordura"} />
                    {k !== "massa_magra" && <span className="ml-1 text-[11.5px] text-gray-500 tabular">({n1.format(a)} → {n1.format(b)})</span>}</dd>
                )}
              </div>
            );
          })}
        </dl>
      </section>

      {avs.length > 1 && <Grafico avs={avs} versoes={dados.versoes || []} />}
      <LinhaDoTempo avs={avs} dados={dados} />
      {avs.length > 1 && <CompararAB avs={avs} sentidoPeso={sentidoPeso} />}
      <AntesDepois avs={avs} semanais={dados.fotos_semanais || []} />
    </div>
  );
}

/** 2. Gráfico interativo: só avaliações realizadas; toque no ponto mostra valor, data e diferença desde a 1ª. */
function Grafico({ avs, versoes }) {
  const disponiveis = MEDIDAS.filter(([, , , ler]) => avs.filter((e) => ler(e) != null).length >= 1);
  const [chave, setChave] = useState(disponiveis[0]?.[0]);
  const med = disponiveis.find(([k]) => k === chave) || disponiveis[0];
  if (!med) return null;
  const [, rot, un, ler] = med;
  const pontos = avs.filter((e) => ler(e) != null).map((e) => ({ t: tempo(e.data), v: r1(ler(e)), data: e.data }));
  const base = pontos[0];
  const ts = [...pontos.map((p) => p.t), ...versoes.map((v) => tempo(v.data))];
  const dominio = [Math.min(...ts) - 4 * 86400000, Math.max(...ts) + 4 * 86400000];
  const Dica = ({ active, payload }) => {
    if (!active || !payload?.length) return null;
    const p = payload[0].payload;
    const d = r1(p.v - base.v);
    return (
      <div className="border border-[#2B3440] bg-black px-2.5 py-1.5 text-[12px] text-white">
        {dm(p.data)} · {n1.format(p.v)} {un}{p.t !== base.t && <span className="text-gray-400"> · {d > 0 ? "+" : d < 0 ? "−" : ""}{n1.format(Math.abs(d))} desde {dm(base.data)}</span>}
      </div>
    );
  };
  return (
    <section className="rc-card p-4 sm:p-5" data-testid="grafico-evolucao">
      <div className="-mx-1 mb-3 flex gap-1 overflow-x-auto px-1 [scrollbar-width:none]" role="tablist" aria-label="Medida do gráfico">
        {disponiveis.map(([k, r]) => (
          <button key={k} role="tab" aria-selected={k === med[0]} onClick={() => setChave(k)}
            className={`h-9 shrink-0 border px-3 text-[12.5px] ${k === med[0] ? "border-rc-blue bg-rc-blue/15 font-semibold text-white" : "border-[#1A1F26] text-gray-400"}`}>{r}</button>
        ))}
      </div>
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={pontos} margin={{ top: 18, right: 10, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="2 4" stroke="rgba(255,255,255,0.06)" vertical={false} />
          <XAxis dataKey="t" type="number" scale="time" domain={dominio} tickFormatter={(t) => new Date(t).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}
            stroke="#4C5766" tick={{ fill: "#8A97A6" }} tickLine={false} axisLine={false} fontSize={11} />
          <YAxis domain={["dataMin - 1", "dataMax + 1"]} tickFormatter={(v) => n1.format(v)} stroke="#4C5766" tick={{ fill: "#8A97A6" }} tickLine={false} axisLine={false} fontSize={11} width={40} />
          <Tooltip content={<Dica />} cursor={{ stroke: "#2B3440" }} />
          {versoes.map((v) => (
            <ReferenceLine key={v.versao} x={tempo(v.data)} stroke="#0081FD" strokeOpacity={0.7} ifOverflow="extendDomain"
              label={{ value: `v${v.versao}`, position: "top", fill: "#4DA6FF", fontSize: 10 }} />
          ))}
          <Line type="monotone" dataKey="v" stroke="#FFFFFF" strokeWidth={2} dot={{ r: 4, fill: "#FFFFFF", strokeWidth: 0 }} activeDot={{ r: 6, fill: "#0081FD" }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
      <p className="mt-1 text-[11.5px] text-gray-500">{rot} em {un}. {versoes.length > 0 && "Linhas azuis = plano novo."} Toque num ponto para ver a diferença.</p>
    </section>
  );
}

/** 3. Linha do tempo: um cartão por avaliação; ao abrir, abas Composição · Perímetros · Dobras · Fotos. */
function LinhaDoTempo({ avs, dados }) {
  const [aberta, setAberta] = useState(avs[avs.length - 1]?.id);
  return (
    <section className="space-y-2" data-testid="linha-do-tempo-avaliacoes">
      <h3 className="px-1 text-[13px] font-semibold text-white">Avaliações</h3>
      {[...avs].reverse().map((e) => (
        <CartaoAvaliacao key={e.id} e={e} dados={dados} aberta={aberta === e.id} onAlternar={() => setAberta((v) => (v === e.id ? null : e.id))} />
      ))}
    </section>
  );
}

function CartaoAvaliacao({ e, dados, aberta, onAlternar }) {
  const [aba, setAba] = useState("composicao");
  const p = dados.paciente || {};
  const selos = selosAvaliacao({ sexo: dados.sexo, idade: e.idade, atleta: !!p.fase_treino, fase: p.fase_treino, esteroides: p.usa_esteroides, avaliacao: e });
  const nivelGordura = selos.gordura?.nivel;
  const abas = [["composicao", "Composição"], ["perimetros", "Perímetros"], ["dobras", "Dobras"], ["fotos", "Fotos"]]
    .filter(([k]) => k === "composicao" || (k === "perimetros" && Object.keys(e.perimetria || {}).length) || (k === "dobras" && Object.keys(e.dobras || {}).length) || (k === "fotos" && Object.keys(e.fotos || {}).length));
  const linha = (rot, valor, situacao, termo) => (
    <div className="flex items-baseline justify-between gap-3 border-t border-[#1A1F26] py-2 text-[13px]">
      <dt className="text-gray-300">{rot}{termo && <InfoTermo termo={termo} />}</dt>
      <dd className="text-right"><span className="font-semibold tabular text-white">{valor}</span>{situacao && <span className="ml-2 text-[12px] text-gray-400">{situacao}</span>}</dd>
    </div>
  );
  return (
    <article className="rc-card" data-testid={`avaliacao-${e.numero}`}>
      <button type="button" onClick={onAlternar} className="flex w-full items-start gap-3 p-4 text-left" aria-expanded={aberta}>
        <span className="mt-0.5 bg-rc-blue px-2 py-0.5 text-[12px] font-bold text-black">{e.numero}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-semibold text-white">Avaliação {e.numero} · {dmy(e.data)}</span>
          <span className="mt-0.5 block text-[12.5px] tabular text-gray-400">
            {[e.peso != null && `${n1.format(e.peso)} kg`, e.composicao?.pct_gordura != null && `${n1.format(e.composicao.pct_gordura)}% gordura`, e.perimetria?.cintura != null && `cintura ${n1.format(e.perimetria.cintura)} cm`].filter(Boolean).join(" · ")}
          </span>
          <span className="mt-0.5 block text-[11.5px] text-gray-500"><Check className="-mt-0.5 mr-1 inline h-3 w-3 text-rc-blue" />Avaliado por {dados.avaliador}</span>
        </span>
        <ChevronDown className={`mt-1 h-4 w-4 shrink-0 text-gray-400 transition-transform ${aberta ? "rotate-180" : ""}`} />
      </button>
      {aberta && (
        <div className="border-t border-[#1A1F26] px-4 pb-4">
          <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pt-3 [scrollbar-width:none]" role="tablist">
            {abas.map(([k, r]) => (
              <button key={k} role="tab" aria-selected={aba === k} onClick={() => setAba(k)}
                className={`h-9 shrink-0 px-3 text-[12.5px] ${aba === k ? "border-b-2 border-rc-blue font-semibold text-white" : "text-gray-400"}`}>{r}</button>
            ))}
          </div>
          {aba === "composicao" && (
            <dl className="mt-2" data-testid="aba-composicao">
              {linha("Peso", `${n1.format(e.peso)} kg`, selos.imc?.nivel, "peso")}
              {e.composicao?.pct_gordura != null && linha("% gordura", `${n1.format(e.composicao.pct_gordura)}%`, nivelGordura, "pct_gordura")}
              {e.composicao?.massa_gorda != null && linha("Massa gorda", `${n1.format(e.composicao.massa_gorda)} kg`, nivelGordura, "massa_gorda")}
              {e.composicao?.massa_magra != null && linha("Massa magra", `${n1.format(e.composicao.massa_magra)} kg`, /faixa/i.test(nivelGordura || "") ? null : nivelGordura, "massa_magra")}
              {selos.imc && linha("IMC", n1.format(r1(selos.imc.valor)), selos.imc.nivel, "imc")}
              {selos.rcq && linha("Cintura/quadril", selos.rcq.rcq.toLocaleString("pt-BR", { maximumFractionDigits: 2 }), `Risco ${selos.rcq.risco.toLowerCase()}`, "rcq")}
            </dl>
          )}
          {aba === "perimetros" && <dl className="mt-2">{Object.entries(e.perimetria).map(([k, v]) => <React.Fragment key={k}>{linha(rotulo(k), `${n1.format(v)} cm`)}</React.Fragment>)}</dl>}
          {aba === "dobras" && <dl className="mt-2">{Object.entries(e.dobras).map(([k, v]) => <React.Fragment key={k}>{linha(rotulo(k), `${n1.format(v)} mm`)}</React.Fragment>)}</dl>}
          {aba === "fotos" && (
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {POSES_FOTO.filter(([k]) => e.fotos?.[k]).map(([k, r]) => (
                <figure key={k} className="overflow-hidden border border-[#1A1F26]"><img src={e.fotos[k]} alt={r} className="aspect-[3/4] w-full object-cover" /><figcaption className="px-2 py-1 text-[11.5px] text-gray-400">{r}</figcaption></figure>
              ))}
            </div>
          )}
          {e.comentario && (
            <blockquote className="mt-3 border-l-2 border-rc-blue bg-black px-3 py-2 text-[13.5px] text-gray-100" data-testid="comentario-rogerio">
              “{e.comentario}”<span className="mt-1 block text-[11.5px] text-gray-500">— {dados.avaliador}</span>
            </blockquote>
          )}
        </div>
      )}
    </article>
  );
}

/** 4. Comparar A × B: Medida · A · B · Dif., diferenças arredondadas. */
function CompararAB({ avs, sentidoPeso }) {
  const [ia, setIa] = useState(0);
  const [ib, setIb] = useState(avs.length - 1);
  const a = avs[ia]; const b = avs[ib];
  const linhas = useMemo(() => {
    const out = [];
    const add = (rot, va, vb, un, sentido) => { if (va != null || vb != null) out.push({ rot, va, vb, un, sentido }); };
    add("Peso", a.peso, b.peso, "kg", sentidoPeso);
    add("% gordura", a.composicao?.pct_gordura, b.composicao?.pct_gordura, "%", "desce");
    add("Massa gorda", a.composicao?.massa_gorda, b.composicao?.massa_gorda, "kg", "desce");
    add("Massa magra", a.composicao?.massa_magra, b.composicao?.massa_magra, "kg", "sobe");
    const per = [...new Set([...Object.keys(a.perimetria || {}), ...Object.keys(b.perimetria || {})])];
    per.forEach((k) => add(rotulo(k), a.perimetria?.[k], b.perimetria?.[k], "cm", /braco|coxa|panturrilha|antebraco|ombro|torax/.test(k) ? "sobe" : "desce"));
    const dob = [...new Set([...Object.keys(a.dobras || {}), ...Object.keys(b.dobras || {})])];
    dob.forEach((k) => add(`Dobra ${rotulo(k).toLowerCase()}`, a.dobras?.[k], b.dobras?.[k], "mm", "desce"));
    return out;
  }, [a, b, sentidoPeso]);
  const opcao = (e, i) => <option key={e.id} value={i}>{e.numero}ª · {dmy(e.data)}</option>;
  return (
    <section className="rc-card p-4 sm:p-5" data-testid="comparar-avaliacoes">
      <h3 className="text-[13px] font-semibold text-white">Comparar avaliações</h3>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <select className="rc-input h-10 text-[13px]" value={ia} onChange={(ev) => setIa(Number(ev.target.value))} aria-label="Avaliação A">{avs.map(opcao)}</select>
        <select className="rc-input h-10 text-[13px]" value={ib} onChange={(ev) => setIb(Number(ev.target.value))} aria-label="Avaliação B">{avs.map(opcao)}</select>
      </div>
      <table className="mt-3 w-full table-fixed text-[13px]">
        <thead><tr className="text-left text-[10.5px] uppercase tracking-[0.12em] text-gray-500">
          <th className="w-[38%] py-1.5 font-medium">Medida</th><th className="py-1.5 font-medium">{dm(a.data)}</th><th className="py-1.5 font-medium">{dm(b.data)}</th><th className="py-1.5 text-right font-medium">Dif.</th>
        </tr></thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.rot} className="border-t border-[#1A1F26]">
              <td className="py-1.5 pr-2 text-gray-300">{l.rot}</td>
              <td className="py-1.5 tabular text-gray-200">{l.va != null ? `${n1.format(l.va)} ${l.un}` : "—"}</td>
              <td className="py-1.5 tabular text-white">{l.vb != null ? `${n1.format(l.vb)} ${l.un}` : "—"}</td>
              <td className="py-1.5 text-right text-[12.5px]">{l.va != null && l.vb != null ? <Delta dif={l.vb - l.va} sentido={l.sentido} unidade={l.un === "%" ? "pts" : l.un} /> : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[11.5px] text-gray-500">Diferenças arredondadas (0,8 cm, não 0,7999…).</p>
    </section>
  );
}

/** 5. Antes e depois: deslizador nas 4 posições, com as fotos das avaliações e as semanais do feedback. */
function AntesDepois({ avs, semanais }) {
  const fontes = useMemo(() => [
    ...avs.map((e) => ({ id: `a-${e.id}`, rotulo: `Avaliação ${e.numero} · ${dm(e.data)}`, data: e.data, fotos: e.fotos || {} })),
    ...semanais.map((s, i) => ({ id: `s-${i}`, rotulo: `Feedback ${s.semana ? `sem ${s.semana}` : ""} · ${dm(s.data)}`, data: s.data, fotos: s.fotos || {} })),
  ].filter((f) => Object.keys(f.fotos).length).sort((x, y) => x.data.localeCompare(y.data)), [avs, semanais]);
  const posesCom = POSES_FOTO.filter(([k]) => fontes.filter((f) => f.fotos[k]).length >= 1);
  const [pose, setPose] = useState(posesCom[0]?.[0]);
  const comPose = fontes.filter((f) => f.fotos[pose]);
  const [ia, setIa] = useState(0);
  const [ib, setIb] = useState(Math.max(0, comPose.length - 1));
  const [corte, setCorte] = useState(50);
  useEffect(() => { setIa(0); setIb(Math.max(0, comPose.length - 1)); }, [pose, comPose.length]);
  if (!posesCom.length) return null;
  const antes = comPose[Math.min(ia, comPose.length - 1)];
  const depois = comPose[Math.min(ib, comPose.length - 1)];
  return (
    <section className="rc-card p-4 sm:p-5" data-testid="antes-depois">
      <h3 className="text-[13px] font-semibold text-white">Antes e depois</h3>
      <div className="mt-2 grid grid-cols-4 border border-[#1A1F26]" role="tablist" aria-label="Posição da foto">
        {POSES_FOTO.map(([k, r]) => (
          <button key={k} role="tab" aria-selected={pose === k} disabled={!posesCom.some(([x]) => x === k)} onClick={() => setPose(k)}
            className={`h-9 text-[12px] disabled:opacity-30 ${pose === k ? "bg-rc-blue font-semibold text-black" : "text-gray-300"}`}>{r}</button>
        ))}
      </div>
      {comPose.length > 1 && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <select className="rc-input h-9 text-[12.5px]" value={ia} onChange={(e) => setIa(Number(e.target.value))} aria-label="Foto de antes">{comPose.map((f, i) => <option key={f.id} value={i}>{f.rotulo}</option>)}</select>
          <select className="rc-input h-9 text-[12.5px]" value={ib} onChange={(e) => setIb(Number(e.target.value))} aria-label="Foto de depois">{comPose.map((f, i) => <option key={f.id} value={i}>{f.rotulo}</option>)}</select>
        </div>
      )}
      <div className="relative mx-auto mt-3 aspect-[3/4] w-full max-w-[420px] select-none overflow-hidden border border-[#1A1F26] bg-black">
        <img src={depois.fotos[pose]} alt={`Depois · ${depois.rotulo}`} className="absolute inset-0 h-full w-full object-cover" draggable={false} />
        {antes !== depois && (
          <>
            <img src={antes.fotos[pose]} alt={`Antes · ${antes.rotulo}`} className="absolute inset-0 h-full w-full object-cover" style={{ clipPath: `inset(0 ${100 - corte}% 0 0)` }} draggable={false} />
            <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white" style={{ left: `${corte}%` }} />
            <span className="absolute left-2 top-2 bg-black/70 px-1.5 text-[11px] text-white">Antes · {dm(antes.data)}</span>
            <span className="absolute right-2 top-2 bg-black/70 px-1.5 text-[11px] text-white">Depois · {dm(depois.data)}</span>
          </>
        )}
      </div>
      {antes !== depois
        ? <input type="range" min={0} max={100} value={corte} onChange={(e) => setCorte(Number(e.target.value))} className="mt-3 w-full accent-[#0081FD]" aria-label="Deslizar entre antes e depois" data-testid="deslizador" />
        : <p className="mt-2 text-[12px] text-gray-500">Quando houver mais fotos nesta posição, arraste para comparar antes e depois.</p>}
    </section>
  );
}
