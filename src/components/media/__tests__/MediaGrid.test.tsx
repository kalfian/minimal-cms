// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
import { afterEach, describe, it, expect, vi } from 'vitest';
import { render, screen, within, cleanup } from '@testing-library/react';

afterEach(() => {
  cleanup();
});
import userEvent from '@testing-library/user-event';
import type { MediaItem } from '@/lib/api';
import { MediaGrid } from '../MediaGrid';

const items: MediaItem[] = [
  {
    key: 'blog/holiday-photo-abc123.webp',
    size: 102400,
    lastModified: '2024-01-01T00:00:00.000Z',
    url: 'https://cdn.example.com/blog/holiday-photo-abc123.webp',
  },
  {
    key: 'blog/portrait-xyz789.jpg',
    size: 204800,
    lastModified: '2024-02-01T00:00:00.000Z',
    url: 'https://cdn.example.com/blog/portrait-xyz789.jpg',
  },
  {
    key: 'uploads/logo.png',
    size: 4096,
    lastModified: '2024-03-01T00:00:00.000Z',
    url: 'https://cdn.example.com/uploads/logo.png',
  },
];

describe('MediaGrid', () => {
  it('renders one tile per item with img src matching item.url and aria-label matching item.key', () => {
    render(<MediaGrid items={items} onSelect={vi.fn()} />);

    for (const item of items) {
      const btn = screen.getByRole('button', { name: item.key });
      const img = within(btn).getByRole('img');
      expect(img).toHaveAttribute('src', item.url);
    }
  });

  it('renders the trailing filename portion as visible text inside each tile', () => {
    render(<MediaGrid items={items} onSelect={vi.fn()} />);

    for (const item of items) {
      const filename = item.key.split('/').pop()!;
      const btn = screen.getByRole('button', { name: item.key });
      expect(within(btn).getByText(filename)).toBeInTheDocument();
    }
  });

  it('clicking a tile fires onSelect with that exact item', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<MediaGrid items={items} onSelect={onSelect} />);

    await user.click(screen.getByRole('button', { name: items[1]!.key }));

    expect(onSelect).toHaveBeenCalledOnce();
    expect(onSelect).toHaveBeenCalledWith(items[1]);
  });

  it('pressing Enter on a focused tile fires onSelect', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<MediaGrid items={items} onSelect={onSelect} />);

    const btn = screen.getByRole('button', { name: items[0]!.key });
    btn.focus();
    await user.keyboard('{Enter}');

    expect(onSelect).toHaveBeenCalledOnce();
    expect(onSelect).toHaveBeenCalledWith(items[0]);
  });

  it('applies ring-accent class to the selected tile', () => {
    render(<MediaGrid items={items} onSelect={vi.fn()} selectedKey={items[2]!.key} />);

    const selectedBtn = screen.getByRole('button', { name: items[2]!.key });
    expect(selectedBtn).toHaveClass('border-accent');
  });

  it('does not apply ring-accent to non-selected tiles', () => {
    render(<MediaGrid items={items} onSelect={vi.fn()} selectedKey={items[2]!.key} />);

    const unselectedBtn0 = screen.getByRole('button', { name: items[0]!.key });
    const unselectedBtn1 = screen.getByRole('button', { name: items[1]!.key });
    expect(unselectedBtn0).not.toHaveClass('ring-accent');
    expect(unselectedBtn1).not.toHaveClass('ring-accent');
  });

  it('renders default empty message when items is empty and not loading', () => {
    render(<MediaGrid items={[]} onSelect={vi.fn()} />);

    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('No media yet.');
  });

  it('renders custom emptyMessage when provided', () => {
    render(<MediaGrid items={[]} onSelect={vi.fn()} emptyMessage="Upload your first image." />);

    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Upload your first image.');
  });

  it('renders loading skeleton with 12 placeholder children when loading=true', () => {
    render(<MediaGrid items={[]} onSelect={vi.fn()} loading={true} />);

    const skeleton = screen.getByTestId('media-grid-skeleton');
    expect(skeleton).toBeInTheDocument();
    expect(skeleton.children).toHaveLength(12);
  });

  it('shows skeleton and no item tiles when loading=true even with non-empty items', () => {
    render(<MediaGrid items={items} onSelect={vi.fn()} loading={true} />);

    expect(screen.getByTestId('media-grid-skeleton')).toBeInTheDocument();
    for (const item of items) {
      expect(screen.queryByRole('button', { name: item.key })).toBeNull();
    }
  });
});
