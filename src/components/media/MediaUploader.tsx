import { useRef, useState } from 'react';
import type { UploadOptions, UploadResp } from '@/lib/api';
import { uploadMedia } from '@/lib/api';

export type UploadFn = (file: File, opts: UploadOptions) => Promise<UploadResp>;

export interface MediaUploaderProps {
  onUploaded: (resp: UploadResp, file: File) => void;
  onError?: (file: File, error: Error) => void;
  uploadFn?: UploadFn;
  accept?: string;
}

type TaskStatus = 'uploading' | 'success' | 'error';

interface Task {
  id: number;
  file: File;
  percent: number;
  status: TaskStatus;
  error?: string;
}

export function MediaUploader({
  onUploaded,
  onError,
  uploadFn = uploadMedia,
  accept = 'image/*',
}: MediaUploaderProps): JSX.Element {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const counterRef = useRef(0);

  function updateTask(id: number, patch: Partial<Task>) {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }

  function startUploads(files: File[]) {
    if (files.length === 0) return;
    const newTasks: Task[] = files.map((file) => ({
      id: ++counterRef.current,
      file,
      percent: 0,
      status: 'uploading',
    }));
    setTasks((prev) => [...prev, ...newTasks]);
    Promise.allSettled(
      newTasks.map(({ id, file }) =>
        uploadFn(file, {
          onProgress: (percent) => updateTask(id, { percent }),
        }).then(
          (resp) => {
            updateTask(id, { status: 'success', percent: 100 });
            onUploaded(resp, file);
          },
          (err: unknown) => {
            const error = err instanceof Error ? err : new Error(String(err));
            updateTask(id, { status: 'error', error: error.message });
            onError?.(file, error);
          },
        ),
      ),
    );
  }

  function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    startUploads(Array.from(fileList));
  }

  function handleClick() { inputRef.current?.click(); }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      inputRef.current?.click();
    }
  }

  function handleDragEnter(e: React.DragEvent) { e.preventDefault(); setIsDragging(true); }
  function handleDragOver(e: React.DragEvent) { e.preventDefault(); }
  function handleDragLeave(e: React.DragEvent) { e.preventDefault(); setIsDragging(false); }
  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  }

  const dropzoneClass = [
    'flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-6 py-7 text-center cursor-pointer transition-all duration-200',
    isDragging
      ? 'border-accent bg-accent/8 shadow-[inset_0_0_0_1px_rgba(212,165,116,0.25)]'
      : 'border-rule-strong bg-ink-925/40 hover:border-accent/50 hover:bg-ink-900/40',
  ].join(' ');

  return (
    <div>
      <div
        role="button"
        tabIndex={0}
        className={dropzoneClass}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <div
          aria-hidden
          className={[
            'grid h-9 w-9 place-items-center rounded-full border font-serif text-lg transition-colors',
            isDragging
              ? 'border-accent bg-accent/15 text-accent-soft'
              : 'border-rule bg-ink-900 text-cream-500',
          ].join(' ')}
        >
          ↓
        </div>
        <p className="font-serif text-[15px] leading-tight text-cream-100">
          {isDragging ? 'Release to upload' : 'Drop images here'}
        </p>
        <p className="font-mono text-[11px] text-cream-500">
          or <span className="text-accent-soft">click to browse</span> &middot; jpeg / png / webp / svg
        </p>
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept={accept}
        data-testid="file-input"
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />

      {tasks.length > 0 && (
        <ul aria-label="Upload queue" className="mt-3 space-y-1.5">
          {tasks.map((task) => (
            <li
              key={task.id}
              className="rounded-md border border-rule bg-ink-925/60 px-3 py-2 font-mono text-[11.5px] text-cream-300"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="truncate">{task.file.name}</span>
                {task.status === 'uploading' && (
                  <span className="shrink-0 tabular-nums text-cream-500">{task.percent}%</span>
                )}
                {task.status === 'success' && (
                  <span className="shrink-0 inline-flex items-center gap-1 text-emerald-400">
                    <span className="h-1 w-1 rounded-full bg-emerald-400" /> done
                  </span>
                )}
                {task.status === 'error' && (
                  <span className="shrink-0 text-rose-300">{task.error}</span>
                )}
              </div>
              {task.status === 'uploading' && (
                <div className="mt-1.5 h-[3px] overflow-hidden rounded bg-ink-800">
                  <div
                    role="progressbar"
                    aria-valuenow={task.percent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-full rounded bg-gradient-to-r from-accent-deep to-accent transition-[width] duration-150 ease-out"
                    style={{ width: `${task.percent}%` }}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
