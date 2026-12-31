"use client";

import { AnalyticsChoice } from "@/components/analytics";
import { GTM_ID, trackCity } from "@/lib/track";
import { Printer, Video, Play, Square, Box, Check, ChevronUp, DraftingCompass, ImageDown, Info, Link2, Map as MapIcon, MapPin, Moon, RotateCcw, Scan, Share2, Snowflake, Sun, Sunset, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { preconnect, preload } from "react-dom";
import {
  areaQuery, coordinates, LOOKS, NOWHERE, parseArea, sameSquare, SIZES, USUAL, type Area,
} from "@/lib/city-maker/area";
import { terrainTiles } from "@/lib/city-maker/elevation";
import { nameAt } from "@/lib/city-maker/geocode";
import { hasRegistry, REGISTRY } from "@/lib/city-maker/heights";
import { LOOK } from "@/lib/city-maker/looks";
import type { DrawnBase } from "@/lib/city-maker/view";
import { modelFor } from "@/lib/city-maker/model";
import type { CityScene } from "@/lib/city-maker/scene";
import { hasTiles, nearUrl, SOURCE } from "@/lib/city-maker/source";
import type { PrintInput } from "@/lib/city-maker/print";
import { PictureDialog, type Picture } from "./picture";
import { useCinema } from "./cinema";
import { PlaceSearch } from "./search";
import { cardPath } from "@/lib/city-maker/card-url";
import { copy, download, fileName, hasShareSheet, linkTo, onPhone, postText, warmCard } from "./share";

const Picker = dynamic(() => import("./picker").then((m) => m.Picker), { ssr: false });

type Status = "loading" | "ready" | "empty" | "failed" | "undrawn" | "unsupported";
const PrintDialog = dynamic(() => import("./print-dialog"));

/** Radians per press of an arrow key. */
const TURN = 0.12;
const distance = (size: number) => size < 1000 ? `${size} m` : `${size / 1000} km`;
const lightIcons = { snow: Snowflake, day: Sun, sunset: Sunset, night: Moon, blueprint: DraftingCompass };

/** The lettering is painted once, so its font has to be there, with the letters of this name. */
function lettering(name: string) {
  const { fontFamily } = getComputedStyle(document.body);
  return Promise.race([
    document.fonts.load(`700 1em ${fontFamily}`, name).catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, 3000)),
  ]);
}

/** Where the model goes: between the controls and, on phones and tablets, below the cookie banner. */
function roomFor(stage: HTMLElement | null) {
  if (!stage || stage.parentElement?.hasAttribute("data-cinema")) return { top: 0, bottom: 0 };
  const { top, bottom } = stage.getBoundingClientRect();
  const banner = matchMedia("(max-width: 600px), (max-width: 1100px) and (min-height: 501px)").matches && document.querySelector(".consent");
  return { top: Math.max(top, banner ? banner.getBoundingClientRect().bottom : 0), bottom: innerHeight - bottom };
}

