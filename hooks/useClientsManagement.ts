"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { ClientWallet, ClientCounts, ClientDetail, ClientFormValues, ClientListItem, ClientSession, ClientStatus } from "@/lib/clients/types";
import { normalizeClientPhone } from "@/lib/clients/phone";

const PAGE_SIZE = 10;
const initialCounts: ClientCounts = { all_count: 0, active_count: 0, blocked_count: 0 };
const messageFor = (error: unknown) => {
  const text = error && typeof error === "object" && "message" in error ? String(error.message) : "";
  if (text.includes("CRM_PHONE_EXISTS")) return "Acest număr de telefon este deja folosit.";
  if (text.includes("CRM_INVALID_PHONE")) return "Introdu un număr de telefon valid.";
  if (text.includes("CRM_ACCESS_DENIED")) return "Nu ai permisiunea pentru această acțiune.";
  return "Operațiunea nu a putut fi finalizată. Încearcă din nou.";
};

export function useClientsManagement() {
  const supabase = useMemo(() => createClient(), []);
  const [search, setSearch] = useState(""); const [debouncedSearch, setDebouncedSearch] = useState("");
  const [status, setStatus] = useState<ClientStatus | "all">("all"); const [page, setPage] = useState(0);
  const [clients, setClients] = useState<ClientListItem[]>([]); const [counts, setCounts] = useState(initialCounts);
  const [loading, setLoading] = useState(true); const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);
  const inFlight = useRef(0);
  useEffect(() => { const timer = window.setTimeout(() => { setDebouncedSearch(search); setPage(0); }, 260); return () => clearTimeout(timer); }, [search]);
  const refetch = useCallback(async (silent = false) => {
    const request = ++requestId.current;
    inFlight.current += 1;
    if (!silent) setLoading(true);
    try {
      const [list, totals] = await Promise.all([
        supabase.rpc("get_crm_clients_v2", { p_search: debouncedSearch || null, p_status: status === "all" ? null : status, p_limit: PAGE_SIZE, p_offset: page * PAGE_SIZE }),
        supabase.rpc("get_crm_client_counts", { p_search: debouncedSearch || null }),
      ]);
      if (list.error) throw list.error; if (totals.error) throw totals.error;
      if (request !== requestId.current) return;
      setClients((list.data ?? []) as ClientListItem[]); setCounts((totals.data?.[0] ?? initialCounts) as ClientCounts); setError(null);
    } catch (reason) { if (request === requestId.current) { setError(silent ? "Starea sesiunilor nu a putut fi actualizată. Se afișează ultimele date primite." : messageFor(reason)); if (!silent) setClients([]); } }
    finally { inFlight.current -= 1; if (request === requestId.current) setLoading(false); }
  }, [debouncedSearch, page, status, supabase]);
  useEffect(() => {
    const timer = window.setTimeout(() => { void refetch(); }, 0);
    return () => { window.clearTimeout(timer); requestId.current += 1; };
  }, [refetch]);
  useEffect(() => {
    const update = () => { if (document.visibilityState === "visible" && inFlight.current === 0) void refetch(true); };
    const interval = window.setInterval(update, 8000);
    window.addEventListener("focus", update);
    window.addEventListener("ora:activity", update);
    document.addEventListener("visibilitychange", update);
    return () => { window.clearInterval(interval); window.removeEventListener("focus", update); window.removeEventListener("ora:activity", update); document.removeEventListener("visibilitychange", update); };
  }, [refetch]);
  const getDetail = useCallback(async (id: string) => { const { data, error: rpcError } = await supabase.rpc("get_crm_client_detail", { p_client_id: id }); if (rpcError) throw rpcError; return (data?.[0] ?? null) as ClientDetail | null; }, [supabase]);
  const getHistory = useCallback(async (id: string, historyPage: number) => { const { data, error: rpcError } = await supabase.rpc("get_crm_client_history", { p_client_id: id, p_limit: 5, p_offset: historyPage * 5 }); if (rpcError) throw rpcError; return (data ?? []) as ClientSession[]; }, [supabase]);
  const getWallet = useCallback(async (id: string) => { const { data, error: rpcError } = await supabase.rpc("get_crm_client_wallet", { p_client_id: id }); if (rpcError) throw rpcError; return data as ClientWallet; }, [supabase]);
  const save = useCallback(async (values: ClientFormValues, id?: string) => {
    const params = { p_full_name: values.fullName.trim(), p_phone: normalizeClientPhone(values.phone) };
    const result = id ? await supabase.rpc("update_crm_client", { p_client_id: id, ...params }) : await supabase.rpc("create_crm_client", params);
    if (result.error) throw new Error(messageFor(result.error)); await refetch(); return result.data;
  }, [refetch, supabase]);
  const setClientStatus = useCallback(async (id: string, nextStatus: ClientStatus) => { const { error: rpcError } = await supabase.rpc("set_crm_client_status", { p_client_id: id, p_status: nextStatus }); if (rpcError) throw new Error(messageFor(rpcError)); await refetch(); }, [refetch, supabase]);
  const total = clients[0]?.total_count ?? 0;
  return { search, setSearch, status, setStatus: (next: ClientStatus | "all") => { setStatus(next); setPage(0); }, page, setPage, clients, counts, loading, error, refetch, total, pageSize: PAGE_SIZE, getDetail, getHistory, getWallet, save, setClientStatus };
}
