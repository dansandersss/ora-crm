"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useVisiblePolling } from "./useVisiblePolling";
import { createClient } from "@/lib/supabase/client";
import type { AddPrepaidPartyMember, PrepaidPartyCustomer, PartyAction, SessionCustomer, SessionParty, SessionRecord, SessionStation } from "@/lib/sessions/types";

export function useSessionsManagement() {
  const supabase = useMemo(() => createClient(), []);
  const [records, setRecords] = useState<SessionRecord[]>([]);
  const [parties, setParties] = useState<SessionParty[]>([]);
  const [partyError, setPartyError] = useState<string | null>(null);
  const [stations, setStations] = useState<SessionStation[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sequence = useRef(0);
  const inFlight = useRef(0);
  const refetch = useCallback(async () => {
    const request = ++sequence.current;
    inFlight.current += 1;
    setLoading(true);
    setError(null);
    try {
      const [recordsResult, stationsResult, partiesResult] = await Promise.all([
        supabase.rpc("get_crm_sessions_v2", { p_kind: null }),
        supabase.rpc("get_crm_session_stations"),
        supabase.rpc("get_crm_session_parties"),
      ]);
      if (recordsResult.error) throw recordsResult.error;
      if (stationsResult.error) throw stationsResult.error;
      if (request !== sequence.current) return;
      if (partiesResult.error) setPartyError("Grupurile Party nu au putut fi actualizate.");
      else { setParties((partiesResult.data ?? []) as SessionParty[]); setPartyError(null); }
      setRecords((recordsResult.data ?? []) as SessionRecord[]);
      setStations((stationsResult.data ?? []) as SessionStation[]);
      setHasLoaded(true);
      setError(null);
    } catch (reason) {
      console.error("Sessions data could not be loaded", reason);
      if (request !== sequence.current) return;
      setError("Sesiunile nu au putut fi încărcate.");
    } finally {
      inFlight.current -= 1;
      if (request === sequence.current) setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    const timeout = window.setTimeout(() => void refetch(), 0);
    return () => { window.clearTimeout(timeout); sequence.current += 1; };
  }, [refetch]);

  const poll = useCallback(() => { if (inFlight.current === 0) void refetch(); }, [refetch]);
  useVisiblePolling(poll, 5_000);

  const searchCustomers = useCallback(async (search: string) => {
    const { data, error: rpcError } = await supabase.rpc("get_crm_session_customers", { p_search: search || null });
    if (rpcError) throw rpcError;
    return (data ?? []) as SessionCustomer[];
  }, [supabase]);

  const createGamingSession = useCallback(async (input: {
    userId: string;
    stationId: string;
    startsAt: string;
    durationMinutes: number;
    startNow: boolean;
    participantIds: string[];
  }) => {
    const { error: rpcError } = await supabase.rpc("create_crm_gaming_session", {
      p_user_id: input.userId,
      p_device_id: input.stationId,
      p_starts_at: input.startsAt,
      p_duration_minutes: input.durationMinutes,
      p_start_now: input.startNow,
      p_participant_ids: input.participantIds,
    });
    if (rpcError) throw rpcError;
    await refetch();
  }, [refetch, supabase]);

  const recordGamingSession = useCallback(async (input: {
    userId: string;
    stationId: string;
    durationMinutes: number;
    participantIds: string[];
  }) => {
    const { error: rpcError } = await supabase.rpc("record_crm_gaming_session", {
      p_user_id: input.userId,
      p_device_id: input.stationId,
      p_duration_minutes: input.durationMinutes,
      p_participant_ids: input.participantIds,
    });
    if (rpcError) throw rpcError;
    await refetch();
  }, [refetch, supabase]);

  const createMovieNight = useCallback(async (input: { title: string; startsAt: string; description: string }) => {
    const { error: rpcError } = await supabase.rpc("create_crm_movie_night", {
      p_title: input.title,
      p_starts_at: input.startsAt,
      p_description: input.description || null,
    });
    if (rpcError) throw rpcError;
    await refetch();
  }, [refetch, supabase]);

  const finishGamingSession = useCallback(async (sessionId: string, cancel: boolean) => {
    const { error: rpcError } = await supabase.rpc("finish_crm_gaming_session", {
      p_session_id: sessionId,
      p_cancel: cancel,
    });
    if (rpcError) throw rpcError;
    await refetch();
  }, [refetch, supabase]);

  const manageParty = useCallback(async (sessionId: string, input: PartyAction) => {
    const { error } = await supabase.rpc("manage_crm_session_party", {
      p_session_id: sessionId, p_action: input.action,
      p_member_session_id: input.memberSessionId ?? null, p_member_id: input.memberId ?? null,
    });
    if (error) throw error;
    await refetch();
  }, [refetch, supabase]);

  const searchPrepaidPartyCustomers = useCallback(async (search: string) => {
    const {data,error} = await supabase.rpc("get_crm_prepaid_party_customers",{p_search:search});
    if(error) throw error;
    return (data ?? []) as PrepaidPartyCustomer[];
  },[supabase]);
  const addPrepaidPartyMember = useCallback(async (input: AddPrepaidPartyMember) => {
    const {error} = await supabase.rpc("add_crm_prepaid_party_member",{p_host_session_id:input.hostSessionId,p_user_id:input.userId,p_minutes:input.minutes,p_request_id:input.requestId});
    if(error) throw error;
    await refetch();
  },[refetch,supabase]);

  return { searchPrepaidPartyCustomers, addPrepaidPartyMember, manageParty, records, parties, partyError, stations, loading, hasLoaded, initialLoading: loading && !hasLoaded, refreshing: loading && hasLoaded, error, refetch, searchCustomers, createGamingSession, recordGamingSession, createMovieNight, finishGamingSession };
}
