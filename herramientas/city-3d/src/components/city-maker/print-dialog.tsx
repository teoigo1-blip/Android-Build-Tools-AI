"use client";

import { Check, Download, Printer, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Area } from "@/lib/city-maker/area";
import { BASE_MM, PRINT_WIDTHS, type PrintInput } from "@/lib/city-maker/print";
import { preparePrint, PREVIEW_HEIGHT, PREVIEW_WIDTH, type PrintResult } from "@/lib/city-maker/print-preview";
import { download, fileName } from "./share";

export default function PrintDialog({ input, area, onClose }: { input: PrintInput; area: Area; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(120);
  const [result, setResult] = useState<PrintResult>();
  const [failed, setFailed] = useState(false);

  useEffect(() => dialog.current?.showModal(), []);
  useEffect(() => {
    let worker: Worker | undefined;
    let active = true;
    const show = (part: PrintResult) => {
      if (!active) return;
      worker?.terminate();
      const ctx = canvas.current?.getContext("2d");
      if (ctx) ctx.putImageData(new ImageData(part.pixels, PREVIEW_WIDTH, PREVIEW_HEIGHT), 0, 0);
      setResult(part);
    };
    const fallback = () => {
      if (!active) return;
      worker?.terminate();
      try {
        show(preparePrint(input, width));
      } catch {
        setFailed(true);
      }
    };
    try {
      worker = new Worker(new URL("../../lib/city-maker/print.worker.ts", import.meta.url));
      worker.onmessage = ({ data }: MessageEvent<PrintResult>) => show(data);
      worker.onerror = worker.onmessageerror = fallback;
      worker.postMessage({ input, width });
    } catch {
      fallback();
    }
    return () => {
      active = false;
      worker?.terminate();
    };
  }, [input, width]);

  const save = () => {
    if (!result) return;
    download(new Blob([result.file], { type: "model/stl" }), `${fileName(area)}-${width}mm.stl`);
  };
  return (
    <dialog ref={dialog} className="maker-print" aria-labelledby="print-title" onClose={onClose}>
      <header>
        <h2 id="print-title"><Printer size={19} aria-hidden /> 3D print</h2>
        <button type="button" onClick={() => dialog.current?.close()} aria-label="Close print preview"><X size={20} /></button>
      </header>
      <div className="print-preview">
        <canvas width={PREVIEW_WIDTH} height={PREVIEW_HEIGHT} ref={canvas} hidden={!result} aria-label={`Solid relief of ${area.name}`} />
        {!result && <p role="status">{failed ? "Could not build this model. Try a smaller size." : "Building the relief…"}</p>}
      </div>
      <div className="print-settings">
        <h3>{area.name}</h3>
        <p aria-live="polite">{width} × {width} × {result ? result.height.toFixed(1) : "…"} mm · Scale 1:{Math.round(1000 * input.size / width).toLocaleString("en-US")}</p>
        <div role="group" aria-label="Print width">
          {PRINT_WIDTHS.map((mm) => (
            <button type="button" key={mm} aria-pressed={width === mm} onClick={() => {
              if (mm === width) return;
              setResult(undefined);
              setFailed(false);
              setWidth(mm);
            }}>
              {mm === width && <Check size={16} aria-hidden />}{mm} mm
            </button>
          ))}
        </div>
        <p>One solid relief on a {BASE_MM} mm base. Arches and bridges are filled underneath. Check fine details in your slicer.</p>
        <button type="button" className="print-save" onClick={save} disabled={!result}>
          <Download size={18} aria-hidden /> Download STL{result && ` · ${(result.file.byteLength / 1e6).toFixed(1)} MB`}
        </button>
        <small>{input.credit}</small>
      </div>
    </dialog>
  );
}
