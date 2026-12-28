"use client";
import { useCallback, useEffect, useState } from "react";
import base from "@/assets/orcamento.json";

export function useEvoracksCatalog() {
  const [catalog, setCatalog] = useState({ products: base.produtos.filter((item) => item.ref === 3), shipping: [], ready: false, error: "" });
  const refresh = useCallback(async () => {
    const response = await fetch("/api/admin/sales?resource=evoracks-catalog", { cache: "no-store" });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || "Não foi possível carregar o catálogo EVORACKS.");
    const next = { ...body, ready: true, error: "" };
    setCatalog(next);
    return next;
  }, []);
  useEffect(() => {
    let active = true;
    refresh().catch((error) => { if (active) setCatalog((current) => ({ ...current, ready: true, error: error.message })); });
    return () => { active = false; };
  }, [refresh]);
  return { ...catalog, refresh };
}
