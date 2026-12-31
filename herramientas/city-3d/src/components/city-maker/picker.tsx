"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { X } from "lucide-react";
import type { Map as LibreMap } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { worldSide, type Area } from "@/lib/city-maker/area";

/** A map with a fixed square in the middle: move the map until the square is on the right place. */
export function Picker({ area, onPick, onClose }: {
  area: Area;
  onPick: (at: { lat: number; lon: number }) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const square = useRef<HTMLDivElement>(null);
  const map = useRef<LibreMap>(undefined);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  // Only where the map opens: moving it does not change the area until it is confirmed.
  const [start] = useState(area);

  useEffect(() => {
    dialog.current?.showModal();
    let gone = false;
    import("maplibre-gl")
      .then((lib) => {
        if (gone || !holder.current) return;
        // The bundler moves the library away from its worker, which it looks for at its side.
        lib.setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);
        const view = new lib.Map({
          container: holder.current,
          style: "https://tiles.openfreemap.org/styles/liberty",
          center: [start.lon, start.lat],
          zoom: 13.6,
          maxZoom: 17,
          pitchWithRotate: false,
          dragRotate: false,
          renderWorldCopies: true,
        });
        view.touchZoomRotate.disableRotation();
        const measure = () => {
          const metres = worldSide(view.getCenter().lat) / (512 * 2 ** view.getZoom());
          square.current?.style.setProperty("--side", `${Math.max(8, start.size / metres)}px`);
        };
        view.on("move", measure);
        view.on("resize", measure);
        measure();
        map.current = view;
        view.on("style.load", () => setState("ready"));
        // Without its style there is no map. A tile missing later is no reason to give up.
        view.on("error", () => setState((now) => (now === "ready" ? now : "failed")));
      })
      .catch(() => setState("failed"));
    return () => {
      gone = true;
      map.current?.remove();
      map.current = undefined;
    };
  }, [start]);

  return (
    <dialog ref={dialog} className="maker-picker" aria-label="Choose an area on the map" onClose={onClose}>
      <div className="maker-map" ref={holder} />
      <div className="maker-square" ref={square} aria-hidden />
      <button type="button" className="maker-close" onClick={() => dialog.current?.close()} aria-label="Close the map">
        <X size={20} />
      </button>
      <footer>
        <p>{state === "failed" ? "The map did not load. Close this and try again." : "Move the map to put your area in the square."}</p>
        <button
          type="button"
          className="maker-primary"
          disabled={state !== "ready"}
          onClick={() => {
            const at = map.current?.getCenter().wrap();
            if (at) onPick({ lat: at.lat, lon: at.lng });
          }}
        >
          Build this area
        </button>
      </footer>
    </dialog>
  );
}
