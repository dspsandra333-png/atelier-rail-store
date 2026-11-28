"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { GarmentPreview } from "@/components/garment-preview";
import { useStore } from "@/components/store-context";
import { mockProductRepo, validateImageMagicBytes } from "@/lib/data/mock-repos";
import type { Product } from "@/types/store";

type TryOnMode = "photo" | "camera";
type JobStatus = "idle" | "queued" | "processing" | "done" | "cancelled" | "failed";

export function TryOnStudio() {
  const searchParams = useSearchParams();
  const requestedSlug = searchParams.get("product") ?? "";
  const { products: storeProducts, supabaseLive } = useStore();

  const [mockProducts, setMockProducts] = React.useState<Product[]>([]);
  const products = React.useMemo(
    () => (supabaseLive ? storeProducts.filter((p) => p.status === "published" && p.category !== "jeans") : mockProducts),
    [mockProducts, storeProducts, supabaseLive],
  );
  const [selectedSlug, setSelectedSlug] = React.useState(requestedSlug);
  const [mode, setMode] = React.useState<TryOnMode>("photo");

  // Consent & adult gate (mandatory)
  const [consentGiven, setConsentGiven] = React.useState(false);
  const [adultConfirmed, setAdultConfirmed] = React.useState(false);

  // Mode A & C: Photo upload + async job lifecycle
  const [buyerPhotoUrl, setBuyerPhotoUrl] = React.useState<string | null>(null);
  const [photoError, setPhotoError] = React.useState<string | null>(null);
  const [jobStatus, setJobStatus] = React.useState<JobStatus>("idle");
  const [jobProgress, setJobProgress] = React.useState(0);
  const [dailyJobsUsed, setDailyJobsUsed] = React.useState(0);
  const DAILY_DEMO_LIMIT = 5;

  // Overlay tuning (smooth alignment on shoulder/hip anchors)
  const [scalePct, setScalePct] = React.useState(56);
  const [offsetY, setOffsetY] = React.useState(22);

  // Mode B: Live Camera (on-device only)
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = React.useState(false);
  const [cameraError, setCameraError] = React.useState<string | null>(null);
  const [facingMode, setFacingMode] = React.useState<"user" | "environment">("user");
  const [mirrored, setMirrored] = React.useState(true);

  const environmentWarning = React.useSyncExternalStore<string | null>(
    () => () => {},
    () => {
      const isSecure =
        window.location.protocol === "https:" ||
        window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1";
      const ua = navigator.userAgent || "";
      const isInApp = /Instagram|FBAN|FBAV|WhatsApp/i.test(ua);
      if (!isSecure) {
        return "Camera access requires HTTPS. Normal shopping remains fully usable.";
      }
      if (isInApp) {
        return "In-app browsers (Instagram/WhatsApp) may block camera access. Open in Chrome or Safari if camera fails.";
      }
      return null;
    },
    () => null,
  );

  React.useEffect(() => {
    if (supabaseLive) {
      return;
    }
    let active = true;
    void mockProductRepo.list().then((all) => {
      if (!active) return;
      const tops = all.filter((p) => p.category !== "jeans");
      setMockProducts(tops);
      if (!selectedSlug && tops[0]) {
        setSelectedSlug(tops[0].slug);
      }
    });
    return () => {
      active = false;
    };
  }, [selectedSlug, supabaseLive]);

  const stopCamera = React.useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  // Stop camera tracks on route unmount and tab hide
  React.useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) stopCamera();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stopCamera();
    };
  }, [stopCamera]);

  // Async job timer cleanup
  const jobTimerRef = React.useRef<number | null>(null);
  React.useEffect(() => {
    return () => {
      if (jobTimerRef.current) window.clearInterval(jobTimerRef.current);
      if (buyerPhotoUrl) URL.revokeObjectURL(buyerPhotoUrl);
    };
  }, [buyerPhotoUrl]);

  const selectedProduct = products.find((p) => p.slug === selectedSlug) ?? products[0];
  const canProceed = consentGiven && adultConfirmed;

  const startCamera = async (nextFacing: "user" | "environment" = facingMode) => {
    setCameraError(null);
    if (!canProceed) {
      setCameraError("Please confirm age (18+) and consent before starting the camera.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera API is unavailable on this browser or device.");
      return;
    }
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing, width: { ideal: 720 }, height: { ideal: 960 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setFacingMode(nextFacing);
      setMirrored(nextFacing === "user");
      setCameraActive(true);
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError") {
        setCameraError("Camera permission was denied. You can still browse or use photo preview.");
      } else if (name === "NotFoundError") {
        setCameraError("No camera found on this device.");
      } else if (name === "NotReadableError") {
        setCameraError("Camera is currently busy in another app.");
      } else {
        setCameraError("Could not start live camera. Normal shopping remains unaffected.");
      }
    }
  };

  const handlePhotoSelect = async (file: File | undefined) => {
    if (!file) return;
    setPhotoError(null);
    if (!canProceed) {
      setPhotoError("Confirm age (18+) and consent before uploading a photo.");
      return;
    }
    const magic = await validateImageMagicBytes(file);
    if (!magic.ok) {
      setPhotoError(magic.reason ?? "Unsupported photo format.");
      return;
    }
    if (buyerPhotoUrl) URL.revokeObjectURL(buyerPhotoUrl);
    setBuyerPhotoUrl(URL.createObjectURL(file));
    setJobStatus("idle");
    setJobProgress(0);
  };

  const runDemoTryOnJob = () => {
    if (!canProceed || !buyerPhotoUrl) return;
    if (dailyJobsUsed >= DAILY_DEMO_LIMIT) {
      setPhotoError(`Daily demo cap reached (${DAILY_DEMO_LIMIT} previews/day) to protect compute budget.`);
      return;
    }
    if (jobTimerRef.current) window.clearInterval(jobTimerRef.current);
    setPhotoError(null);
    setJobStatus("queued");
    setJobProgress(15);
    setDailyJobsUsed((c) => c + 1);

    let progress = 15;
    jobTimerRef.current = window.setInterval(() => {
      progress += 25;
      if (progress >= 100) {
        if (jobTimerRef.current) window.clearInterval(jobTimerRef.current);
        jobTimerRef.current = null;
        setJobProgress(100);
        setJobStatus("done");
      } else {
        setJobStatus("processing");
        setJobProgress(progress);
      }
    }, 350);
  };

  const cancelJob = () => {
    if (jobTimerRef.current) window.clearInterval(jobTimerRef.current);
    jobTimerRef.current = null;
    setJobStatus("cancelled");
    setJobProgress(0);
  };

  const deleteBuyerPhoto = () => {
    cancelJob();
    if (buyerPhotoUrl) URL.revokeObjectURL(buyerPhotoUrl);
    setBuyerPhotoUrl(null);
    setJobStatus("idle");
  };

  return (
    <section className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="flex flex-col items-center gap-2 text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
          Virtual Try-On · Tops First · DEMO MODE
        </p>
        <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">Virtual Fitting Room</h1>
        <p className="max-w-[56ch] text-sm text-muted-foreground">
          Preview tops using photo upload or on-device live camera.{" "}
          <strong className="text-foreground">Preview only; real fit and colour may differ.</strong>
        </p>
      </header>

      {environmentWarning && (
        <div className="mx-auto mt-6 flex max-w-3xl items-center gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
          <AlertTriangle className="size-4 shrink-0 text-foreground" aria-hidden="true" />
          <span>{environmentWarning}</span>
        </div>
      )}

      {/* Privacy & Adult Consent Gate */}
      <div className="mx-auto mt-8 max-w-3xl space-y-3 rounded-3xl border border-border bg-card p-6 text-xs">
        <div className="flex items-center gap-2 font-medium text-foreground">
          <ShieldCheck className="size-4" aria-hidden="true" />
          <span>Privacy &amp; Consent Before Processing</span>
        </div>
        <p className="text-muted-foreground">
          Live camera video never leaves your device. Photos are never stored by default, never used for AI training or marketing, and no face recognition runs.
        </p>
        <label className="flex items-start gap-2.5 pt-1">
          <input
            type="checkbox"
            checked={adultConfirmed}
            onChange={(e) => setAdultConfirmed(e.target.checked)}
            className="mt-0.5"
          />
          <span>I confirm I am 18 years or older (adults-only photo try-on policy).</span>
        </label>
        <label className="flex items-start gap-2.5">
          <input
            type="checkbox"
            checked={consentGiven}
            onChange={(e) => setConsentGiven(e.target.checked)}
            className="mt-0.5"
          />
          <span>
            I consent to temporary garment overlay processing for preview only and understand I can delete my photo anytime.
          </span>
        </label>
      </div>

      {/* Mode Tabs & Garment Selector */}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div role="tablist" aria-label="Try-on mode" className="flex gap-6">
          {(
            [
              { id: "photo", label: "Mode A/C · Photo Preview" },
              { id: "camera", label: "Mode B · Live Camera" },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={mode === m.id}
              onClick={() => {
                if (m.id === "photo") stopCamera();
                setMode(m.id);
              }}
              className={`relative pb-2 text-xs font-medium uppercase tracking-[0.18em] ${
                mode === m.id ? "text-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {m.label}
              <span
                aria-hidden="true"
                className={`absolute inset-x-0 bottom-0 h-px origin-left bg-foreground transition-transform duration-300 ${
                  mode === m.id ? "scale-x-100" : "scale-x-0"
                }`}
              />
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2 text-xs">
          <span className="text-muted-foreground">Garment (Tops):</span>
          <select
            value={selectedProduct?.slug ?? ""}
            onChange={(e) => setSelectedSlug(e.target.value)}
            className="h-9 rounded-full border border-border bg-card px-4 text-xs"
          >
            {products.map((p) => (
              <option key={p.id} value={p.slug}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Try-on Workspace */}
      <div className="mt-8 grid gap-8 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="relative flex aspect-[3/4] items-center justify-center overflow-hidden rounded-3xl border border-border bg-card">
          {mode === "camera" ? (
            <>
              <video
                ref={videoRef}
                playsInline
                muted
                className={`size-full object-cover ${mirrored ? "-scale-x-100" : ""} ${
                  cameraActive ? "block" : "hidden"
                }`}
              />
              {!cameraActive && (
                <div className="flex flex-col items-center gap-3 p-8 text-center">
                  <Camera className="size-8 text-muted-foreground" aria-hidden="true" />
                  <p className="text-sm font-medium">Camera starts only when you tap below</p>
                  <p className="max-w-[36ch] text-xs text-muted-foreground">
                    Stand in even lighting with shoulders visible. Video stays strictly on your device.
                  </p>
                  <button
                    type="button"
                    disabled={!canProceed}
                    onClick={() => void startCamera("user")}
                    className="mt-2 rounded-full bg-foreground px-5 py-2.5 text-xs font-medium text-background disabled:opacity-40"
                  >
                    Start Live Camera
                  </button>
                </div>
              )}
              {cameraActive && selectedProduct && (
                <div
                  className="pointer-events-none absolute left-1/2 -translate-x-1/2 opacity-85"
                  style={{ top: `${offsetY}%`, width: `${scalePct}%` }}
                >
                  <GarmentPreview product={selectedProduct} className="aspect-[200/310] w-full" />
                </div>
              )}
            </>
          ) : buyerPhotoUrl ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={buyerPhotoUrl}
                alt="Your uploaded preview photo"
                className="size-full object-contain"
              />
              {selectedProduct && (
                <div
                  className="pointer-events-none absolute left-1/2 -translate-x-1/2 opacity-90"
                  style={{ top: `${offsetY}%`, width: `${scalePct}%` }}
                >
                  <GarmentPreview product={selectedProduct} className="aspect-[200/310] w-full" />
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center gap-3 p-8 text-center">
              <Upload className="size-8 text-muted-foreground" aria-hidden="true" />
              <p className="text-sm font-medium">Upload a front-facing upper-body photo</p>
              <p className="max-w-[38ch] text-xs text-muted-foreground">
                Best pose: arms relaxed by your sides, bright lighting, single person in frame. JPG, PNG, WebP, or HEIC.
              </p>
              <label
                className={`mt-2 cursor-pointer rounded-full bg-foreground px-5 py-2.5 text-xs font-medium text-background ${
                  !canProceed ? "pointer-events-none opacity-40" : ""
                }`}
              >
                Choose Photo
                <input
                  type="file"
                  disabled={!canProceed}
                  accept="image/png,image/jpeg,image/webp,image/heic"
                  className="sr-only"
                  onChange={(e) => void handlePhotoSelect(e.target.files?.[0])}
                />
              </label>
            </div>
          )}

          <span className="absolute bottom-3 left-3 rounded-full border border-border bg-background/90 px-3 py-1 text-[10px] font-medium text-foreground">
            Preview only; real fit and colour may differ
          </span>
        </div>

        {/* Controls Panel */}
        <div className="space-y-5 rounded-3xl border border-border bg-card p-6 text-xs">
          <h2 className="text-base font-medium text-foreground">
            {selectedProduct ? selectedProduct.name : "Select a garment"}
          </h2>

          {mode === "camera" ? (
            <div className="space-y-3">
              {cameraError && (
                <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-destructive">
                  {cameraError}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {cameraActive ? (
                  <>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="inline-flex items-center gap-1.5 rounded-full bg-foreground px-4 py-2 font-medium text-background"
                    >
                      <CameraOff className="size-3.5" aria-hidden="true" />
                      Stop Camera
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void startCamera(facingMode === "user" ? "environment" : "user")
                      }
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-4 py-2"
                    >
                      <RefreshCw className="size-3.5" aria-hidden="true" />
                      Flip Camera
                    </button>
                    <button
                      type="button"
                      onClick={() => setMirrored((m) => !m)}
                      className="rounded-full border border-border bg-background px-4 py-2"
                    >
                      {mirrored ? "Mirrored: On" : "Mirrored: Off"}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={!canProceed}
                    onClick={() => void startCamera(facingMode)}
                    className="rounded-full bg-foreground px-5 py-2.5 font-medium text-background disabled:opacity-40"
                  >
                    Enable Live Camera
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {photoError && (
                <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-destructive">
                  {photoError}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!canProceed || !buyerPhotoUrl || jobStatus === "processing"}
                  onClick={runDemoTryOnJob}
                  className="rounded-full bg-foreground px-5 py-2 font-medium text-background disabled:opacity-40"
                >
                  {jobStatus === "done" ? "Retry Demo Preview" : "Run Demo Photo Preview"}
                </button>
                {(jobStatus === "queued" || jobStatus === "processing") && (
                  <button
                    type="button"
                    onClick={cancelJob}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-4 py-2"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                    Cancel
                  </button>
                )}
                {buyerPhotoUrl && (
                  <button
                    type="button"
                    onClick={deleteBuyerPhoto}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-4 py-2 text-muted-foreground hover:text-foreground"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                    Delete Photo
                  </button>
                )}
              </div>
              {jobStatus !== "idle" && (
                <p className="text-muted-foreground" aria-live="polite">
                  Job status: <strong className="text-foreground">{jobStatus}</strong> ({jobProgress}%) · Daily cap {dailyJobsUsed}/{DAILY_DEMO_LIMIT}
                </p>
              )}
              <p className="text-muted-foreground">
                Note: Commercially licensed server-side AI try-on requires an approved commercial API/model key before launch (CC BY-NC-SA weights are excluded).
              </p>
            </div>
          )}

          {/* Alignment adjustments */}
          <div className="space-y-3 border-t border-border pt-4">
            <p className="font-medium uppercase tracking-[0.18em] text-muted-foreground">
              Shoulder &amp; Torso Alignment
            </p>
            <label className="flex flex-col gap-1">
              <span>Overlay Scale ({scalePct}%)</span>
              <input
                type="range"
                min={35}
                max={80}
                value={scalePct}
                onChange={(e) => setScalePct(Number(e.target.value))}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span>Vertical Shoulder Offset ({offsetY}%)</span>
              <input
                type="range"
                min={5}
                max={45}
                value={offsetY}
                onChange={(e) => setOffsetY(Number(e.target.value))}
              />
            </label>
          </div>

          {selectedProduct && (
            <div className="border-t border-border pt-4">
              <Link
                href={`/product/${selectedProduct.slug}`}
                className="inline-flex rounded-full border border-border bg-background px-4 py-2 font-medium hover:bg-muted"
              >
                Back to {selectedProduct.name}
              </Link>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

