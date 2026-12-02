import React, { useEffect, useRef, useState } from "react";
import { Camera, Check, ImagePlus, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { POSES_FOTO, reduzirFoto } from "@/lib/fotos";

const CHECKLIST = [
  "Mesma roupa das outras fotos",
  "Mesmo local, fundo neutro",
  "Corpo inteiro, dos pés à cabeça",
  "Câmera na altura do abdômen",
  "Luz natural",
];
const NOMES = { frente: "Frente", costas: "Costas", lado_direito: "Lado direito", lado_esquerdo: "Lado esquerdo" };

/**
 * Protocolo de fotos (cli0 item 8): checklist antes da câmera, câmera com o contorno da foto da semana passada e a
 * linha na altura do abdômen, conferência de corpo inteiro (se cortar pés ou cabeça, pede de novo) e grade das 4 posições.
 * `fotos` = {pose: dataUrl}; `anteriores` = fotos da semana passada (contorno).
 */
export default function FotosProtocolo({ fotos, onChange, anteriores = {}, onConcluir }) {
  const [etapa, setEtapa] = useState("checklist");
  const [marcados, setMarcados] = useState([]);
  const [pose, setPose] = useState(null);
  const [exemplo, setExemplo] = useState(false);
  const proxima = POSES_FOTO.map(([k]) => k).find((k) => !fotos[k]);
  const abrirCamera = (k) => { setPose(k || proxima || "frente"); setEtapa("camera"); };

  if (etapa === "camera" && pose) {
    return <Camera4 pose={pose} indice={POSES_FOTO.findIndex(([k]) => k === pose) + 1} anterior={anteriores[pose]}
      onFoto={(url) => {
        const novas = { ...fotos, [pose]: url };
        onChange(novas);
        const falta = POSES_FOTO.map(([k]) => k).find((k) => !novas[k]);
        if (falta) setPose(falta); else setEtapa("grade");
      }}
      onSair={() => setEtapa(Object.keys(fotos).length ? "grade" : "checklist")} />;
  }
  if (etapa === "grade" || (etapa === "checklist" && Object.keys(fotos).length === 4)) {
    return (
      <div data-testid="grade-fotos">
        <div className="mb-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-gray-300">4 posições {Object.keys(fotos).length === 4 && <Check className="-mt-0.5 inline h-4 w-4 text-rc-blue" />}</div>
        <div className="grid grid-cols-2 gap-2">
          {POSES_FOTO.map(([k, r]) => (
            <button key={k} type="button" onClick={() => abrirCamera(k)} className="relative aspect-[3/4] overflow-hidden border border-[#1A1F26] bg-black text-gray-400">
              {fotos[k] ? <img src={fotos[k]} alt={NOMES[k]} className="h-full w-full object-cover" /> : <span className="flex h-full flex-col items-center justify-center gap-1 text-[12px]"><Camera className="h-5 w-5" />{r}</span>}
              <span className="absolute bottom-1 left-1 bg-black/70 px-1.5 text-[11px] text-white">{NOMES[k]}{fotos[k] ? " ✓" : ""}</span>
            </button>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          {proxima && <button type="button" onClick={() => abrirCamera()} className="rc-btn-secondary h-11 flex-1"><Camera className="h-4 w-4" /> Continuar</button>}
          {onConcluir && <button type="button" onClick={onConcluir} className="rc-btn-primary h-11 flex-1" disabled={!Object.keys(fotos).length} data-testid="concluir-fotos">Concluir</button>}
        </div>
      </div>
    );
  }
  return (
    <div data-testid="checklist-fotos">
      <p className="text-[13px] text-gray-400">Antes de abrir a câmera, confira:</p>
      <ul className="mt-2 space-y-1.5">
        {CHECKLIST.map((c) => {
          const ok = marcados.includes(c);
          return (
            <li key={c}>
              <button type="button" onClick={() => setMarcados((l) => (ok ? l.filter((x) => x !== c) : [...l, c]))} aria-pressed={ok}
                className={`flex min-h-11 w-full items-center gap-3 border px-3 text-left text-[13.5px] ${ok ? "border-rc-blue/60 text-white" : "border-[#1A1F26] text-gray-300"}`}>
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center border ${ok ? "border-rc-blue bg-rc-blue text-black" : "border-[#2B3440]"}`}>{ok && <Check className="h-3.5 w-3.5" />}</span>{c}
              </button>
            </li>
          );
        })}
      </ul>
      {exemplo && (
        <div className="mt-3 border border-[#1A1F26] bg-black p-3 text-[12.5px] text-gray-300">
          Em pé, braços levemente afastados do corpo, olhando para frente. Pés à mostra e cabeça inteira no quadro. Celular apoiado
          na altura do umbigo, a uns 2 metros. Repita de costas e dos dois lados, sem mudar o lugar do celular.
        </div>
      )}
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => setExemplo((v) => !v)} className="rc-btn-secondary h-11 flex-1">Ver exemplo</button>
        <button type="button" onClick={() => abrirCamera()} disabled={marcados.length < CHECKLIST.length} className="rc-btn-primary h-11 flex-1" data-testid="abrir-camera">
          <Camera className="h-4 w-4" /> Abrir câmera</button>
      </div>
      {marcados.length < CHECKLIST.length && <p className="mt-2 text-[12px] text-gray-500">Marque os {CHECKLIST.length} itens para abrir a câmera.</p>}
    </div>
  );
}

/** Câmera "1/4 · Frente": contorno tracejado = foto da semana passada; linha na altura do abdômen. */
function Camera4({ pose, indice, anterior, onFoto, onSair }) {
  const video = useRef(null);
  const arquivo = useRef(null);
  const [stream, setStream] = useState(null);
  const [semCamera, setSemCamera] = useState(false);
  const [previa, setPrevia] = useState(null);

  useEffect(() => {
    let ativo = true; let s = null;
    if (!navigator.mediaDevices?.getUserMedia) { setSemCamera(true); return undefined; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1080 }, height: { ideal: 1440 } }, audio: false })
      .then((m) => { if (!ativo) { m.getTracks().forEach((t) => t.stop()); return; } s = m; setStream(m); })
      .catch(() => setSemCamera(true));
    return () => { ativo = false; s?.getTracks().forEach((t) => t.stop()); };
  }, []);
  useEffect(() => { if (video.current && stream) video.current.srcObject = stream; }, [stream, previa]);
  useEffect(() => { setPrevia(null); }, [pose]);

  const capturar = async () => {
    const v = video.current;
    if (!v?.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext("2d").drawImage(v, 0, 0);
    setPrevia(await reduzirFoto(c));
  };
  const deArquivo = async (f) => {
    if (!f) return;
    try { setPrevia(await reduzirFoto(f)); } catch { toast.error("Não foi possível ler a foto."); }
  };

  return (
    <div data-testid="camera-fotos">
      <div className="mb-2 flex items-center justify-between text-[12.5px]">
        <span className="font-semibold text-white">{indice}/4 · {NOMES[pose]}</span>
        <button type="button" onClick={onSair} className="text-gray-400 underline">Voltar</button>
      </div>
      <div className="relative mx-auto aspect-[3/4] w-full max-w-[360px] overflow-hidden border border-[#1A1F26] bg-black">
        {previa ? <img src={previa} alt="Prévia" className="h-full w-full object-cover" />
          : stream ? <video ref={video} autoPlay playsInline muted className="h-full w-full object-cover" />
            : <div className="flex h-full items-center justify-center p-6 text-center text-[12.5px] text-gray-500">{semCamera ? "Câmera indisponível neste navegador. Escolha a foto da galeria." : "Abrindo a câmera…"}</div>}
        {!previa && anterior && <img src={anterior} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25 mix-blend-screen" />}
        {!previa && (
          <>
            {/* contorno do corpo e linha do abdômen */}
            <div className="pointer-events-none absolute inset-x-[22%] bottom-[3%] top-[3%] rounded-[45%_45%_12%_12%] border-2 border-dashed border-white/50" />
            <div className="pointer-events-none absolute inset-x-0 top-[50%] border-t border-rc-blue"><span className="absolute right-1 -top-4 text-[10px] text-rc-blueLight">altura do abdômen</span></div>
            <span className="pointer-events-none absolute left-2 top-2 bg-black/60 px-1.5 text-[10.5px] text-gray-200">{anterior ? "contorno = sua foto da semana passada" : "encaixe o corpo no contorno"}</span>
          </>
        )}
      </div>
      {previa ? (
        <div className="mt-3">
          <p className="text-center text-[13px] text-gray-300">Aparecem os pés e a cabeça, na mesma posição da anterior?</p>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => { setPrevia(null); toast.info("Afaste um pouco o celular e tente de novo: pés e cabeça precisam aparecer."); }} className="rc-btn-secondary h-11 flex-1">
              <RotateCcw className="h-4 w-4" /> Cortou, tirar de novo</button>
            <button type="button" onClick={() => onFoto(previa)} className="rc-btn-primary h-11 flex-1" data-testid="confirmar-foto"><Check className="h-4 w-4" /> Corpo inteiro</button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={() => arquivo.current?.click()} className="rc-btn-secondary h-11 flex-1"><ImagePlus className="h-4 w-4" /> Galeria</button>
          {stream && <button type="button" onClick={capturar} className="rc-btn-primary h-11 flex-1" data-testid="tirar-foto"><Camera className="h-4 w-4" /> Tirar foto</button>}
          <input ref={arquivo} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { deArquivo(e.target.files?.[0]); e.target.value = ""; }} data-testid="arquivo-foto" />
        </div>
      )}
    </div>
  );
}
