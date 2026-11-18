"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { createWorker } from "tesseract.js";

type ProductLabelScan = {
  batch?: string;
  manufacturingDate?: string;
  expiryDate?: string;
};

function monthDate(value: string, endOfMonth = false) {
  const [month, year] = value.split("/");
  const monthNumber = Number(month);
  const yearNumber = Number(year);
  if (!monthNumber || !yearNumber || monthNumber > 12) return undefined;
  const fullYear = yearNumber < 100 ? 2000 + yearNumber : yearNumber;
  const day = endOfMonth ? new Date(fullYear, monthNumber, 0).getDate() : 1;
  return `${fullYear}-${String(monthNumber).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseLabel(text: string): ProductLabelScan {
  const normalized = text.replace(/\s+/g, " ").trim();
  const result: ProductLabelScan = {};
  const batchMatch = normalized.match(
    /(?:batch|b\.?\s*no|lot)\s*[:#-]?\s*([A-Z0-9][A-Z0-9/-]*)/i,
  );
  const dates = [
    ...normalized.matchAll(/(0?[1-9]|1[0-2])\s*[/-]\s*(20\d{2}|\d{2})/g),
  ].map((match) => match[0].replace(/\s/g, "").replace("-", "/"));
  const mfgMatch = normalized.match(
    /(?:mfg|mfd|manufactur\w*)[^0-9]*(0?[1-9]|1[0-2])\s*[/-]\s*(20\d{2}|\d{2})/i,
  );
  const expiryMatch = normalized.match(
    /(?:exp|expiry|use before)[^0-9]*(0?[1-9]|1[0-2])\s*[/-]\s*(20\d{2}|\d{2})/i,
  );
  if (batchMatch) result.batch = batchMatch[1];
  if (mfgMatch)
    result.manufacturingDate = monthDate(`${mfgMatch[1]}/${mfgMatch[2]}`);
  if (expiryMatch)
    result.expiryDate = monthDate(`${expiryMatch[1]}/${expiryMatch[2]}`, true);
  if (!result.manufacturingDate && dates[0])
    result.manufacturingDate = monthDate(dates[0]);
  if (!result.expiryDate && dates[1])
    result.expiryDate = monthDate(dates[1], true);
  return result;
}

export function ProductLabelScanner({
  onDetected,
}: {
  onDetected: (result: ProductLabelScan) => void;
}) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    async function scan() {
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
        setStatus("Reading label...");
        const canvas = document.createElement("canvas");
        canvas.width = videoRef.current.videoWidth;
        canvas.height = videoRef.current.videoHeight;
        canvas.getContext("2d")?.drawImage(videoRef.current, 0, 0);
        const worker = await createWorker("eng");
        const { data } = await worker.recognize(canvas);
        await worker.terminate();
        if (cancelled) return;
        const result = parseLabel(data.text);
        if (!result.batch && !result.manufacturingDate && !result.expiryDate) {
          setError(
            "Could not read batch or MFG/EXP dates. Hold the label steady and try again.",
          );
          return;
        }
        onDetected(result);
        setOpen(false);
      } catch {
        setError(
          "Camera permission or OCR failed. Try again with a clearer label.",
        );
      }
    }
    setStatus("Starting camera...");
    setError("");
    void scan();
    return () => {
      cancelled = true;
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
        aria-label="Scan batch and dates with camera"
        title="Scan batch and dates"
      >
        <Camera size={18} />
      </button>
      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/70 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-4 shadow-2xl dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="font-semibold">Scan product label</h2>
                <p className="text-xs text-slate-500">
                  {status || "Hold the label steady"}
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
