// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, act, fireEvent, cleanup } from '@testing-library/react';

afterEach(cleanup);
import userEvent from '@testing-library/user-event';
import type { UploadResp } from '@/lib/api';
import type { UploadFn } from '../MediaUploader';
import { MediaUploader } from '../MediaUploader';

function makeFakeUpload() {
  type Pending = {
    file: File;
    opts: { onProgress?: (p: number) => void; signal?: AbortSignal } | undefined;
    resolve: (v: UploadResp) => void;
    reject: (e: Error) => void;
    promise: Promise<UploadResp>;
  };
  const pending: Pending[] = [];
  const fn: UploadFn = (file, opts) => {
    let resolve!: (v: UploadResp) => void;
    let reject!: (e: Error) => void;
    const promise = new Promise<UploadResp>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    pending.push({ file, opts, resolve, reject, promise });
    return promise;
  };
  return { fn, pending };
}

const sampleResp: UploadResp = {
  key: 'uploads/a.jpg',
  url: 'https://cdn.example.test/uploads/a.jpg',
  size: 1024,
  originalSize: 2048,
  width: 800,
  height: 600,
  format: 'jpeg',
};

const fileOf = (name: string, type = 'image/jpeg') => new File(['x'], name, { type });

describe('MediaUploader', () => {
  it('renders the dropzone with the expected label text', () => {
    render(<MediaUploader onUploaded={vi.fn()} uploadFn={makeFakeUpload().fn} />);
    expect(screen.getByText('Drop images here')).toBeInTheDocument();
    expect(screen.getByText(/click to browse/i)).toBeInTheDocument();
  });

  it('selecting one file via the hidden input calls uploadFn once with that file', async () => {
    const { fn, pending } = makeFakeUpload();
    render(<MediaUploader onUploaded={vi.fn()} uploadFn={fn} />);
    const input = screen.getByTestId('file-input') as HTMLInputElement;
    await userEvent.upload(input, [fileOf('a.jpg')]);
    expect(pending).toHaveLength(1);
    expect(pending[0]!.file.name).toBe('a.jpg');
  });

  it('shows the file name in the upload queue after selecting', async () => {
    const { fn } = makeFakeUpload();
    render(<MediaUploader onUploaded={vi.fn()} uploadFn={fn} />);
    const input = screen.getByTestId('file-input') as HTMLInputElement;
    await userEvent.upload(input, [fileOf('a.jpg')]);
    expect(screen.getByText('a.jpg')).toBeInTheDocument();
  });

  it('renders a progressbar with aria-valuenow="0" while the upload is pending', async () => {
    const { fn } = makeFakeUpload();
    render(<MediaUploader onUploaded={vi.fn()} uploadFn={fn} />);
    const input = screen.getByTestId('file-input') as HTMLInputElement;
    await userEvent.upload(input, [fileOf('a.jpg')]);
    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuenow', '0');
  });

  it('updates progressbar aria-valuenow when onProgress is called', async () => {
    const { fn, pending } = makeFakeUpload();
    render(<MediaUploader onUploaded={vi.fn()} uploadFn={fn} />);
    const input = screen.getByTestId('file-input') as HTMLInputElement;
    await userEvent.upload(input, [fileOf('a.jpg')]);
    await act(async () => {
      pending[0]!.opts?.onProgress?.(42);
    });
    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuenow', '42');
  });

  it('shows "Uploaded" and calls onUploaded after the upload resolves', async () => {
    const { fn, pending } = makeFakeUpload();
    const onUploaded = vi.fn();
    render(<MediaUploader onUploaded={onUploaded} uploadFn={fn} />);
    const input = screen.getByTestId('file-input') as HTMLInputElement;
    const file = fileOf('a.jpg');
    await userEvent.upload(input, [file]);
    await act(async () => {
      pending[0]!.resolve(sampleResp);
      await pending[0]!.promise.catch(() => undefined);
    });
    expect(screen.getByText('done')).toBeInTheDocument();
    expect(onUploaded).toHaveBeenCalledOnce();
    expect(onUploaded).toHaveBeenCalledWith(sampleResp, file);
  });

  it('handles multi-file upload: three files create three pending entries', async () => {
    const { fn, pending } = makeFakeUpload();
    const onUploaded = vi.fn();
    render(<MediaUploader onUploaded={onUploaded} uploadFn={fn} />);
    const input = screen.getByTestId('file-input') as HTMLInputElement;
    await userEvent.upload(input, [fileOf('x.jpg'), fileOf('y.jpg'), fileOf('z.jpg')]);
    expect(pending).toHaveLength(3);
    await act(async () => {
      pending[0]!.resolve({ ...sampleResp, key: 'x.jpg' });
      pending[1]!.resolve({ ...sampleResp, key: 'y.jpg' });
      pending[2]!.resolve({ ...sampleResp, key: 'z.jpg' });
      await Promise.allSettled(pending.map((p) => p.promise));
    });
    expect(screen.getAllByText('done')).toHaveLength(3);
    expect(onUploaded).toHaveBeenCalledTimes(3);
  });

  it('shows error message and calls onError when uploadFn rejects', async () => {
    const { fn, pending } = makeFakeUpload();
    const onError = vi.fn();
    render(<MediaUploader onUploaded={vi.fn()} onError={onError} uploadFn={fn} />);
    const input = screen.getByTestId('file-input') as HTMLInputElement;
    const file = fileOf('a.jpg');
    await userEvent.upload(input, [file]);
    const error = new Error('Server gone');
    await act(async () => {
      pending[0]!.reject(error);
      await pending[0]!.promise.catch(() => undefined);
    });
    expect(screen.getByText('Server gone')).toBeInTheDocument();
    const errEl = screen.getByText('Server gone');
    expect(errEl).toHaveClass('text-rose-300');
    expect(onError).toHaveBeenCalledOnce();
    expect(onError).toHaveBeenCalledWith(file, error);
  });

  it('drop event triggers uploadFn', () => {
    const { fn, pending } = makeFakeUpload();
    render(<MediaUploader onUploaded={vi.fn()} uploadFn={fn} />);
    const dropzone = screen.getByRole('button');
    fireEvent.drop(dropzone, { dataTransfer: { files: [fileOf('via-drop.png', 'image/png')] } });
    expect(pending).toHaveLength(1);
    expect(pending[0]!.file.name).toBe('via-drop.png');
  });

  it('dragEnter adds highlight class and dragLeave removes it', () => {
    const { fn } = makeFakeUpload();
    render(<MediaUploader onUploaded={vi.fn()} uploadFn={fn} />);
    const dropzone = screen.getByRole('button');
    fireEvent.dragEnter(dropzone, { dataTransfer: { files: [] } });
    expect(dropzone).toHaveClass('border-accent');
    fireEvent.dragLeave(dropzone, { dataTransfer: { files: [] } });
    expect(dropzone).not.toHaveClass('bg-accent/8');
  });

  it('drop with no files does not crash and does not call uploadFn', () => {
    const { fn, pending } = makeFakeUpload();
    render(<MediaUploader onUploaded={vi.fn()} uploadFn={fn} />);
    const dropzone = screen.getByRole('button');
    fireEvent.drop(dropzone, { dataTransfer: { files: [] } });
    expect(pending).toHaveLength(0);
  });

  it('hidden input defaults to accept="image/*"', () => {
    render(<MediaUploader onUploaded={vi.fn()} uploadFn={makeFakeUpload().fn} />);
    const input = screen.getByTestId('file-input');
    expect(input).toHaveAttribute('accept', 'image/*');
  });

  it('custom accept prop is applied to the hidden input', () => {
    render(
      <MediaUploader onUploaded={vi.fn()} uploadFn={makeFakeUpload().fn} accept="image/png,image/webp" />,
    );
    const input = screen.getByTestId('file-input');
    expect(input).toHaveAttribute('accept', 'image/png,image/webp');
  });
});
