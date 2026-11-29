"use client";
import { useEffect, useState } from "react";
import { apiFile } from "../lib/api";
import ui from "./layout.module.css";
import styles from "./DocumentViewer.module.css";

type Props = {
  verificationId: number;
  title: string;
  subtitle: string;
  hasFile: boolean;
  onApprove: () => void;
  onReject: () => void;
  onClose: () => void;
};

export default function DocumentViewer(props: Props) {
  const [fileUrl, setFileUrl] = useState("");
  const [mimeType, setMimeType] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!props.hasFile) {
      setError("No file was uploaded for this record.");
      return;
    }

    let createdUrl = "";

    async function loadFile() {
      try {
        const file = await apiFile(`/verifications/${props.verificationId}/file`);
        createdUrl = file.url;
        setFileUrl(file.url);
        setMimeType(file.mimeType);
      } catch (err) {
        setError((err as Error).message);
      }
    }

    loadFile();

    return () => {
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [props.verificationId, props.hasFile]);

  const isPdf = mimeType === "application/pdf";
  const isLoading = !fileUrl && !error;

  return (
    <div className={styles.overlay} onClick={props.onClose}>
      <div className={styles.modal} onClick={(event) => event.stopPropagation()}>
        <div className={styles.header}>
          <div>
            <h2>{props.title}</h2>
            <p className={ui.muted}>{props.subtitle}</p>
          </div>
          <button className={styles.close} onClick={props.onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div className={styles.document}>
          {isLoading && <p className={ui.muted}>Loading document...</p>}
          {error && <p className={ui.muted}>{error}</p>}
          {fileUrl && isPdf && (
            <iframe src={fileUrl} title="Uploaded document" className={styles.pdf} />
          )}
          {fileUrl && !isPdf && (
            <img src={fileUrl} alt="Uploaded document" className={styles.image} />
          )}
        </div>

        <div className={styles.footer}>
          {fileUrl && (
            <a href={fileUrl} target="_blank" rel="noreferrer" className={styles.openLink}>
              Open full size
            </a>
          )}
          <button className={ui.btnOutline} onClick={props.onReject}>
            Reject
          </button>
          <button className={ui.btn} onClick={props.onApprove} disabled={!fileUrl}>
            Approve
          </button>
        </div>
      </div>
    </div>
  );
}
