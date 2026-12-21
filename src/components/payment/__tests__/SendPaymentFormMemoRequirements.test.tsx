import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SendPaymentForm } from '../SendPaymentForm';

describe('SendPaymentForm Memo Requirements and Review UX', () => {
  const mockOnSubmit = vi.fn();
  const contactsWithMemoReq = [
    {
      id: 'exchange-1',
      name: 'Exmo Exchange',
      address: 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      tokenType: 'XLM',
      defaultMemoType: 'id',
      defaultMemo: '12345678',
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    mockOnSubmit.mockResolvedValue({ status: 'confirmed', transactionHash: 'hash-test' });
  });

  it('distinguishes destination-required memo from optional note and displays indicator', async () => {
    render(<SendPaymentForm onSubmit={mockOnSubmit} contacts={contactsWithMemoReq} />);

    const addressInput = screen.getByLabelText(/Recipient Address/i);
    fireEvent.change(addressInput, { target: { value: 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' } });

    expect(await screen.findByText(/Required by destination/i)).toBeInTheDocument();
  });

  it('includes memo type and requirement status in the final review modal', async () => {
    render(<SendPaymentForm onSubmit={mockOnSubmit} contacts={contactsWithMemoReq} />);

    fireEvent.change(screen.getByLabelText(/Recipient Address/i), {
      target: { value: 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' },
    });
    fireEvent.change(screen.getByLabelText(/Amount/i), {
      target: { value: '50' },
    });

    const reviewButton = screen.getByRole('button', { name: /Review Payment/i });
    fireEvent.click(reviewButton);

    await waitFor(() => {
      expect(screen.getByText(/Mandatory \(Destination Required\)/i)).toBeInTheDocument();
      expect(screen.getByText(/Memo Type:/i)).toBeInTheDocument();
    });
  });
});
