import type { DeviceType } from "@/lib/dashboard/types";

export type SessionRecord = {
  record_id: string;
  record_kind: "gaming" | "movie";
  device_id: string | null;
  device_name: string | null;
  device_type: DeviceType;
  primary_user_id: string | null;
  primary_user_name: string | null;
  primary_user_phone: string | null;
  primary_user_avatar_url: string | null;
  starts_at: string;
  ends_at: string | null;
  status: "scheduled" | "active" | "paused" | "completed" | "cancelled";
  participant_count: number;
  title: string | null;
  description: string | null;
};

export type SessionStation = {
  device_id: string;
  code: string;
  name: string;
  device_type: DeviceType;
  availability: "available" | "occupied" | "reserved" | "offline" | "maintenance" | "disabled";
  starts_at: string | null;
  ends_at: string | null;
};

export type SessionCustomer = {
  id: string;
  full_name: string;
  phone: string | null;
};

export type SessionFilter = "all" | "pc" | "ps5" | "cinema";


export type SessionPartyMember = {
  id: string; user_id: string; name: string | null; avatar_url: string | null;
  role: 'host' | 'member'; membership_status: 'joined' | 'invited'; session_id: string;
  device_name: string | null; device_type: string | null; session_status: string | null;
  ends_at: string | null; paused_at: string | null; remaining_seconds: number; shared_station_host_session_id?: string | null;
};
export type SessionParty = {
  party_id: string; host_session_id: string; host_name: string | null;
  join_code: string; party_status: 'forming' | 'active'; max_members: number;
  created_at: string; members: SessionPartyMember[];
};

export type PartyAction = { action: 'create' | 'add' | 'remove' | 'close'; memberSessionId?: string; memberId?: string };

export type PrepaidPartyCustomer = { user_id: string; full_name: string | null; phone: string; prepaid_minutes: number };
export type AddPrepaidPartyMember = { hostSessionId: string; userId: string; minutes: number; requestId: string };
