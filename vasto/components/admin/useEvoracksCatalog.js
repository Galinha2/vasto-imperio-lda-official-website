"use client";
import { useEffect, useState } from "react";
import base from "@/assets/orcamento.json";

export function useEvoracksCatalog() {
  const [catalog, setCatalog] = useState({ products: base.produtos.filter((item) => item.ref === 3), shipping: [], ready: false, error: "" });
  useEffect(() => {
    let active = true;
    fetch("/api/admin/sales?resource=evoracks-catalog", { cache: "no-store" }).then(async (response) => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Não foi possível carregar o catálogo EVORACKS.");
      if (active) setCatalog({ ...body, ready: true, error: "" });
    }).catch((error) => { if (active) setCatalog((current) => ({ ...current, ready: true, error: error.message })); });
    return () => { active = false; };
  }, []);
  return catalog;
}
