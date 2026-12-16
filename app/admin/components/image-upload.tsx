'use client';

import { useState } from 'react';
import { Loader2, Upload, X } from 'lucide-react';

async function compressImage(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('Veuillez choisir un fichier image.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error(`Impossible de lire ${file.name}.`));
      image.src = url;
    });
    const scale = Math.min(1, 1200 / image.naturalWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Impossible de préparer l’image.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.82));
    if (!blob || !['image/webp', 'image/jpeg'].includes(blob.type)) {
      const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
      if (!jpeg) throw new Error('Impossible de compresser l’image.');
      return jpeg;
    }
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Uploads one compressed image to `POST /api/admin/upload` (Cloudflare R2). */
async function uploadImage(file: File, folder: 'products' | 'banners'): Promise<string> {
  const blob = await compressImage(file);
  const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
  const form = new FormData();
  form.append('folder', folder);
  form.append('file', blob, `${crypto.randomUUID()}.${ext}`);
  const response = await fetch('/api/admin/upload', { method: 'POST', body: form });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? 'échec du téléversement');
  return data.url as string;
}

export function ImageUpload({ folder, urls, multiple = false, disabled, onUploadingChange, onAppend, onRemove }: {
  folder: 'products' | 'banners'; urls: string[]; multiple?: boolean; disabled: boolean;
  onUploadingChange: (uploading: boolean) => void; onAppend: (url: string) => void; onRemove: (index: number) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const upload = async (files: File[]) => {
    if (!files.length) return;
    setError(''); setUploading(true); onUploadingChange(true);
    const failures: string[] = [];
    try {
      for (const file of files) {
        try {
          const url = await uploadImage(file, folder);
          onAppend(url);
        } catch (err) {
          failures.push(`${file.name} : ${err instanceof Error ? err.message : 'échec du téléversement'}`);
        }
      }
      if (failures.length) setError(failures.join(' · '));
    } finally {
      setUploading(false); onUploadingChange(false);
    }
  };
  return <div className="min-w-0">
    <label className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E3DED5] bg-white px-3 py-2 text-[10px] font-semibold ${disabled ? 'pointer-events-none opacity-50' : ''}`}>
      {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
      {uploading ? 'Téléversement…' : 'Importer depuis l’appareil'}
      <input type="file" accept="image/*" multiple={multiple} disabled={disabled} className="sr-only" onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ''; void upload(files); }} />
    </label>
    {uploading && <span role="status" className="sr-only">Téléversement en cours</span>}
    {error && <p role="alert" className="mt-2 text-[10px] text-red-700">{error}</p>}
    {urls.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{urls.map((url, index) => <div key={`${url}-${index}`} className="relative">
      <img src={url} alt={`Aperçu ${index + 1}`} className="h-16 w-16 rounded-lg border border-[#E3DED5] object-cover" />
      <button type="button" disabled={disabled} onClick={() => onRemove(index)} aria-label={`Retirer l’image ${index + 1}`} className="absolute -end-1 -top-1 rounded-full bg-ink p-0.5 text-white disabled:opacity-50"><X size={13}/></button>
    </div>)}</div>}
  </div>;
}
