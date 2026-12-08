"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronRight, KeyRound, QrCode } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { createClient } from "@/lib/supabase/client";
import "./ClientAccess.css";

type AccessCode = {
  code: string;
  purpose: "login" | "recovery";
  expiresAt: string;
  qrPayload: string;
};
export function ClientAccess({
  userId,
  name,
  phone,
  disabled,
}: {
  userId: string;
  name: string | null;
  phone: string;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="customer-access-trigger"
        aria-label="Acces aplicație · QR / PIN"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        <span className="customer-access-trigger-icon" aria-hidden="true"><QrCode size={22} /></span>
        <span className="customer-access-trigger-copy"><strong>Acces în aplicație</strong><span>Conectare QR · Recuperare PIN</span></span>
        <ChevronRight className="customer-access-trigger-arrow" size={19} aria-hidden="true" />
      </button>
      {open ? (
        <AccessDialog
          userId={userId}
          name={name}
          phone={phone}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
function AccessDialog({
  userId,
  name,
  phone,
  onClose,
}: {
  userId: string;
  name: string | null;
  phone: string;
  onClose: () => void;
}) {
  const [purpose, setPurpose] = useState<AccessCode["purpose"]>("login");
  const [confirmed, setConfirmed] = useState(false);
  const [code, setCode] = useState<AccessCode | null>(null);
  const [qr, setQr] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const locked = useRef(false);
  useEffect(() => {
    if (!code) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [code]);
  const remaining = code
    ? Math.max(0, Math.ceil((Date.parse(code.expiresAt) - now) / 1000))
    : 0;
  const issue = async () => {
    if (locked.current || !confirmed) return;
    locked.current = true;
    setBusy(true);
    setError("");
    setCode(null);
    setQr("");
    try {
      const { data, error } = await createClient().rpc(
        "issue_crm_customer_access",
        {
          p_user_id: userId,
          p_purpose: purpose,
          p_identity_confirmed: confirmed,
        },
      );
      if (error) throw error;
      const value = data as AccessCode;
      if (!value?.code || !value.qrPayload) throw new Error("INVALID_RESPONSE");
      const { default: QRCode } = await import("qrcode");
      const image = await QRCode.toDataURL(value.qrPayload, {
        width: 280,
        margin: 2,
        color: { dark: "#151516", light: "#FFFFFF" },
        errorCorrectionLevel: "M",
      });
      setQr(image);
      setCode(value);
      setNow(Date.now());
    } catch (reason) {
      const message =
        reason instanceof Error
          ? reason.message
          : String((reason as { message?: string })?.message ?? "");
      setError(
        message.includes("TOO_MANY_ATTEMPTS")
          ? "Prea multe coduri. Așteaptă un minut."
          : "Codul nu a putut fi creat. Verifică accesul de angajat și încearcă din nou.",
      );
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };
  return (
    <Modal
      titleId="customer-access-title"
      busy={busy}
      onClose={onClose}
      icon={<KeyRound size={23} />}
    >
      <section className="customer-access">
        <p className="customer-access-eyebrow">ACCES LA ORA</p>
        <h2 id="customer-access-title">{name || "Client ORA"}</h2>
        <p>{phone}</p>
        <div className="customer-access-options">
          {(
            [
              ["login", "Conectare QR"],
              ["recovery", "Recuperare PIN"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={purpose === value}
              disabled={busy}
              onClick={() => {
                setPurpose(value);
                setCode(null);
                setQr("");
                setError("");
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <p>
          {purpose === "recovery"
            ? "Clientul scanează QR-ul în aplicație și alege singur un PIN nou. La confirmare, sesiunile de autentificare vechi sunt închise. Soldul și sesiunile de joc rămân păstrate."
            : "Clientul deschide «Conectare cu QR» în aplicație. PIN-ul rămâne același."}
        </p>
        <label className="customer-access-confirm">
          <input
            type="checkbox"
            checked={confirmed}
            disabled={busy}
            onChange={(e) => setConfirmed(e.target.checked)}
          />
          Am verificat identitatea clientului prezent la recepție.
        </label>
        {code && remaining > 0 ? (
          <div className="customer-access-qr">
            {/* Local QR rendering keeps the access secret off third-party services. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qr}
              width={240}
              height={240}
              alt={
                purpose === "recovery"
                  ? "QR pentru recuperarea PIN-ului"
                  : "QR pentru conectare"
              }
            />
            <p>
              Valabil {Math.floor(remaining / 60)}:
              {String(remaining % 60).padStart(2, "0")} · o singură utilizare
            </p>
            <details>
              <summary>Introducere manuală</summary>
              <code>{code.code.match(/.{1,4}/g)?.join("-")}</code>
            </details>
          </div>
        ) : code ? (
          <p role="status">Codul a expirat. Generează unul nou.</p>
        ) : null}
        {error ? <p role="alert">{error}</p> : null}
        <button
          type="button"
          className="customer-access-primary"
          disabled={busy || !confirmed}
          onClick={() => void issue()}
        >
          {busy
            ? "Se generează…"
            : code
              ? "Generează un cod nou"
              : "Generează QR"}
        </button>
        <p className="customer-access-footnote">
          Arată codul doar clientului verificat. Un cod nou îl înlocuiește pe
          cel anterior.
        </p>
      </section>
    </Modal>
  );
}
