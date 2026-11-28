export type ClientStatus = "active" | "blocked";

export type ClientLiveSession = { id: string; device_name: string; status: "active" | "paused"; ends_at: string; remaining_seconds?: number | null };

export type ClientListItem = {
  active_sessions?: ClientLiveSession[];
  id: string; full_name: string | null; phone: string; status: ClientStatus; avatar_url: string | null;
  created_at: string; loyalty_points: number; last_visit_at: string | null; total_count: number;
};

export type ClientDetail = Omit<ClientListItem, "total_count"> & {
  total_sessions: number; total_spent_seconds: number;
};

export type ClientSession = {
  id: string; device_name: string; device_type: string; status: string; starts_at: string; ends_at: string;
  duration_seconds: number; amount_mdl: number; total_count: number;
  price_mdl: number; points: number; payment_recorded: boolean; points_detail: { amount: number; reason: string }[];
};

export type ClientCounts = { all_count: number; active_count: number; blocked_count: number };
export type ClientFormValues = { fullName: string; phone: string };

export type ClientAdjustment = {
  id: string; kind: "points" | "time" | "redeem"; amount: number; amount_mdl: number;
  reason: string; session_id: string | null; created_at: string;
};
export type ClientWallet = {
  prepaid_minutes: number;
  active_session: { id: string; device_name: string; ends_at: string; status: string } | null;
  adjustments: ClientAdjustment[];
};
export type AdjustmentInput = {
  requestId: string; kind: ClientAdjustment["kind"]; amount: number; amountMdl: number; reason: string;
};
