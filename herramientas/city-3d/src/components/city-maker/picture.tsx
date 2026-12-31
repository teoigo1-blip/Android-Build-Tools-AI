"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Area } from "@/lib/city-maker/area";
import { composerUrl, copyPicture, download, hasShareSheet, linkTo, onPhone, openPost, postText, warmCard } from "./share";

export type Picture = { file: File; url: string; area: Area; post?: boolean };

/** The picture itself, for phones: the browser of an app may neither download nor share. */
export function PictureDialog({ picture: { file, url, area, post }, onClose }: { picture: Picture; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  /** The first try at the share menu can fail for lack of a fresh tap. The button here is one. */
  const [canSend] = useState(() => onPhone() && hasShareSheet());
  const [note, setNote] = useState(
    !post
      ? "Press and hold the picture to save it."
      : canSend
        ? "Your postcard is ready. Tap Share to send it."
        : "Your postcard is ready. Choose Post on X, then paste it there.",
  );
  /** The browser kept X from opening. A plain link always works. */
  const [blocked, setBlocked] = useState(false);
  useEffect(() => dialog.current?.showModal(), []);

  const send = async () => {
    try {
      await navigator.share({ files: [file], text: `${postText(area)}\n${linkTo(area)}` });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        setNote("The share menu did not open. Press and hold the picture to save it.");
      }
    }
  };
  const copy = async () => {
    const done = await copyPicture(file);
    setNote(done ? "Picture copied. Open X and paste it into the post." : "The browser kept the picture. Save it, then attach it on X.");
  };
  const publish = async () => {
    warmCard(area);
    const copied = await copyPicture(file);
    // X cannot take the picture from its window. The file is also saved, so it can be attached.
    // Not on a phone: there the question about the download would get in the way of X.
    if (!onPhone()) download(file, file.name);
    const opened = openPost(area);
    setBlocked(!opened);
    const next = copied
      ? "Paste the picture into the post."
      : onPhone()
        ? "The link already shows your postcard."
        : "Attach the downloaded picture to the post.";
    setNote(`${opened ? "X is open." : "The browser did not open X. Try the button again."} ${next}`);
  };
  return (
    <dialog ref={dialog} className="maker-picture" aria-label={post ? `Post picture of ${area.name}` : `Picture of ${area.name}`} onClose={onClose}>
      {/* eslint-disable-next-line @next/next/no-img-element -- made in the browser, nothing to optimise */}
      <img src={url} alt={`${area.name} as a 3D model`} />
      <button type="button" className="maker-close" onClick={() => dialog.current?.close()} aria-label="Close the picture">
        <X size={20} aria-hidden />
      </button>
      <footer>
        <p role="status">{note}</p>
        {post && <p className="maker-post">{postText(area)} {linkTo(area)}</p>}
        <div>
          {/* The share menu can copy too, and three buttons fit in one row. */}
          {!canSend && (
            <button type="button" className="maker-button" onClick={() => void copy()}>
              Copy picture
            </button>
          )}
          <button type="button" className="maker-button" onClick={() => download(file, file.name)}>
            Download
          </button>
          {blocked ? (
            <a className={canSend ? "maker-button" : "maker-primary"} href={composerUrl(area)} target="_blank" rel="noopener noreferrer">
              Post on X
            </a>
          ) : (
            <button type="button" className={canSend ? "maker-button" : "maker-primary"} onClick={() => void publish()}>
              Post on X
            </button>
          )}
          {canSend && (
            <button type="button" className="maker-primary" onClick={() => void send()}>
              Share
            </button>
          )}
        </div>
      </footer>
    </dialog>
  );
}
