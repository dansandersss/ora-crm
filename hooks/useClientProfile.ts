"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { AdjustmentInput, ClientWallet, ClientDetail, ClientFormValues, ClientSession, ClientStatus } from "@/lib/clients/types";
import { normalizeClientPhone } from "@/lib/clients/phone";

const errorMessage = (reason: unknown) => {
  const message = reason && typeof reason === "object" && "message" in reason ? String(reason.message) : "";
  if (message.includes("CRM_CLIENT_ALREADY_PLAYING")) return "Clientul are deja o sesiune activă. Folosește prelungirea sesiunii.";
  if (message.includes("CRM_STATION_UNAVAILABLE")) return "Stația nu este disponibilă. Alege o altă stație.";
  if (message.includes("CRM_INSUFFICIENT_POINTS")) return "Clientul nu are suficiente puncte.";
  if (message.includes("CRM_INSUFFICIENT_TIME")) return "Soldul de timp este insuficient.";
  if (message.includes("CRM_DEVICE_CONFLICT")) return "Prelungirea se suprapune cu o altă rezervare.";
  if (message.includes("CRM_CUSTOMER_UNAVAILABLE")) return "Contul clientului nu este activ.";
  if (message.includes("CRM_SESSION_NOT_ACTIVE")) return "Sesiunea nu mai este activă. Reîncarcă profilul.";
  if (message.includes("CRM_MULTIPLE_ACTIVE_SESSIONS")) return "Clientul are mai multe sesiuni active. Verifică sesiunile înainte de prelungire.";
  if (message.includes("CRM_PRICE_CHANGED")) return "Tariful s-a actualizat. Închide și selectează din nou durata.";
  if (message.includes("CRM_INVALID_ADJUSTMENT")) return "Verifică suma și motivul ajustării.";
  if (message.includes("CRM_PHONE_EXISTS")) return "Acest număr de telefon este deja folosit.";
  if (message.includes("CRM_INVALID_PHONE")) return "Introdu un număr de telefon valid.";
  if (message.includes("CRM_ACCESS_DENIED")) return "Nu ai permisiunea pentru această acțiune.";
  return "Operațiunea nu a putut fi finalizată. Încearcă din nou.";
};

export function useClientProfile(clientId: string) {
  const supabase = useMemo(() => createClient(), []);
  const [client, setClient] = useState<ClientDetail | null>(null);
  const [history, setHistory] = useState<ClientSession[]>([]);
  const [wallet, setWallet] = useState<ClientWallet | null>(null);
  const [loading, setLoading] = useState(true);
  const requestSequence = useRef(0);
  const inFlight = useRef(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const moreBusy = useRef(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (silent = false, includeHistory = !silent) => {
    const sequence = ++requestSequence.current;
    inFlight.current += 1;
    if (!silent) setLoading(true);
    try {
      const [detailResult, historyResult, walletResult] = await Promise.all([
        supabase.rpc("get_crm_client_detail", { p_client_id: clientId }),
        includeHistory ? supabase.rpc("get_crm_client_history_v2", { p_client_id: clientId, p_limit: 20, p_offset: 0 }) : Promise.resolve(null),
        supabase.rpc("get_crm_client_wallet", { p_client_id: clientId }),
      ]);
      if (sequence !== requestSequence.current) return;
      if (detailResult.error) throw detailResult.error;
      if (historyResult?.error) throw historyResult.error;
      if (walletResult.error) throw walletResult.error;
      setWallet(walletResult.data as ClientWallet);
      setClient((detailResult.data?.[0] ?? null) as ClientDetail | null);
      if (historyResult) setHistory((historyResult.data ?? []) as ClientSession[]);
      setHistoryError(null);
      setError(null);
    } catch (reason) {
      if (sequence !== requestSequence.current) return;
      setError(silent ? "Datele nu au putut fi reîncărcate. Reîncearcă actualizarea profilului." : errorMessage(reason));
      if (!silent) { setClient(null); setWallet(null); setHistory([]); }
    } finally {
      inFlight.current -= 1;
      if (sequence === requestSequence.current) setLoading(false);
    }
  }, [clientId, supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0);
    return () => { window.clearTimeout(timer); requestSequence.current += 1; };
  }, [refresh]);

  useEffect(() => {
    const update = () => { if (document.visibilityState === "visible" && inFlight.current === 0) void refresh(true); };
    const onActivity = () => { if (document.visibilityState === "visible" && inFlight.current === 0) void refresh(true, true); };
    const interval = window.setInterval(update, 30000);
    window.addEventListener("focus", update);
    window.addEventListener("ora:activity", onActivity);
    document.addEventListener("visibilitychange", update);
    return () => { window.clearInterval(interval); window.removeEventListener("focus", update); window.removeEventListener("ora:activity", onActivity); document.removeEventListener("visibilitychange", update); };
  }, [refresh]);

  const loadMore = useCallback(async () => {
    if (moreBusy.current) return;
    moreBusy.current = true;
    setLoadingMore(true);
    setHistoryError(null);
    const sequence = requestSequence.current;
    try {
      const { data, error: rpcError } = await supabase.rpc("get_crm_client_history_v2", { p_client_id: clientId, p_limit: 20, p_offset: history.length });
      if (rpcError) throw rpcError;
      if (sequence === requestSequence.current) setHistory(current => [...current, ...(data ?? []).filter((row: ClientSession) => !current.some(item => item.id === row.id))]);
    } catch (reason) { if (sequence === requestSequence.current) setHistoryError(errorMessage(reason)); }
    finally { moreBusy.current = false; setLoadingMore(false); }
  }, [clientId, history.length, supabase]);

  const save = useCallback(async (values: ClientFormValues) => {
    const { error: rpcError } = await supabase.rpc("update_crm_client", {
      p_client_id: clientId,
      p_full_name: values.fullName.trim(),
      p_phone: normalizeClientPhone(values.phone),
    });
    if (rpcError) throw new Error(errorMessage(rpcError));
    await refresh(true, true);
  }, [clientId, refresh, supabase]);

  const setStatus = useCallback(async (status: ClientStatus) => {
    const { error: rpcError } = await supabase.rpc("set_crm_client_status", { p_client_id: clientId, p_status: status });
    if (rpcError) throw new Error(errorMessage(rpcError));
    await refresh(true, true);
  }, [clientId, refresh, supabase]);

  const adjust = useCallback(async (input: AdjustmentInput) => {
    const { data, error: rpcError } = await supabase.rpc("adjust_crm_client", {
      p_request_id: input.requestId, p_client_id: clientId, p_kind: input.kind,
      p_amount: input.amount, p_amount_mdl: input.amountMdl, p_reason: input.reason.trim(),
    });
    if (rpcError) throw new Error(errorMessage(rpcError));
    await refresh(true, true);
    return data as { session_id: string | null; duplicate: boolean };
  }, [clientId, refresh, supabase]);

  const startPrepaid = useCallback(async (input: { requestId: string; deviceId: string; minutes: number }) => {
    const { error: rpcError } = await supabase.rpc("start_crm_prepaid_session", { p_request_id: input.requestId, p_client_id: clientId, p_device_id: input.deviceId, p_minutes: input.minutes });
    if (rpcError) throw new Error(errorMessage(rpcError));
    await refresh(true, true);
  }, [clientId, refresh, supabase]);

  return { startPrepaid, client, history, wallet, loading, error, refresh, save, setStatus, adjust, loadMore, loadingMore, historyError, hasMore: history.length < Number(history[0]?.total_count ?? 0) };
}
