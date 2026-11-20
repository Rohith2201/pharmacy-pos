"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { playScanBeep } from "@/lib/sound";

type BarcodeDetectorLike = {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
};
type BarcodeDetectorConstructor = new (options?: {
  formats?: string[];
}) => BarcodeDetectorLike;
type BarcodeWindow = Window & { BarcodeDetector?: BarcodeDetectorConstructor };

export function BarcodeScanner({
  onDetected,
}: {
  onDetected: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let frameId = 0;
    async function start() {
      const Detector = (window as BarcodeWindow).BarcodeDetector;
      if (!Detector) {
        setError("Camera barcode scanning is not supported in this browser.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (cancelled || !videoRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        const detector = new Detector({
          formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128"],
        });
        const scan = async () => {
          if (cancelled || !videoRef.current) return;
          try {
            const result = await detector.detect(videoRef.current);
            const value = result[0]?.rawValue?.trim();
            if (value) {
              playScanBeep();
              onDetected(value);
              setOpen(false);
              return;
            }
          } catch {
            setError("Unable to read the barcode. Keep it inside the frame.");
          }
          frameId = requestAnimationFrame(() => void scan());
        };
        frameId = requestAnimationFrame(() => void scan());
      } catch {
        setError("Camera permission was denied or unavailable.");
      }
    }
    setError("");
    void start();
    return () => {
      cancelled = true;
      cancelAnimationFrame(frameId);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, [onDetected, open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border text-blue-600 hover:bg-blue-50 dark:border-slate-700 dark:hover:bg-slate-800"
        aria-label="Scan barcode with camera"
        title="Scan barcode with camera"
      >
        <Camera size={18} />
      </button>
      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/70 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-4 shadow-2xl dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="font-semibold">Scan product barcode</h2>
                <p className="text-xs text-slate-500">
                  Center the barcode in the camera
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close scanner"
              >
                <X size={18} />
              </button>
            </div>
            <video
              ref={videoRef}
              className="aspect-video w-full rounded-xl bg-black object-cover"
              muted
              playsInline
            />
            {error && (
              <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {error}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
