"use client";
import { useRef, useState } from "react";
import { previewSound, stopAlarm, unlockAudio } from "@/lib/alerts";
import {
  addCustomSound,
  BUILTIN_TONES,
  deleteCustomSound,
  isCustom,
  renameCustomSound,
  soundName,
  useCustomSounds,
  type CustomSound,
} from "@/lib/sounds";
import type { EventKind } from "@/lib/types";
import { Icon } from "./ui";

/** "Add from my phone": opens the phone's music / files picker */
function useAddSound(onAdded: (s: CustomSound) => void) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = (
    <input
      ref={ref}
      type="file"
      accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus,.flac"
      className="hidden"
      onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (!f) return;
        setBusy(true);
        setError("");
        try {
          onAdded(await addCustomSound(f));
        } catch (err) {
          setError(err instanceof Error ? err.message : "Couldn't add that sound.");
        } finally {
          setBusy(false);
        }
      }}
    />
  );
  const open = () => {
    unlockAudio();
    ref.current?.click();
  };
  return { input, open, busy, error };
}

function PlayButton({ id, kind, playing, setPlaying }: {
  id: string;
  kind: EventKind;
  playing: string | null;
  setPlaying: React.Dispatch<React.SetStateAction<string | null>>;
}) {
  const on = playing === id;
  return (
    <button
      type="button"
      className="btn btn-soft h-8 w-8 shrink-0 p-0"
      aria-label={on ? "Stop" : `Play ${id}`}
      title={on ? "Stop" : "Listen"}
      onClick={(e) => {
        e.stopPropagation();
        if (on) {
          stopAlarm();
          setPlaying(null);
        } else {
          previewSound(id, kind);
          setPlaying(id);
          setTimeout(() => setPlaying((p) => (p === id ? null : p)), isCustom(id) ? 15_000 : 4_000);
        }
      }}
    >
      <Icon name={on ? "stop" : "play"} className="h-3.5 w-3.5" />
    </button>
  );
}

/** Full list (Settings): built-in alarms, your own sounds, and "Add from my phone" */
export function SoundList({
  value,
  onChange,
  kind = "start",
}: {
  value: string;
  onChange: (id: string) => void;
  kind?: EventKind;
}) {
  const custom = useCustomSounds();
  const [playing, setPlaying] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const add = useAddSound((s) => onChange(s.id));
  const missing = isCustom(value) && !custom.some((c) => c.id === value);

  const row = (id: string, name: string, extra?: React.ReactNode) => {
    const selected = value === id;
    return (
      <li
        key={id}
        className={`flex items-center gap-2 rounded-xl px-2 py-1.5 transition ${
          selected ? "bg-sky-100 ring-2 ring-sky-500" : "hover:bg-sky-50"
        }`}
      >
        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm text-black">
          <input
            type="radio"
            className="h-4 w-4 shrink-0 accent-sky-500"
            checked={selected}
            onChange={() => onChange(id)}
          />
          {renaming === id ? (
            <input
              className="input py-1"
              autoFocus
              defaultValue={name}
              onClick={(e) => e.preventDefault()}
              onBlur={(e) => {
                void renameCustomSound(id, e.target.value);
                setRenaming(null);
              }}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            />
          ) : (
            <span className="truncate">{name}</span>
          )}
        </label>
        {extra}
        <PlayButton id={id} kind={kind} playing={playing} setPlaying={setPlaying} />
      </li>
    );
  };

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-black/60">Built-in sounds</p>
      <ul className="space-y-1">{Object.entries(BUILTIN_TONES).map(([id, t]) => row(id, t.name))}</ul>

      <p className="pt-2 text-xs font-semibold text-black/60">My sounds</p>
      {custom.length === 0 ? (
        <p className="rounded-xl bg-sky-50 px-3 py-2 text-xs text-black/60">
          No songs yet. Add a song or ringtone from your phone and it will appear here.
        </p>
      ) : (
        <ul className="space-y-1">
          {custom.map((c) =>
            row(
              c.id,
              c.name,
              <>
                <button
                  type="button"
                  className="btn btn-ghost h-8 w-8 shrink-0 p-0"
                  title="Rename"
                  aria-label={`Rename ${c.name}`}
                  onClick={() => setRenaming(c.id)}
                >
                  <Icon name="edit" className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost h-8 w-8 shrink-0 p-0 text-red-600"
                  title="Remove"
                  aria-label={`Remove ${c.name}`}
                  onClick={async () => {
                    if (!confirm(`Remove “${c.name}” from your sounds?`)) return;
                    await deleteCustomSound(c.id);
                    if (value === c.id) onChange("builtin:skyplan");
                  }}
                >
                  <Icon name="trash" className="h-3.5 w-3.5" />
                </button>
              </>,
            ),
          )}
        </ul>
      )}
      {missing && (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
          The song you chose isn&apos;t on this device (it was added on another phone or browser). The SkyPlan
          alarm will ring instead until you add it here too.
        </p>
      )}

      {add.input}
      <button type="button" className="btn btn-primary w-full" onClick={add.open} disabled={add.busy}>
        <Icon name="music" /> {add.busy ? "Adding…" : "Add a song from my phone"}
      </button>
      {add.error && <p className="text-xs text-red-700">{add.error}</p>}
    </div>
  );
}

/** Compact dropdown (plan editor) */
export function SoundSelect({
  id,
  value,
  onChange,
  defaultLabel,
}: {
  id?: string;
  value: string;
  onChange: (id: string) => void;
  /** shown as the first option, value "" */
  defaultLabel?: string;
}) {
  const custom = useCustomSounds();
  const [playing, setPlaying] = useState<string | null>(null);
  const add = useAddSound((s) => onChange(s.id));
  const missing = isCustom(value) && !custom.some((c) => c.id === value);

  return (
    <div className="space-y-1.5">
      <div className="flex gap-2">
        <select
          id={id}
          className="input"
          value={value}
          onChange={(e) => {
            if (e.target.value === "__add") return add.open();
            onChange(e.target.value);
          }}
        >
          {defaultLabel !== undefined && <option value="">{defaultLabel}</option>}
          <optgroup label="Built-in sounds">
            {Object.entries(BUILTIN_TONES).map(([k, t]) => (
              <option key={k} value={k}>
                {t.name}
              </option>
            ))}
          </optgroup>
          {(custom.length > 0 || missing) && (
            <optgroup label="My sounds">
              {custom.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              {missing && <option value={value}>{soundName(value, custom)}</option>}
            </optgroup>
          )}
          <option value="__add">＋ Add a song from my phone…</option>
        </select>
        {value && <PlayButton id={value} kind="start" playing={playing} setPlaying={setPlaying} />}
      </div>
      {add.input}
      {add.busy && <p className="text-xs text-black/60">Adding your song…</p>}
      {add.error && <p className="text-xs text-red-700">{add.error}</p>}
    </div>
  );
}
