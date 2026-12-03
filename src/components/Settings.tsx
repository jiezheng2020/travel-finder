import { useEffect, useState } from "react";
import {
  FREE,
  LABEL,
  estimateCost,
  getUsage,
  onUsageChange,
  type UsageKind,
} from "../usage";
import type { CloudSync } from "../sync";
import { setMapsApp, useMapsApp, type MapsApp } from '../prefs'
import { Account } from "./Account";

export function Settings({
  apiKey,
  setApiKey,
  showPhotos,
  setShowPhotos,
  onClose,
  cloud,
}: {
  apiKey: string;
  setApiKey: (k: string) => void;
  showPhotos: boolean;
  setShowPhotos: (b: boolean) => void;
  onClose: () => void;
  cloud: CloudSync;
}) {
  const [key, setKey] = useState(apiKey);
  const [usage, setUsage] = useState(getUsage);
  useEffect(() => onUsageChange(() => setUsage(getUsage())), []);
  const mapsApp = useMapsApp()
  const [allowPaid, setAllowPaid] = useState(
    () => localStorage.getItem("allowPaid") !== "false",
  );
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h2>Settings</h2>
        <label className="label">Account</label>
        <Account cloud={cloud} />
        <label className="label">Google Places API key</label>
        <input
          className="input"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder="AIza…"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
        />
        <p className="hint">
          {cloud.user
            ? "Synced to your account."
            : "Stored only on this device."}
        </p>
        <label className="toggle">
          <input
            type="checkbox"
            checked={showPhotos}
            onChange={(e) => setShowPhotos(e.target.checked)}
          />
          Load photos automatically (off: tap a card to load its photos)
        </label>
        <label className="label">Directions open in</label>
        <select className="input" value={mapsApp} onChange={(e) => setMapsApp(e.target.value as MapsApp)}>
          <option value="ask">Ask each time</option>
          <option value="apple">Apple Maps</option>
          <option value="google">Google Maps</option>
        </select>
        <label className="label">Google usage this month</label>
        <div className="usage">
          {(Object.keys(LABEL) as UsageKind[]).map((k) => (
            <div key={k} className="usage-row">
              <span>{LABEL[k]}</span>
              <span className={usage[k] >= FREE[k] ? "error" : ""}>
                {usage[k].toLocaleString()} / {FREE[k].toLocaleString()}
              </span>
              <div className="usage-bar">
                <i
                  style={{
                    width: `${Math.min(100, (usage[k] / FREE[k]) * 100)}%`,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
        <div className="cost">
          <strong>≈ ${estimateCost(usage).toFixed(2)}</strong> of trial credit
          used this month
        </div>
        <p className="hint">
          The second number is Google's free monthly allowance; past it, Google
          bills your account (or draws on trial credit).{" "}
          {cloud.user
            ? "Counted across all your signed-in devices."
            : "Counted on this device."}{" "}
          Resets on the 1st. The dollar figure is the app's estimate from its
          own count; your real balance is on{" "}
          <a
            href="https://console.cloud.google.com/billing"
            target="_blank"
            rel="noreferrer"
          >
            Google Cloud Billing
          </a>{" "}
          under Credits.
        </p>
        <label className="toggle">
          <input
            type="checkbox"
            checked={!allowPaid}
            onChange={(e) => {
              setAllowPaid(!e.target.checked);
              localStorage.setItem("allowPaid", String(!e.target.checked));
            }}
          />
          Stop just before the free allowance runs out
        </label>
        <div className="row">
          <button
            className="btn primary"
            onClick={() => {
              setApiKey(key.trim());
              onClose();
            }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
