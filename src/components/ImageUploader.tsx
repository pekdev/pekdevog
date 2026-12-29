import { useState } from 'react';
import { ImagePlus, Trash2, Upload } from 'lucide-react';
import { compressImageFileToDataUrl, isValidImageSrc } from '../lib/imageUtils.ts';

interface ImageUploaderProps {
  label: string;
  value: string | null | undefined;
  onChange: (nextUrl: string | null) => void;
  onError?: (msg: string) => void;
  maxDimension?: number;
  placeholder?: string;
  circular?: boolean;
}

export function ImageUploader({
  label,
  value,
  onChange,
  onError,
  maxDimension = 720,
  placeholder = 'https://... ou téléverser une photo',
  circular = false,
}: ImageUploaderProps) {
  const [busy, setBusy] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, maxDimension, 0.82);
      onChange(dataUrl);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Erreur d’import d’image.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const hasValidPreview = isValidImageSrc(value);

  return (
    <div className="space-y-2">
      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
        {label}
      </label>
      <div className="flex items-center gap-3">
        <div
          className={`h-14 w-14 shrink-0 border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/5 flex items-center justify-center overflow-hidden ${
            circular ? 'rounded-full' : 'rounded-xl'
          }`}
        >
          {hasValidPreview ? (
            <img
              src={value || ''}
              alt={label}
              className="h-full w-full object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            <ImagePlus className="h-5 w-5 text-slate-400" />
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#062b55] hover:bg-[#0b3c73] px-3 py-1.5 text-[11px] font-semibold text-white cursor-pointer transition-colors whitespace-nowrap">
              <Upload className="h-3.5 w-3.5" />
              <span>{busy ? 'Traitement…' : 'Téléverser'}</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleFile}
                className="hidden"
                disabled={busy}
              />
            </label>
            {value && (
              <button
                type="button"
                onClick={() => onChange(null)}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-800/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 px-2.5 py-1.5 text-[11px] font-semibold"
              >
                <Trash2 className="h-3 w-3" />
                <span>Retirer</span>
              </button>
            )}
          </div>
          <input
            type="text"
            value={value && !value.startsWith('data:') ? value : ''}
            onChange={(e) => onChange(e.target.value.trim() || null)}
            placeholder={
              value && value.startsWith('data:')
                ? 'Image importée (prête à enregistrer)'
                : placeholder
            }
            className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-2.5 py-1.5 text-xs text-[#062b55] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ff7a00]/40"
          />
        </div>
      </div>
    </div>
  );
}
