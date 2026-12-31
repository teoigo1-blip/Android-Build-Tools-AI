"use client";

import { Box, MapPin, MapPinned, Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { EXAMPLES } from "@/lib/city-maker/area";
import { hasSearch, searchPlaces, type Hit } from "@/lib/city-maker/geocode";

const suggestions: Hit[] = EXAMPLES.map((place) => ({ ...place, id: place.name, detail: "" }));

export function PlaceSearch({ onPick }: { onPick: (hit: Hit) => void }) {
  const [text, setText] = useState("");
  const [found, setFound] = useState<{ query: string; hits: Hit[]; failed?: boolean }>();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  /** Enter was pressed before the results: the first one is taken when it arrives. */
  const [eager, setEager] = useState("");
  const [tries, setTries] = useState(0);
  const latest = useRef(onPick);
  const input = useRef<HTMLInputElement>(null);
  const list = useId();
  const query = text.trim();

  useEffect(() => {
    latest.current = onPick;
  });
  // On a slow network people type before the page can listen. What they wrote is still in the field.
  useEffect(() => {
    const early = input.current?.value;
    if (!early) return;
    queueMicrotask(() => {
      setText(early);
      setOpen(true);
    });
  }, []);
  const pick = (hit: Hit) => {
    latest.current(hit);
    setActive(0);
    setText("");
    setFound(undefined);
    setEager("");
    setOpen(false);
    input.current?.blur();
  };

  const hurry = eager === query;
  useEffect(() => {
    if (query.length < 2) return;
    const control = new AbortController();
    const timer = setTimeout(() => {
      searchPlaces(query, control.signal)
        .then((hits) => {
          if (control.signal.aborted) return;
          if (hurry && hits[0]) return pick(hits[0]);
          setFound({ query, hits });
          setActive(0);
        })
        .catch(() => {
          if (control.signal.aborted) return;
          setFound({ query, hits: [], failed: true });
        });
    }, hurry || hasSearch(query) ? 0 : 400);
    return () => {
      clearTimeout(timer);
      control.abort();
    };
  }, [query, hurry, tries]);

  const waiting = hurry && query.length > 1 && found?.query !== query;
  // While a word grows its last results stay, but those of another word must not be there to tap.
  const related = !!found && (query.startsWith(found.query) || found.query.startsWith(query));
  const hits = !query && open ? suggestions : query.length > 1 && !waiting && related ? found.hits : [];
  const settled = !query || found?.query === query;
  // Phones hide the keyboard, and with it the focus, on Enter.
  const visible = waiting || (open && (hits.length > 0 || settled));

  useEffect(() => {
    if (visible && hits.length) document.getElementById(`${list}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, visible, hits.length, list]);

  return (
    <form
      className="maker-search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        // Results of an earlier word must not be taken for this one.
        if (settled && hits[active]) pick(hits[active]);
        else if (query.length > 1) {
          setOpen(true);
          if (settled && !found?.failed) return;
          setEager(query);
          setFound(undefined);
          if (found?.failed) setTries((n) => n + 1);
        }
      }}
    >
      <div className="maker-field">
        <Search size={18} aria-hidden />
        <input
          ref={input}
          id="place"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setActive(0);
            setEager("");
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              setEager("");
            }
            if (!visible || !hits.length) return;
            const step = query ? 1 : 2;
            const directions: Record<string, number> = { ArrowDown: step, ArrowUp: -step };
            if (!query) Object.assign(directions, { ArrowLeft: -1, ArrowRight: 1 });
            const offset = directions[e.key];
            if (!offset) return;
            e.preventDefault();
            setActive((i) => (i + offset + hits.length) % hits.length);
          }}
          placeholder="Search places"
          aria-label="City or place"
          role="combobox"
          aria-expanded={visible}
          aria-controls={list}
          aria-activedescendant={visible && hits.length ? `${list}-${active}` : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
        />
        {text && (
          <button type="button" className="maker-clear" aria-label="Clear search" onPointerDown={(e) => e.preventDefault()} onClick={() => {
            setActive(0);
            setText("");
            setEager("");
            setFound(undefined);
            input.current?.focus();
          }}>
            <X size={18} aria-hidden />
          </button>
        )}
      </div>
      <ul id={list} role="listbox" aria-label="Places" hidden={!visible} data-examples={!query || undefined}>
        {!query && open && <li className="empty" role="presentation">Explore</li>}
        {hits.map((hit, i) => (
          <li
            key={hit.id}
            id={`${list}-${i}`}
            role="option"
            aria-selected={i === active}
            // Keeps the focus, whose loss closes the list. On iPhones, doing it on pointerdown does not.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => pick(hit)}
          >
            {hit.model === undefined ? (
              <>{!query && <MapPin size={16} aria-hidden />}<strong>{hit.name}</strong> <span>{hit.detail}</span></>
            ) : (
              <div className="maker-sight">
                {hit.model ? <Box size={18} aria-hidden /> : <MapPinned size={18} aria-hidden />}
                <div>
                  <strong>{hit.name}</strong>
                  <span>{hit.detail} · {hit.model ? "Dedicated 3D model" : "City map in 3D"}</span>
                </div>
              </div>
            )}
          </li>
        ))}
        {waiting && <li className="empty" role="presentation">Searching…</li>}
        {query && !hits.length && settled && (
          <li className="empty" role="presentation">
            {found?.failed ? "Search is not answering. Pick the area on the map instead." : `Nothing found for “${query}”.`}
          </li>
        )}
      </ul>
    </form>
  );
}
