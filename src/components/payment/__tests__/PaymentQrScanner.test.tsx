import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { PaymentQrScanner } from '../PaymentQrScanner';

describe('PaymentQrScanner', () => {
  it('renders scanner modal when open', () => {
    render(<PaymentQrScanner isOpen={true} onClose={vi.fn()} onScan={vi.fn()} />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Scan Payment QR Code')).toBeInTheDocument();
  });

  it('parses manual valid address URI submission', () => {
    const onScan = vi.fn();
    const onClose = vi.fn();
    render(<PaymentQrScanner isOpen={true} onClose={onClose} onScan={onScan} />);

    const input = screen.getByPlaceholderText('stellar:... or G...');
    const addr = 'GBRPYHIL2CI3FNQ4AFIXFKVKGMWVDWDBCAGA6XVZZDAML7THV7CANUBB';
    fireEvent.change(input, { target: { value: addr } });
    fireEvent.click(screen.getByRole('button', { name: 'Parse & Use' }));

    expect(onScan).toHaveBeenCalledWith({ recipientAddress: addr });
    expect(onClose).toHaveBeenCalled();
  });
});
