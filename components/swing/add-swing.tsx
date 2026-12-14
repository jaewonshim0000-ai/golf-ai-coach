"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Camera, Loader2, Plus, Upload, X } from "lucide-react";
import { createSwingSessionAction } from "@/app/actions";
import { IDLE } from "@/lib/action-state";
import { putClip, deleteClip } from "@/lib/video-store";
import { browserClient } from "@/lib/db/supabase";
import { validateVideo, VIDEO_ACCEPT } from "@/lib/video-upload";
import { CLUBS, CLUB_LABELS, type Club } from "@/types/golf";
import { Button, Field, Select } from "@/components/ui/primitives";
import { canRecordInApp, FilmingGuide, SwingCamera } from "@/components/swing/swing-camera";
import { PlanMessage, storeApp, useUpgrade } from "@/components/billing/plan";
import { limitMessage, NEXT_PLAN, type Plan } from "@/lib/billing/plans";

/**
 * Camera view and slow-motion speed are detected when the swing is reviewed.
 * `left` is this month's remaining swing analyses (null: no cap); at zero the
 * dialog explains the limit before anything is uploaded. `bag` limits the
 * clubs to what the player carries; without it every club is offered.
 */
export function AddSwing({ reference = false, left = null, plan = "premium", bag }: { reference?: boolean; left?: number | null; plan?: Plan; bag?: Club[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  /** Recorded in the app (at this frame rate) rather than uploaded. */
  const [recorded, setRecorded] = useState<{ fps: number | null } | null>(null);
  const [filming, setFilming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const upgrade = useUpgrade();
  const carried = CLUBS.filter((option) => bag?.includes(option));
  const clubs = carried.length > 0 ? carried : CLUBS;

  /** A Free player with no analyses left is offered Premium rather than a form that cannot save; the store apps, which may not sell, say why instead. */
  const start = () => {
    const next = NEXT_PLAN[plan];
    if (left === 0 && next && !storeApp()) upgrade({ title: "No swing analyses left", message: limitMessage(plan, "swing"), plan: next });
    else setOpen(true);
  };

  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
    else if (!open && dialog.current?.open) dialog.current.close();
  }, [open]);

  // A look at the chosen clip before it uploads.
  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function chooseFile(next: File | null, fromCamera: { fps: number | null } | null = null) {
    setFile(next);
    setRecorded(next ? fromCamera : null);
    setError(next ? validateVideo(next) : null);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const validation = file ? validateVideo(file) : "Choose or record a video first.";
    if (validation || !file) { setError(validation); return; }
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    const sb = browserClient();
    let storedPath: string | null = null;
    let localId: string | null = null;
    let saved = false;
    try {
      if (sb) {
        const { data: auth, error: authError } = await sb.auth.getUser();
        if (authError || !auth.user) throw new Error("Sign in again before uploading your swing.");
        const extension = file.name.split(".").pop()?.toLowerCase() || "mp4";
        storedPath = `${auth.user.id}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await sb.storage.from("swing-videos").upload(storedPath, file, { contentType: file.type, upsert: false });
        if (uploadError) throw new Error(`Upload failed: ${uploadError.message}`);
        data.set("video_url", `supabase://swing-videos/${storedPath}`);
      } else {
        localId = crypto.randomUUID();
        await putClip({ id: localId, blob: file, start: 0, end: 0 });
        data.set("video_url", `local://clip/${localId}`);
      }
      const result = await createSwingSessionAction(IDLE, data);
      if (!result.ok || !result.id) throw new Error(result.message || "Could not save the swing. Try again.");
      saved = true;
      setOpen(false);
      setFile(null);
      setRecorded(null);
      router.push(`/swing/${result.id}${reference ? "?reference=new" : ""}`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save your video. Please try again.");
      if (!saved && storedPath && sb) await sb.storage.from("swing-videos").remove([storedPath]);
      if (!saved && localId) await deleteClip(localId).catch(() => undefined);
    } finally { setPending(false); }
  }

  return <>
    <Button type="button" size="sm" onClick={start}><Plus className="h-4 w-4" /> {reference ? "Add reference" : "Add video"}</Button>
    <dialog ref={dialog} aria-labelledby="new-swing-title" onClose={() => setOpen(false)} onCancel={(event) => { if (pending) event.preventDefault(); }}
      className="m-0 mt-auto max-h-[86svh] w-full max-w-none overflow-y-auto rounded-t-[22px] border border-border bg-surface p-0 text-fg shadow-[var(--shadow-card)] backdrop:bg-[rgb(9_14_10_/_0.5)] sm:m-auto sm:max-w-[460px] sm:rounded-[22px]">
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <h2 id="new-swing-title" className="font-semibold">{reference ? "Add a reference recording" : "New swing"}</h2>
        <Button type="button" variant="ghost" size="icon" disabled={pending} onClick={() => setOpen(false)} aria-label="Close"><X className="h-4 w-4" /></Button>
      </div>
      {left === 0 ? (
        <div className="space-y-4 p-5">
          <p className="text-sm leading-relaxed"><PlanMessage text={limitMessage(plan, "swing")} /></p>
        </div>
      ) : (
      <form onSubmit={save} className="space-y-4 p-5">
        <input type="hidden" name="shot_type" value="full swing" />
        <input type="hidden" name="swing_pattern" value="unknown" />
        {/* Replaced by the detected view when the swing is reviewed. */}
        <input type="hidden" name="camera_angle" value="face_on" />
        <Field label="Club"><Select name="club" defaultValue={clubs.includes("7_iron") ? "7_iron" : clubs[0]} disabled={pending}>{clubs.map((club) => <option key={club} value={club}>{CLUB_LABELS[club]}</option>)}</Select></Field>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant={file ? "secondary" : "primary"} disabled={pending} onClick={() => canRecordInApp() ? setFilming(true) : camera.current?.click()}><Camera className="h-4 w-4" /> Record in slow motion</Button>
          <Button type="button" variant="secondary" disabled={pending} onClick={() => upload.current?.click()}><Upload className="h-4 w-4" /> Upload a video</Button>
        </div>
        <input ref={upload} aria-label="Upload swing video" type="file" accept={VIDEO_ACCEPT} hidden onChange={(event) => chooseFile(event.target.files?.[0] ?? null)} />
        {/* Where the browser cannot record, the phone's own camera app does. Its speed is detected like an upload. */}
        <input ref={camera} aria-label="Record swing video" type="file" accept="video/*" capture="environment" hidden onChange={(event) => chooseFile(event.target.files?.[0] ?? null)} />
        {file ? <p className="break-words text-sm">{recorded ? `Recorded in the app${recorded.fps ? ` at ${recorded.fps} fps` : ""}` : file.name} · {(file.size / 1024 / 1024).toFixed(1)} MB</p> : null}
        {preview ? (
          <div className="space-y-1">
            <video src={preview} controls muted playsInline preload="metadata" className="max-h-56 w-full rounded-xl bg-black" aria-label="Preview of the chosen clip" />
            <p className="text-xs text-fg-muted">You can trim it to the swing on the review screen.</p>
          </div>
        ) : null}
        {left !== null ? <p className="text-xs font-medium">{left} swing {left === 1 ? "analysis" : "analyses"} left this month.</p> : null}
        <p className="text-xs text-fg-muted">Normal or slow-motion video both work. MP4, MOV, or WebM, up to 50 MB. {browserClient() ? "Saved privately to your account." : "Demo clips are saved on this device only."} Camera view, slow-motion speed and swing timing are detected automatically after saving.</p>
        {error ? <p role="alert" className="rounded-lg bg-bad-soft p-3 text-sm text-bad">{error}</p> : null}
        <Button type="submit" disabled={pending || !file}>{pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}{pending ? "Uploading and saving…" : "Save and review"}</Button>
        <FilmingGuide />
      </form>
      )}
    </dialog>
    <SwingCamera open={filming} onClose={() => setFilming(false)} onUse={(next, fps) => chooseFile(next, { fps })} />
  </>;
}
