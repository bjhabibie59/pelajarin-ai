import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AiTutorChat } from '@/components/AiTutorChat/AiTutorChat';
import type { ChatMessage } from '@/lib/types';

const msg = (id: string, role: 'user' | 'assistant', content: string): ChatMessage => ({
  id,
  material_id: 'm1',
  role,
  content,
  created_at: '2026-01-01T00:00:00Z',
});

describe('AiTutorChat', () => {
  it('shows the remaining quota and empty hint', () => {
    render(<AiTutorChat messages={[]} onSend={() => {}} remainingQuota={7} />);
    expect(screen.getByText('Sisa kuota: 7')).toBeInTheDocument();
    expect(screen.getByText(/Tanyakan apa pun/)).toBeInTheDocument();
  });

  it('hides quota when undefined (Pro tier)', () => {
    render(<AiTutorChat messages={[]} onSend={() => {}} />);
    expect(screen.queryByText(/Sisa kuota/)).not.toBeInTheDocument();
  });

  it('renders user and assistant messages', () => {
    render(
      <AiTutorChat
        messages={[msg('1', 'user', 'Apa itu mean?'), msg('2', 'assistant', 'Rata-rata.')]}
        onSend={() => {}}
      />,
    );
    expect(screen.getByText('Apa itu mean?')).toBeInTheDocument();
    expect(screen.getByText('Rata-rata.')).toBeInTheDocument();
  });

  it('sends trimmed input and clears the field', async () => {
    const user = userEvent.setup();
    const onSend = vi.fn().mockResolvedValue(undefined);
    render(<AiTutorChat messages={[]} onSend={onSend} />);

    const input = screen.getByPlaceholderText('Tulis pertanyaan...');
    await user.type(input, '  jelaskan slide 3  ');
    await user.click(screen.getByRole('button', { name: 'Kirim pesan' }));

    expect(onSend).toHaveBeenCalledWith('jelaskan slide 3');
    await waitFor(() => expect(input).toHaveValue(''));
  });

  it('keeps the input when onSend fails', async () => {
    const user = userEvent.setup();
    const onSend = vi.fn().mockRejectedValue(new Error('gagal'));
    render(<AiTutorChat messages={[]} onSend={onSend} />);

    const input = screen.getByPlaceholderText('Tulis pertanyaan...');
    await user.type(input, 'pertanyaan penting');
    await user.click(screen.getByRole('button', { name: 'Kirim pesan' }));

    await waitFor(() => expect(onSend).toHaveBeenCalled());
    expect(input).toHaveValue('pertanyaan penting');
  });

  it('disables the input when disabled', () => {
    render(<AiTutorChat messages={[]} onSend={() => {}} disabled />);
    expect(screen.getByPlaceholderText('Tulis pertanyaan...')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Kirim pesan' })).toBeDisabled();
  });

  it('shows the error banner with a retry button that resends the retained input', async () => {
    const user = userEvent.setup();
    const onSend = vi.fn().mockResolvedValue(undefined);
    render(
      <AiTutorChat messages={[]} onSend={onSend} error="AI sedang sibuk" />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('AI sedang sibuk');

    const input = screen.getByPlaceholderText('Tulis pertanyaan...');
    await user.type(input, 'jelaskan slide 2');
    await user.click(screen.getByRole('button', { name: /Coba lagi/i }));

    await waitFor(() =>
      expect(onSend).toHaveBeenLastCalledWith('jelaskan slide 2'),
    );
    await waitFor(() => expect(input).toHaveValue(''));
  });

  it('hides the error banner when no error is present', () => {
    render(<AiTutorChat messages={[]} onSend={() => {}} />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Coba lagi/i }),
    ).not.toBeInTheDocument();
  });
});
