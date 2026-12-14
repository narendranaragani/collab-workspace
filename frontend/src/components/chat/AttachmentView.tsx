import { useQuery } from '@tanstack/react-query';
import { Download, FileText, ImageOff, Loader2, X } from 'lucide-react';
import { useState } from 'react';
import { fetchAttachmentBlob } from '../../api/chatApi';
import type { ChatAttachment } from '../../types/chat';
import { formatFileSize } from './chatUtils';

const blobToDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/** Images are fetched with the JWT (a plain <img src> cannot send it) and shown from memory. */
function ImageAttachment({ attachment }: { attachment: ChatAttachment }) {
  const [lightbox, setLightbox] = useState(false);
  const query = useQuery({
    queryKey: ['chat', 'blob', attachment.id],
    queryFn: async () => blobToDataUrl(await fetchAttachmentBlob(attachment)),
    staleTime: Infinity,
    gcTime: 5 * 60_000,
    retry: false,
  });

  if (query.isLoading) {
    return (
      <div className="flex h-32 w-48 items-center justify-center rounded-lg border border-slate-200 bg-slate-50">
        <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
      </div>
    );
  }
  if (query.isError || !query.data) {
    return (
      <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
        <ImageOff className="h-4 w-4" /> Image unavailable
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setLightbox(true)}
        aria-label={`View image ${attachment.name}`}
        className="block overflow-hidden rounded-lg border border-slate-200"
      >
        <img src={query.data} alt={attachment.name} className="max-h-64 max-w-xs object-cover" />
      </button>
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={attachment.name}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4"
          onClick={() => setLightbox(false)}
        >
          <button
            type="button"
            aria-label="Close image"
            className="absolute right-4 top-4 rounded-full bg-white/90 p-2 text-slate-700"
            onClick={() => setLightbox(false)}
          >
            <X className="h-4 w-4" />
          </button>
          <img
            src={query.data}
            alt={attachment.name}
            className="max-h-full max-w-full rounded-lg"
            onClick={(event) => event.stopPropagation()}
          />
        </div>
      )}
    </>
  );
}

function FileAttachment({ attachment }: { attachment: ChatAttachment }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const download = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const blob = await fetchAttachmentBlob(attachment);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = attachment.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void download()}
      disabled={busy}
      className="flex max-w-xs items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left hover:bg-slate-50"
    >
      <FileText className="h-5 w-5 shrink-0 text-slate-400" />
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-slate-800">{attachment.name}</span>
        <span className={`block text-xs ${failed ? 'text-red-600' : 'text-slate-500'}`}>
          {failed ? 'Download failed' : formatFileSize(attachment.size)}
        </span>
      </span>
      {busy ? (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-slate-400" />
      ) : (
        <Download className="h-4 w-4 shrink-0 text-slate-400" />
      )}
    </button>
  );
}

export function AttachmentView({ attachment }: { attachment: ChatAttachment }) {
  return attachment.isImage ? (
    <ImageAttachment attachment={attachment} />
  ) : (
    <FileAttachment attachment={attachment} />
  );
}
