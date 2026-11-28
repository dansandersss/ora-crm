"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type {
  DashboardActiveSession,
  DashboardHistoryItem,
  DashboardOverview,
  DashboardStation,
  HistoryCounts,
  HistoryFilter,
} from "@/lib/dashboard/types";

type QueryState<T> = {
  data: T | null;
  error: boolean;
  loading: boolean;
  refetch: () => Promise<void>;
};

function usePollingQuery<T>(query: () => Promise<T>, intervalMs: number | null): QueryState<T> {
  const queryRef = useRef(query);
  const [state, setState] = useState<{ data: T | null; error: boolean; loading: boolean }>({
    data: null,
    error: false,
    loading: true,
  });

  useEffect(() => {
    queryRef.current = query;
  }, [query]);

  const inFlight = useRef(0);
  const requestSequence = useRef(0);
  const refetch = useCallback(async () => {
    const request = ++requestSequence.current;
    inFlight.current += 1;
    try {
      const data = await queryRef.current();
      if (request === requestSequence.current) setState({ data, error: false, loading: false });
    } catch (error) {
      console.error("Dashboard RPC failed", error);
      if (request === requestSequence.current) setState((current) => ({ ...current, error: true, loading: false }));
    } finally { inFlight.current -= 1; }
  }, []);

  useEffect(() => {
    void refetch();
    const update = () => { if (document.visibilityState === "visible" && inFlight.current === 0) void refetch(); };
    const interval = intervalMs ? window.setInterval(update, intervalMs) : undefined;
    window.addEventListener("focus", update);
    window.addEventListener("ora:activity", update);
    document.addEventListener("visibilitychange", update);
    return () => { window.clearInterval(interval); window.removeEventListener("focus", update); window.removeEventListener("ora:activity", update); document.removeEventListener("visibilitychange", update); requestSequence.current += 1; };
  }, [intervalMs, refetch]);

  return { ...state, refetch };
}

function numeric(value: unknown) {
  return Number(value) || 0;
}

export function useDashboardOverview() {
  const supabase = useMemo(() => createClient(), []);
  const query = useCallback(async () => {
    const { data, error } = await supabase.rpc("get_crm_dashboard_overview");
    if (error) throw error;
    const row = (data?.[0] ?? null) as DashboardOverview | null;
    if (!row) {
      return {
        active_sessions: 0,
        pc_total: 0,
        pc_occupied: 0,
        ps5_total: 0,
        ps5_occupied: 0,
        xbox_total: 0,
        xbox_occupied: 0,
        cinema_total: 0,
        cinema_occupied: 0,
        revenue_today_mdl: 0,
      } satisfies DashboardOverview;
    }

    return Object.fromEntries(
      Object.entries(row).map(([key, value]) => [key, numeric(value)]),
    ) as DashboardOverview;
  }, [supabase]);

  return usePollingQuery(query, 12_000);
}

export function useDashboardStations() {
  const supabase = useMemo(() => createClient(), []);
  const query = useCallback(async () => {
    const { data, error } = await supabase.rpc("get_crm_dashboard_stations");
    if (error) throw error;
    return (data ?? []) as DashboardStation[];
  }, [supabase]);

  return usePollingQuery(query, 8_000);
}

export function useDashboardActiveSessions() {
  const supabase = useMemo(() => createClient(), []);
  const query = useCallback(async () => {
    const { data, error } = await supabase.rpc("get_crm_dashboard_active_sessions_v2");
    if (error) throw error;
    return ((data ?? []) as DashboardActiveSession[]).map((session) => ({
      ...session,
      total_seconds: numeric(session.total_seconds),
      remaining_seconds: numeric(session.remaining_seconds),
    }));
  }, [supabase]);

  return usePollingQuery(query, 8_000);
}

export function useDashboardSessionActions() {
  const supabase = useMemo(() => createClient(), []);

  const extend = useCallback(async (sessionId: string, minutes: 30 | 60) => {
    const { error } = await supabase.rpc("extend_crm_gaming_session", {
      p_session_id: sessionId,
      p_minutes: minutes,
    });
    if (error) throw error;
  }, [supabase]);

  const finish = useCallback(async (sessionId: string) => {
    const { error } = await supabase.rpc("finish_crm_gaming_session", {
      p_session_id: sessionId,
      p_cancel: false,
    });
    if (error) throw error;
  }, [supabase]);

  return { extend, finish };
}

const HISTORY_PAGE_SIZE = 4;

export function useDashboardHistory(filter: HistoryFilter) {
  const supabase = useMemo(() => createClient(), []);
  const [items, setItems] = useState<DashboardHistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const historyRequest = useRef(0);
  const fetchPage = useCallback(async (targetPage: number) => {
    const request = ++historyRequest.current;
    setLoading(true);
    try {
      const { data, error: rpcError } = await supabase.rpc("get_crm_dashboard_history", {
        p_device_type: filter,
        p_limit: HISTORY_PAGE_SIZE,
        p_offset: targetPage * HISTORY_PAGE_SIZE,
      });
      if (rpcError) throw rpcError;
      const rawRows = (data ?? []) as DashboardHistoryItem[];
      const rows = rawRows.map((item) => ({
        ...item,
        duration_seconds: numeric(item.duration_seconds),
        earned_points: numeric(item.earned_points),
        amount_paid_mdl: numeric(item.amount_paid_mdl),
        total_count: numeric(item.total_count),
      }));
      if (request !== historyRequest.current) return;
      setItems(rows);
      setTotal(rows[0]?.total_count ?? 0);
      setPage(targetPage);
      setError(false);
    } catch (rpcError) {
      console.error("Dashboard history RPC failed", rpcError);
      if (request === historyRequest.current) setError(true);
    } finally {
      if (request === historyRequest.current) setLoading(false);
    }
  }, [filter, supabase]);

  useEffect(() => {
    const timeout = window.setTimeout(() => void fetchPage(0), 0);
    return () => { window.clearTimeout(timeout); historyRequest.current += 1; };
  }, [fetchPage]);

  const previousPage = useCallback(() => {
    if (page > 0) void fetchPage(page - 1);
  }, [fetchPage, page]);
  const nextPage = useCallback(() => {
    if ((page + 1) * HISTORY_PAGE_SIZE < total) void fetchPage(page + 1);
  }, [fetchPage, page, total]);
  const refetch = useCallback(() => fetchPage(page), [fetchPage, page]);

  return {
    items,
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / HISTORY_PAGE_SIZE)),
    loading,
    error,
    hasPreviousPage: page > 0,
    hasNextPage: (page + 1) * HISTORY_PAGE_SIZE < total,
    previousPage,
    nextPage,
    refetch,
  };
}

export function useDashboardHistoryCounts() {
  const supabase = useMemo(() => createClient(), []);
  const query = useCallback(async () => {
    const { data, error } = await supabase.rpc("get_crm_dashboard_history_counts");
    if (error) throw error;
    if (!data || typeof data !== "object") throw new Error("Dashboard history counts unavailable");
    const row = data as Record<string, unknown>;
    return {
      all: numeric(row.all), pc: numeric(row.pc), ps5: numeric(row.ps5),
      xbox: numeric(row.xbox), cinema: numeric(row.cinema),
    } satisfies HistoryCounts;
  }, [supabase]);

  return usePollingQuery(query, null);
}