/** How long a text is in ems of the big title, more or less. It decides the size of the letters: see projects.css. */
function ems(text: string) {
  let sum = 0;
  for (const c of text) sum += /[ .,'’:;|iIjlíìîïłtfr()-]/.test(c) ? 0.36 : /[MWÆŒ@%]/.test(c) ? 0.98 : /[mw]/.test(c) ? 0.88 : c < "\u1100" ? (/\p{Lu}/u.test(c) ? 0.7 : 0.58) : 1;
  return Math.max(1, sum);
}
const longestWord = (name: string) => Math.max(...name.split(/[\s-]+/).map(ems));

/** `dialog` marks the entry of an open dialog, for the browser's back button to close it. */
function setAddress(area: Area, push: boolean, dialog?: string) {
  history[push ? "pushState" : "replaceState"]({ dialog }, "", `?${areaQuery(area)}`);
}

/** Two labels in the same place, so that a button keeps its size when it starts to work. */
function Label({ text, busy, on }: { text: React.ReactNode; busy: string; on: boolean }) {
  return (
    <span className="maker-label">
      <span aria-hidden={on} data-off={on || undefined}>{text}</span>
      <span aria-hidden={!on} data-off={!on || undefined}>{busy}</span>
    </span>
  );
}

/** `base` is drawn by the server: there is something to look at before the script of the 3D view arrives. */
export function CityMaker({ initial, base }: { initial: Area; base: DrawnBase }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const veil = useRef<HTMLCanvasElement>(null);
  const scene = useRef<CityScene>(undefined);
  const stage = useRef<HTMLDivElement>(null);
  const sizes = useRef<HTMLDivElement>(null);
  const actions = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController>(undefined);
  /** What was last asked for. `area` is the same, a render later. */
  const wanted = useRef(initial);
  /** The city that the scene was given last. */
  const shown = useRef<Area>(undefined);
  const [area, setArea] = useState(initial);
  /** The look that is painted. The page changes its colours together with the model. */
  const [playing, setPlaying] = useState(false);
  const [painted, setPainted] = useState(initial.look);
  /** The 3D view has taken the place of the drawing. */
  const [live, setLive] = useState(false);
  const codeless = useRef(false);
  const [status, setStatus] = useState<Status>("loading");
  const [lost, setLost] = useState(false);
  const [picking, setPicking] = useState(false);
  const [credits, setCredits] = useState(false);
  const info = useRef<HTMLDialogElement>(null);
  const [printing, setPrinting] = useState<PrintInput>();
  const [picture, setPicture] = useState<Picture>();
  const [percent, setPercent] = useState(0);
  const [busy, setBusy] = useState<"picture" | "glb" | "share" | "video">();
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState(false);
  const usable = status === "ready" && !lost;
  const { cinema, button: cinemaButton, enter } = useCinema(canvas, usable && !picking && !picture && !printing && !credits && !busy);
  for (const { url } of terrainTiles(initial).tiles) preload(url, { as: "fetch", crossOrigin: "anonymous" });
  preload(nearUrl(initial), { as: "fetch", crossOrigin: "anonymous" });
  if (hasRegistry(initial)) preconnect(new URL(REGISTRY).origin, { crossOrigin: "anonymous" });
  if (!hasTiles(area)) {
    preconnect("https://tiles.openfreemap.org", { crossOrigin: "anonymous" });
    preload(SOURCE, { as: "fetch", crossOrigin: "anonymous" });
  }

  const want = useCallback((next: Area) => {
    wanted.current = next;
    setArea(next);
  }, []);

  /** Changes the look or the name without loading anything. */
  const restyle = useCallback((next: Area) => {
    want(next);
    const old = shown.current;
    if (old && sameSquare(old, next)) shown.current = next;
    // The one on screen may be another city, on its way out. It knows: see setLook.
    if (scene.current) scene.current.setLook(next, () => setPainted(wanted.current.look));
    else setPainted(next.look);
  }, [want]);

  const build = useCallback(async (next: Area) => {
    // The browser does not ask again for code that failed. The address already has the place.
    if (codeless.current) return location.reload();
    request.current?.abort();
    const control = new AbortController();
    request.current = control;
    want(next);
    setStatus("loading");
    setNote("");
    setPainted(next.look);
    /** The first name to arrive stays: a link may already have it. */
    let naming: Promise<void> | undefined;
    const christen = (name?: string) => naming ??= name ? lettering(name).then(() => {
      if (control.signal.aborted) return;
      const named = { ...wanted.current, name };
      setAddress(named, false, history.state?.dialog);
      restyle(named);
    }) : undefined;
    const nameless = next.name === NOWHERE;
    if (nameless) void nameAt(next.lat, next.lon, control.signal).then(christen);
    try {
      const data = modelFor(next, control.signal);
      if (data instanceof Promise) {
        try {
          scene.current?.clear(next);
        } catch (error) {
          // The model of the city may still make it.
          console.error(error);
        }
      }
      const font = lettering(next.name);
      const setup = async () => {
        if (scene.current) return scene.current.ready;
        const { createCityScene } = await import("@/lib/city-maker/scene").catch((error) => {
          codeless.current = true;
          throw error;
        });
        await font;
        if (control.signal.aborted || !canvas.current || !veil.current) return;
        let made: CityScene | undefined;
        const giveUp = (error: unknown) => {
          console.error(error);
          made?.dispose();
          scene.current = shown.current = undefined;
          // A later request may be waiting for the same view.
          request.current?.abort();
          setLive(false);
          setStatus("unsupported");
        };
        try {
          made = createCityScene(canvas.current, veil.current, () => roomFor(stage.current), setLost);
          made.clear(wanted.current);
        } catch (error) {
          return giveUp(error);
        }
        const view = (scene.current = made);
        await view.ready.then(
          () => { if (scene.current === view) setLive(true); },
          (error) => {
            // Not when the page was left: the view is gone already.
            if (scene.current === view) giveUp(error);
            throw error;
          },
        );
      };
      const [model] = await Promise.all([data, font, setup()]);
      // The search does not answer everywhere. The map that has just arrived has names too.
      if (nameless) await christen(model.city.town);
      if (control.signal.aborted || !scene.current) return;
      // The look or the name may have changed since this was asked for.
      const area = { ...wanted.current };
      try {
        scene.current.show(model, area);
      } catch (error) {
        console.error(error);
        shown.current = undefined;
        setStatus("undrawn");
        return;
      }
      shown.current = area;
      setPainted(area.look);
      setStatus(model.city.terrain || model.city.blocks.length || model.marks.tags.length ? "ready" : "empty");
    } catch (error) {
      if (control.signal.aborted) return;
      control.abort();
      console.error(error);
      setStatus("failed");
    }
  }, [restyle, want]);

  useEffect(() => {
    void build(wanted.current);
    const moved = () => {
      setPicking(history.state?.dialog === "map");
      setCredits(history.state?.dialog === "credits");
      setPicture(undefined);
      setPrinting(undefined);
      const next = parseArea(new URLSearchParams(location.search));
      if (!sameSquare(next, wanted.current)) return void build(next);
      if (next.name === NOWHERE) next.name = wanted.current.name;
      if (next.name !== wanted.current.name || next.look !== wanted.current.look) restyle(next);
    };
    addEventListener("popstate", moved);
    return () => {
      removeEventListener("popstate", moved);
      request.current?.abort();
      scene.current?.dispose();
      scene.current = undefined;
      shown.current = undefined;
    };
  }, [build, restyle]);

  useEffect(() => {
    scene.current?.pause(picking || !!picture || !!printing || credits);
    if (credits) info.current?.showModal();
  }, [live, picking, picture, printing, credits]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  useEffect(() => () => {
    if (picture) URL.revokeObjectURL(picture.url);
  }, [picture]);

  const go = (part: Partial<Area>, from: "search" | "size" | "map") => {
    const next = { ...wanted.current, ...part };
    actions.current?.hidePopover?.();
    // A place picked on the map takes the entry that the map had in the history.
    setPicking(false);
    const again = sameSquare(next, wanted.current) && next.name === wanted.current.name;
    setAddress(next, from !== "map" && !again);
    if (again && (status === "ready" || status === "loading")) return;
    trackCity("build", next.name);
    void build(next);
  };
  const paint = (look: Area["look"]) => {
    const next = { ...wanted.current, look };
    // It may hold the link to the look of before.
    setNote("");
    setAddress(next, false);
    restyle(next);
  };
  const closeDialog = () => {
    if (history.state?.dialog) history.back();
    setPicking(false);
    setCredits(false);
    setPicture(undefined);
    setPrinting(undefined);
  };

  const run = async (kind: "picture" | "glb" | "share" | "video", job: (s: CityScene, area: Area) => Promise<string>) => {
    if (busy) return;
    // What was on screen at the press. Another city may be asked for while the export gets ready.
    const asked = request.current;
    const gone = () => asked !== request.current || asked?.signal.aborted;
    setBusy(kind);
    setNote("");
    try {
      // Let the button show it is working: both exports hold the page for a moment.
      await new Promise((r) => setTimeout(r, 30));
      if (!scene.current || !shown.current || gone()) return;
      const about = { ...shown.current };
      const message = await job(scene.current, about);
      if (gone()) return;
      setNote(message);
      if (kind !== "video") trackCity(kind, about.name);
    } catch (error) {
      // Closing the phone's share sheet is not a failure, nor is going to another city.
      if (!gone() && !(error instanceof DOMException && error.name === "AbortError")) {
        console.error(error);
        setNote("That did not work. Please try again.");
      }
    } finally {
      setBusy(undefined);
    }
  };

  const draw = async (s: CityScene, about: Area) => {
    const file = await s.picture();
    if (scene.current !== s || !sameSquare(about, wanted.current)) throw new DOMException("The city has changed", "AbortError");
    return new File([file], `${fileName(about)}-3d.png`, { type: "image/png" });
  };
  const display = (file: File, about: Area, post = false) => {
    if (!scene.current || !sameSquare(about, wanted.current)) return "";
    actions.current?.hidePopover?.();
    setAddress(wanted.current, true, "picture");
    setPicture({ file, url: URL.createObjectURL(file), area: about, post });
    return "";
  };
  const aboutToShare = () => warmCard(area);
  const share = () => {
    aboutToShare();
    void run("share", async (s, about) => {
      const file = await draw(s, about);
      // Only a phone can hand the picture to X. On a computer the share sheet is missing or drops the file,
      // and a cancelled or blocked sheet used to leave the page with nothing on screen.
      if (onPhone() && hasShareSheet()) {
        try {
          await navigator.share({ files: [file], text: `${postText(about)}\n${linkTo(about)}` });
          return "";
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") throw error;
        }
      }
      return display(file, about, true);
    });
  };
  const savePicture = () =>
    run("picture", async (s, about) => {
      const file = await draw(s, about);
      if (onPhone()) return display(file, about);
      download(file, file.name);
      return `Look for ${file.name} in your downloads.`;
    });
  const saveVideo = () =>
    run("video", async (view, about) => {
      const original = request.current;
      const { recordVideo } = await import("@/lib/city-maker/record-video");
      const source = canvas.current, signal = request.current?.signal;
      if (original !== request.current || !source || !signal || view !== scene.current) return "";
      if (typeof VideoEncoder === "undefined") {
        return "Video recording is unavailable in this browser.";
      }
      const controller = new AbortController();
      const cancel = () => controller.abort();
      signal.throwIfAborted();
      signal.addEventListener("abort", cancel, { once: true });
      document.addEventListener("visibilitychange", cancel);
      source.addEventListener("webglcontextlost", cancel);
      try {
        if (!view.playCycle(cancel, true)) return "Wait for the model to finish loading.";
        setPlaying(true);
        setPercent(0);
        const file = await recordVideo(source, controller.signal, view.videoFrame, setPercent);
        const name = fileName(about) + (file.type === "video/mp4" ? ".mp4" : ".webm");
        download(file, name);
        return "Look for " + name + " in your downloads.";
      } catch (error) {
        if (controller.signal.aborted) return "Video export cancelled.";
        if (error instanceof Error && error.message === "This browser cannot record video") return "Video recording is unavailable in this browser.";
        throw error;
      } finally {
        signal.removeEventListener("abort", cancel);
        document.removeEventListener("visibilitychange", cancel);
        source.removeEventListener("webglcontextlost", cancel);
        if (scene.current === view) view.stopCycle();
        setPlaying(false);
      }
    });
  const saveModel = () =>
    run("glb", async (s, about) => {
      const name = `${fileName(about)}.glb`;
      download(await s.glb(), name);
      return `Look for ${name} in your downloads. It opens in Blender.`;
    });
  const copyLink = async () => {
    aboutToShare();
    const done = await copy(linkTo(area));
    setCopied(done);
    // The button says it where one looks. A note would push everything up on a phone.
    setNote(done ? "" : `Copy it from here: ${linkTo(area)}`);
  };

  const keys = (e: React.KeyboardEvent) => {
    const s = scene.current;
    if (!s || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "ArrowLeft") s.turn(-TURN, 0);
    else if (e.key === "ArrowRight") s.turn(TURN, 0);
    else if (e.key === "ArrowUp") s.turn(0, -TURN);
    else if (e.key === "ArrowDown") s.turn(0, TURN);
    else if (e.key === "+" || e.key === "=") s.zoom(1.2);
    else if (e.key === "-") s.zoom(1 / 1.2);
    else return;
    e.preventDefault();
  };

  const attribution = (
    <>
      By <a href="https://danimarin.dev/?lang=en">Dani Marín</a>. Data ©{" "}
      <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>,{" "}
      <a href="https://docs.overturemaps.org/attribution/">Overture Maps Foundation</a>,{" "}
      <a href="https://openmaptiles.org">OpenMapTiles</a>, <a href="https://openfreemap.org">OpenFreeMap</a>,{" "}
      <a href="https://mapterhorn.com/attribution">Mapterhorn</a>,{" "}
      <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Mapzen Terrain Tiles</a>,{" "}
      <a href="https://source.coop/abry-tudelft/eubucco">EUBUCCO</a>. Building heights
      missing from the map are estimated; trees are illustrative. <a href="/privacidad">Privacy</a>{" "}
      {GTM_ID && <AnalyticsChoice />}
    </>
  );
  const look = LOOK[painted];
  const palette = {
    "--sky": playing ? `var(--cycle-sky, ${LOOK.day.sky})` : look.sky,
    "--ink": playing ? `var(--cycle-ink, ${LOOK.day.ink})` : look.ink,
    transition: playing ? "none" : undefined,
  } as React.CSSProperties;
  /** While a button works the others wait, but it does not look switched off. */
  const button = (kind: typeof busy) => ({ disabled: !usable || (!!busy && busy !== kind), "aria-busy": busy === kind || undefined });
  return (
    <main className="maker" style={palette} data-look={painted} data-cinema={cinema || undefined}>
      <meta name="theme-color" content={look.sky} />
      <canvas
        ref={canvas}
        className="maker-view"
        data-live={live || undefined}
        tabIndex={0}
        role="application"
        aria-label={`3D model of ${area.name}. Drag or use the arrow keys to turn it, plus and minus to zoom. ${cinema ? "Tap or press Escape to leave cinema mode." : "Press C for cinema mode."}`}
        onKeyDown={keys}
      />
      <canvas ref={veil} className="maker-veil" aria-hidden />

      <header className="maker-top" inert={cinema}>
        <div className="maker-location">
          <PlaceSearch onPick={({ name, lat, lon, size }) => {
            const wide = wanted.current.size <= 600 ? USUAL : wanted.current.size;
            go({ name, lat, lon, size: size ?? wide }, "search");
          }} />
          <button type="button" className="maker-map-button" aria-label="Pick on map" title="Pick on map" onClick={() => {
            setAddress(wanted.current, true, "map");
            setPicking(true);
          }}>
            <MapIcon size={19} aria-hidden />
          </button>
        </div>
        <button type="button" className="maker-cinema cycle" disabled={!usable || (!!busy && !(playing && busy === "video"))}
          aria-label={playing ? "Stop 24 hours" : "Play 24 hours in 10 seconds"}
          title={playing ? "Stop 24 hours" : "Play 24 hours in 10 seconds"}
          onClick={() => {
            if (playing) scene.current?.stopCycle();
            else if (scene.current?.playCycle(() => setPlaying(false))) setPlaying(true);
          }}>
          {playing ? <Square size={16} aria-hidden /> : <Play size={16} aria-hidden />}
          <span>{busy === "video" && playing ? `${percent}%` : playing ? "Stop" : "24h"}</span>
        </button>
        <button type="button" ref={cinemaButton} className="maker-cinema" aria-label="Cinema mode" aria-keyshortcuts="c"
          title="Cinema mode (C) · Tap or press Esc to exit" disabled={!usable || !!busy} onClick={enter}>
          <Scan size={21} aria-hidden /><span>Cinema</span>
        </button>
        <button type="button" className="maker-share" onClick={() => { if (busy !== "video") scene.current?.stopCycle(); }} popoverTarget="share-options" aria-label="Share and export"
          disabled={!usable && status !== "unsupported"} title="Share and export">
          <Share2 size={18} aria-hidden /><span>Share</span>
        </button>
        <div className="maker-actions" id="share-options" popover="auto" ref={actions}>
          <button type="button" className="maker-primary" {...button("share")} onPointerEnter={aboutToShare} onFocus={aboutToShare} onClick={share}>
            <Share2 size={18} aria-hidden />
            {/* A phone hands the picture over to any app. The style sheet knows which one it is before the script does. */}
            <Label on={busy === "share"} busy="Preparing…" text={<><span className="with-mouse">Send on X</span><span className="with-finger">Share</span></>} />
          </button>
          <button type="button" className="maker-button" disabled={(!usable && status !== "unsupported") || !!busy} onPointerEnter={aboutToShare} onFocus={aboutToShare} onClick={copyLink}>
            <Link2 size={18} aria-hidden /> <Label on={copied} busy="Copied" text="Copy link" />
          </button>
          <button type="button" className="maker-button" {...button("picture")} onClick={savePicture}>
            <ImageDown size={18} aria-hidden /> <Label on={busy === "picture"} busy="Drawing…" text="Save image" />
          </button>
          <button type="button" className="maker-button" {...button("video")} onClick={saveVideo}>
            <Video size={18} aria-hidden /> <Label on={busy === "video"} busy={`Exporting ${percent}%…`} text="Save 24h video · 10s" />
          </button>
          <button type="button" className="maker-button" aria-haspopup="dialog" disabled={!usable || !!busy} onClick={() => {
            const input = scene.current?.printInput();
            if (!input) return;
            actions.current?.hidePopover();
            setAddress(wanted.current, true, "print");
            setPrinting(input);
          }}>
            <Printer size={18} aria-hidden /> 3D print · STL
          </button>
          {/* The 3D file is for Blender: a phone has no use for it, and its apps' browsers may lose it. */}
          <button type="button" className="maker-button with-mouse" {...button("glb")} onClick={saveModel}>
            <Box size={18} aria-hidden /> <Label on={busy === "glb"} busy="Exporting…" text="Download GLB" />
          </button>
          <p className="sr-only" role="status">{copied && "Link copied."}</p>
          <p className="maker-note" role="status">{note}</p>
        </div>
      </header>

      <div className="maker-stage" ref={stage}>
        {status !== "unsupported" && (
          <svg className="maker-base" viewBox={base.viewBox} data-gone={live || undefined} aria-hidden>
            {base.faces.map((face, i) => <polygon key={i} {...face} />)}
          </svg>
        )}
        {/* Always there, for screen readers to hear what it says when it changes. */}
        <div role="status">
          {lost ? (
            <p className="maker-status">
              The 3D view was paused by the browser. If it does not come back,{" "}
              <button type="button" onClick={() => location.reload()}>reload the page</button>.
            </p>
          ) : status !== "ready" && (
            <p className="maker-status" data-kind={status}>
              {status === "loading" && `Building ${area.name === NOWHERE ? "your spot" : area.name}…`}
              {status === "empty" && "OpenStreetMap has no buildings here. Try another spot on the map."}
              {status === "unsupported" && (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element -- drawn by the server for this place */}
                  <img src={cardPath(area)} width={1200} height={630} alt={`${area.name} as a 3D model`} />
                  This browser cannot draw 3D. Copy the link and open it in Safari or Chrome.
                </>
              )}
              {status === "undrawn" && "This model is too much for the browser. Try a smaller square."}
              {status === "failed" && (
                <>
                  The map data did not arrive.{" "}
                  <button type="button" onClick={() => void build(wanted.current)}>Try again</button>
                </>
              )}
            </p>
          )}
        </div>
      </div>

      <section className="maker-panel" aria-label="Your model" inert={cinema}>
        <div className="maker-title">
          <h1 style={{ "--word": longestWord(area.name), "--name": ems(area.name) } as React.CSSProperties}>{area.name}<span className="sr-only"> in 3D</span></h1>
          <p><MapPin size={14} aria-hidden />{coordinates(area)}</p>
        </div>
        <button type="button" className="maker-reset" disabled={!usable} onClick={() => scene.current?.resetView()} aria-label="Reset 3D view" title="Reset view">
          <RotateCcw size={19} aria-hidden />
        </button>
        <div className="maker-choices">
          <div className="maker-lights" role="group" aria-label="Light">
            {LOOKS.map((id) => {
              const Icon = lightIcons[id];
              return (
                <button key={id} type="button" aria-label={LOOK[id].label} data-label={LOOK[id].label}
                  aria-pressed={!playing && id === area.look} onClick={() => paint(id)}>
                  <Icon size={21} strokeWidth={1.8} aria-hidden />
                </button>
              );
            })}
          </div>
          <button type="button" className="maker-size" popoverTarget="area-sizes" aria-label={`Area size, ${distance(area.size)}`}>
            {distance(area.size)} <ChevronUp size={16} aria-hidden />
          </button>
          <div id="area-sizes" className="maker-sizes" role="group" aria-label="Size of the square" popover="auto" ref={sizes}>
            {SIZES.map((size) => (
              <button key={size} type="button" aria-pressed={size === area.size} onClick={() => {
                sizes.current?.hidePopover();
                go({ size }, "size");
              }}>
                {distance(size)} {size === area.size && <Check size={16} aria-hidden />}
              </button>
            ))}
          </div>
        </div>
      </section>

      <footer className="maker-credit" inert={cinema}>
        <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>
        <button type="button" aria-haspopup="dialog" onClick={() => {
          setAddress(wanted.current, true, "credits");
          setCredits(true);
        }}><Info size={14} aria-hidden /> Credits</button>
        <a href="/privacidad">Privacy</a>
      </footer>
      {credits && (
        <dialog ref={info} className="maker-info" aria-label="Data and credits" onClose={closeDialog}>
          <h2>Data and credits</h2>
          <button type="button" className="maker-close" onClick={() => info.current?.close()} aria-label="Close credits"><X size={20} /></button>
          <p>{attribution}</p>
        </dialog>
      )}
      {picking && <Picker area={area} onClose={closeDialog} onPick={(at) => go({ ...at, name: NOWHERE }, "map")} />}
      {printing && <PrintDialog input={printing} area={area} onClose={closeDialog} />}
      {picture && <PictureDialog picture={picture} onClose={closeDialog} />}
    </main>
  );
}
