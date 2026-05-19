// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, act, cleanup, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MediaItem } from '@/lib/api';
import { MediaDetail, formatBytes } from '../MediaDetail';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const item: MediaItem = {
  key: 'blog/holiday-photo-abc123.webp',
  size: 152300,
  lastModified: '2026-05-18T10:00:00.000Z',
  url: 'https://cdn.example.test/blog/holiday-photo-abc123.webp',
};

describe('formatBytes', () => {
  it('returns "0 B" for 0', () => {
    expect(formatBytes(0)).toBe('0 B');
  });

  it('returns bytes string for values under 1024', () => {
    expect(formatBytes(1023)).toBe('1023 B');
  });

  it('returns KB with one decimal for 1024', () => {
    expect(formatBytes(1024)).toBe('1.0 KB');
  });

  it('returns MB with one decimal for 1500000', () => {
    expect(formatBytes(1500000)).toBe('1.4 MB');
  });

  it('returns GB with one decimal for 2_000_000_000', () => {
    expect(formatBytes(2_000_000_000)).toBe('1.9 GB');
  });
});

describe('MediaDetail', () => {
  it('renders the filename portion as the visible header', () => {
    render(
      <MediaDetail
        item={item}
        onClose={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    expect(screen.getByText('holiday-photo-abc123.webp')).toBeInTheDocument();
  });

  it('renders the preview image with correct src and alt', () => {
    render(
      <MediaDetail
        item={item}
        onClose={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    const img = screen.getByRole('img');
    expect(img).toHaveAttribute('src', item.url);
    expect(img).toHaveAttribute('alt', item.key);
  });

  it('renders Key row in the description list', () => {
    render(
      <MediaDetail
        item={item}
        onClose={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    const dt = screen.getByText('Key');
    const dd = dt.nextElementSibling;
    expect(dd).toHaveTextContent(item.key);
  });

  it('renders Size row with human-readable value', () => {
    render(
      <MediaDetail
        item={item}
        onClose={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    const dt = screen.getByText('Size');
    const dd = dt.nextElementSibling;
    expect(dd).toHaveTextContent(formatBytes(item.size));
  });

  it('renders Modified row with localised date string', () => {
    render(
      <MediaDetail
        item={item}
        onClose={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    const dt = screen.getByText('Modified');
    const dd = dt.nextElementSibling;
    expect(dd).toHaveTextContent(new Date(item.lastModified).toLocaleString());
  });

  it('renders URL row with the item url', () => {
    render(
      <MediaDetail
        item={item}
        onClose={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    const dt = screen.getByText('URL');
    const dd = dt.nextElementSibling;
    expect(dd).toHaveTextContent(item.url);
  });

  it('close button click fires onClose', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <MediaDetail
        item={item}
        onClose={onClose}
        onDelete={vi.fn()}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('Copy URL button calls clipboardWriter with item.url', async () => {
    const user = userEvent.setup();
    const clipboardWriter = vi.fn().mockResolvedValue(undefined);
    render(
      <MediaDetail
        item={item}
        onClose={vi.fn()}
        onDelete={vi.fn()}
        clipboardWriter={clipboardWriter}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Copy URL' }));
    expect(clipboardWriter).toHaveBeenCalledOnce();
    expect(clipboardWriter).toHaveBeenCalledWith(item.url);
  });

  it('shows "Copied!" after a successful copy', async () => {
    const user = userEvent.setup();
    const clipboardWriter = vi.fn().mockResolvedValue(undefined);
    render(
      <MediaDetail
        item={item}
        onClose={vi.fn()}
        onDelete={vi.fn()}
        clipboardWriter={clipboardWriter}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Copy URL' }));
    expect(await screen.findByRole('button', { name: /copied/i })).toBeInTheDocument();
  });

  it('resets button back to "Copy URL" after 1500ms', async () => {
    vi.useFakeTimers();
    const clipboardWriter = vi.fn().mockResolvedValue(undefined);
    render(
      <MediaDetail
        item={item}
        onClose={vi.fn()}
        onDelete={vi.fn()}
        clipboardWriter={clipboardWriter}
      />,
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy URL' }));
      // flush the resolved clipboardWriter promise
      await Promise.resolve();
    });
    expect(screen.getByRole('button', { name: /copied/i })).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(screen.getByRole('button', { name: 'Copy URL' })).toBeInTheDocument();
  });

  it('does NOT call onDelete when confirmDelete returns false', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    render(
      <MediaDetail
        item={item}
        onClose={vi.fn()}
        onDelete={onDelete}
        confirmDelete={() => false}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Delete media' }));
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('calls onDelete with item when confirmDelete returns true', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn().mockResolvedValue(undefined);
    render(
      <MediaDetail
        item={item}
        onClose={vi.fn()}
        onDelete={onDelete}
        confirmDelete={() => true}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Delete media' }));
    expect(onDelete).toHaveBeenCalledOnce();
    expect(onDelete).toHaveBeenCalledWith(item);
  });

  it('shows "Deleting…" and disabled while onDelete is pending, re-enables after resolve', async () => {
    const user = userEvent.setup();
    let resolve!: () => void;
    const promise = new Promise<void>((r) => {
      resolve = r;
    });
    const onDelete = vi.fn().mockReturnValue(promise);
    render(
      <MediaDetail
        item={item}
        onClose={vi.fn()}
        onDelete={onDelete}
        confirmDelete={() => true}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Delete media' }));
    const deleteBtn = screen.getByRole('button', { name: 'Deleting…' });
    expect(deleteBtn).toBeDisabled();
    await act(async () => {
      resolve();
      await promise;
    });
    expect(screen.getByRole('button', { name: 'Delete media' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete media' })).not.toBeDisabled();
  });

  it('re-enables the delete button when onDelete rejects', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn().mockRejectedValue(new Error('Server error'));
    render(
      <MediaDetail
        item={item}
        onClose={vi.fn()}
        onDelete={onDelete}
        confirmDelete={() => true}
      />,
    );
    await act(async () => {
      await user.click(screen.getByRole('button', { name: 'Delete media' }));
    });
    expect(screen.getByRole('button', { name: 'Delete media' })).not.toBeDisabled();
  });
});
