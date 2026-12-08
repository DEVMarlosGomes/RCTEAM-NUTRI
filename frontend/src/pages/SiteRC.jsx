import React, { useEffect, useRef } from "react";
import "@/site/site-rc.css";
import { montarSite } from "@/site/siteRC";

/**
 * Site público do Rogério Costa (novo site: início, serviços, Consultoria Fitness Gold / Nutrition / Training,
 * atendimento presencial, resultados e depoimentos). Navegação interna por âncora (#consultoria-gold…);
 * os botões levam ao WhatsApp com a mensagem do plano escolhido.
 */
export default function SiteRC() {
  const ref = useRef(null);
  useEffect(() => {
    const anterior = document.title;
    const desmontar = montarSite(ref.current);
    return () => { desmontar(); document.title = anterior; };
  }, []);
  return <div ref={ref} className="site-rc" data-testid="site-rc" />;
}
