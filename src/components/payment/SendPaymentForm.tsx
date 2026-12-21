'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { PAYMENT_DRAFTS_STORAGE_KEY } from '@/utils/format';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { StellarNetworkBadge } from '@/components/wallet/StellarNetworkBadge';
import {
  createPaymentIdempotencyKey,
  isPaymentOutcomeUnknown,
  PaymentOutcomeUnknownError,
} from '@/utils/paymentOutcome';
import { sendPaymentSchema } from '@/utils/validation';
import ContactPicker from './ContactPicker';
import {
  CheckCircle,
  Loader2,
  AlertTriangle,
  Send,
  User,
  X,
  XCircle,
  HelpCircle,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import toast from 'react-hot-toast';
import { getStoredLanguage, t as translateMessage, translateValidation, type Language } from '@/lib/i18n/i18n';
import { LiveAnnouncer, SILENT_TOAST, type Announcement } from '@/components/ui/LiveAnnouncer';
import { parseStellarPaymentUri } from '@/utils/paymentUri';
import {
  Contact,
  ContactMemoType,
  ContactSelection,
  PaymentStatusResult,
  PaymentSubmissionResult,
  SendPaymentRequest,
  SUPPORTED_ASSETS,
  TokenType,
} from '@/types';

/** Normalizes a Stellar-style address for case-insensitive UX comparison only. */
function normalizeAddress(address?: string | null): string {
  return address ? address.trim().toUpperCase() : '';
}

/** Max lengths mirror the Stellar memo limits enforced by the schema. */
type PaymentPhase = 'editing' | 'review';

const MEMO_MAX_LENGTH: Record<Exclude<ContactMemoType, 'none'>, number> = {
  text: 28,
  id: 20,
  hash: 64,
};

type PaymentPhase = 'editing' | 'review' | 'submitting' | 'success' | 'failed' | 'uncertain';

interface SendPaymentFormProps {
  /**
   * Submit the reviewed payment. Receives a fresh idempotency key so a retry of
   * the same logical payment cannot create a duplicate on-chain transfer.
   * May resolve to a submission result, or void for legacy callers.
   */
  onSubmit: (
    data: SendPaymentRequest,
    idempotencyKey: string,
  ) => Promise<PaymentSubmissionResult | void>;
  /** Poll the backend for the outcome of a payment whose result was uncertain. */
  onCheckStatus?: (idempotencyKey: string) => Promise<PaymentStatusResult>;
  contacts: Array<Contact | ContactSelection>;
  isLoading?: boolean;
  /** When false the form keeps the draft but blocks submission. Defaults to online. */
  isOnline?: boolean;
  defaultTokenType?: TokenType;
  /**
   * The signed-in wallet address. When provided, the form warns the user if the
   * recipient matches it. Advisory only — the backend is the authoritative check.
   */
  senderAddress?: string;
  /** Optional contact id to preselect once contacts have loaded. */
  initialContactId?: string;
  /** SEP-7/Stellar payment URI to parse into an editable draft. */
  initialPaymentUri?: string;
}

export const SendPaymentForm: React.FC<SendPaymentFormProps> = ({
  onSubmit,
  onCheckStatus,
  contacts,
  isLoading = false,
  isOnline = true,
  defaultTokenType = 'XLM',
  senderAddress,
  initialContactId,
  initialPaymentUri,
}) => {
  const language = getStoredLanguage() as Language;
  const t = (path: string) => translateMessage(language, path);
  const tv = (message: string | undefined) => translateValidation(language, message);

  const [selectedContact, setSelectedContact] = useState<ContactSelection | null>(null);
  const [isContactPickerOpen, setIsContactPickerOpen] = useState(false);
  const [isSelfTransfer, setIsSelfTransfer] = useState(false);
  const [selfTransferAcknowledged, setSelfTransferAcknowledged] = useState(false);

  // Screen-reader status for submission (#307)
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);

  // Review / safe-status flow
  const [reviewPayment, setReviewPayment] = useState<SendPaymentRequest | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null);
  const [paymentPhase, setPaymentPhase] = useState<PaymentPhase>('editing');
  const [paymentResult, setPaymentResult] = useState<PaymentSubmissionResult | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [statusCheckMessage, setStatusCheckMessage] = useState<string | null>(null);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [paymentUriValue, setPaymentUriValue] = useState(initialPaymentUri ?? "");
  const [paymentUriNotice, setPaymentUriNotice] = useState<string | null>(null);

  // Offline draft retention: set when a submission could not reach the service,
  // or when connectivity returns while a draft is still filled in.
  const [retryAvailable, setRetryAvailable] = useState(false);
  const [quoteExpiresAt, setQuoteExpiresAt] = useState<string | null>(null);
  const [quoteCreatedAt, setQuoteCreatedAt] = useState<string | null>(null);
  const [quoteAccount, setQuoteAccount] = useState<string | null>(null);
  const [quoteNetwork, setQuoteNetwork] = useState<string | null>(null);
  const [quoteSecondsRemaining, setQuoteSecondsRemaining] = useState(0);
  const [contextChanged, setContextChanged] = useState(false);
  const wasOfflineRef = useRef(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
    setValue,
    watch,
    getValues,
    reset,
    trigger,
    clearErrors,
  } = useForm<SendPaymentRequest>({
    resolver: zodResolver(sendPaymentSchema),
    shouldFocusError: true,
    defaultValues: {
      tokenType: defaultTokenType,
      memoType: 'none',
    },
  });

  const watchedToken = watch('tokenType');
  const watchedMemoType = watch('memoType');
  const watchedMemo = watch('memo');
  const memoTypeRegistration = register('memoType');
  const watchedRecipient = watch('recipientAddress');
  const watchedAmount = watch('amount');
  const hasPaymentDraft = Boolean(watchedRecipient?.trim() || watchedAmount);
  const selectionSummary = `${watchedAmount || 'No amount'} ${watchedToken || defaultTokenType} payment to ${watchedRecipient || 'no recipient'}`;

useEffect(() => {
    if (!isOnline) {
      wasOfflineRef.current = true;
      return;
    }
    if (wasOfflineRef.current && hasPaymentDraft) {
      setRetryAvailable(true);
    }
    wasOfflineRef.current = false;
  }, [isOnline, hasPaymentDraft]);

  // Restore incomplete payment draft on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(PAYMENT_DRAFTS_STORAGE_KEY);
      if (raw) {
        const draft = JSON.parse(raw);
        if (draft && typeof draft === 'object') {
          if (draft.recipientAddress) setValue('recipientAddress', draft.recipientAddress);
          if (draft.amount) setValue('amount', draft.amount);
          if (draft.tokenType) setValue('tokenType', draft.tokenType);
          if (draft.memoType) setValue('memoType', draft.memoType);
          if (draft.memo) setValue('memo', draft.memo);
          if (draft.recipientAddress && senderAddress) {
            setIsSelfTransfer(normalizeAddress(draft.recipientAddress) === normalizeAddress(senderAddress));
          }
        }
      }
    } catch {
      // Ignore storage read failures
    }
  }, [setValue, senderAddress]);

  // Save payment draft across sessions on field changes (excluding signing material)
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        if (hasPaymentDraft) {
          const draftData = {
            recipientAddress: watchedRecipient,
            amount: watchedAmount,
            tokenType: watchedToken,
            memoType: watchedMemoType,
            memo: watchedMemo,
            updatedAt: Date.now(),
          };
          localStorage.setItem(PAYMENT_DRAFTS_STORAGE_KEY, JSON.stringify(draftData));
        } else {
          localStorage.removeItem(PAYMENT_DRAFTS_STORAGE_KEY);
        }
      } catch {
        // Ignore storage write failures
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [watchedRecipient, watchedAmount, watchedToken, watchedMemoType, watchedMemo, hasPaymentDraft]);

  useEffect(() => {
    if (!isOnline) {
      wasOfflineRef.current = true;
      return;
    }
    if (wasOfflineRef.current && hasPaymentDraft) {
      setRetryAvailable(true);
    }
    wasOfflineRef.current = false;
  }, [isOnline, hasPaymentDraft]);



  const applyContactSelection = (contact: ContactSelection) => {
    setSelectedContact(contact);
    setValue('recipientAddress', contact.address);
    setValue('tokenType', contact.tokenType);
    handleRecipientChange(contact.address);

    // Prefill memo preset only when the contact carries one.
    // The user remains free to edit or clear these values before submitting.
    if (contact.defaultMemo && contact.defaultMemoType && contact.defaultMemoType !== 'none') {
      setValue('memo', contact.defaultMemo);
      setValue('memoType', contact.defaultMemoType);
    } else {
      setValue('memo', '');
      setValue('memoType', 'none');
    }
  };
const applyPaymentUri = (value: string) => {
    const parsed = parseStellarPaymentUri(value);
    if (!parsed.ok) {
      const messages: Record<string, string> = {
        unsupported_scheme: "Only supported stellar: payment links can be imported.",
        missing_destination: "The payment link is missing a Stellar destination.",
        invalid_amount: "The payment link contains an invalid amount.",
        unsupported_asset: "The asset in this payment link is not supported.",
        unsupported_memo: "The payment link uses an unsupported memo type.",
        invalid_memo: "The memo in this payment link is invalid.",
      };
      setPaymentUriNotice(messages[parsed.reason]);
      return;
    }

    setValue("recipientAddress", parsed.draft.recipientAddress);
    setValue("amount", parsed.draft.amount ?? "");
    setValue("tokenType", parsed.draft.tokenType);
    setValue("memoType", parsed.draft.memoType ?? "none");
    setValue("memo", parsed.draft.memo ?? "");
    handleRecipientChange(parsed.draft.recipientAddress);
    setPaymentUriNotice("Payment link parsed. Review the draft before sending.");
  };

  useEffect(() => {
    if (initialPaymentUri) applyPaymentUri(initialPaymentUri);
    // Apply only once when the route supplies a payment URI.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPaymentUri]);
  // Preselect contact when initialContactId is provided and contacts are loaded
  useEffect(() => {
    if (!initialContactId || contacts.length === 0 || selectedContact) return;
    const match = contacts.find((c) => c.id === initialContactId) as ContactSelection | undefined;
    if (match) {
      applyContactSelection({
        id: match.id,
        name: match.name,
        address: match.address,
        tokenType: match.tokenType,
        avatar: match.avatar,
        isFavorite: match.isFavorite,
        lastUsed: match.lastUsed,
        defaultMemo: match.defaultMemo,
        defaultMemoType: match.defaultMemoType,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialContactId, contacts, selectedContact]);

  // Check self-transfer on every address field change
  const handleRecipientChange = (value: string) => {
    if (senderAddress && value.trim().length > 0) {
      const isSelf = normalizeAddress(value) === normalizeAddress(senderAddress);
      setIsSelfTransfer(isSelf);
      if (!isSelf) setSelfTransferAcknowledged(false);
    } else {
      setIsSelfTransfer(false);
      setSelfTransferAcknowledged(false);
    }
  };

  const handleContactSelect = (contact: ContactSelection) => {
    applyContactSelection(contact);
    toast.success(`Selected ${contact.name}`);
  };

  const handleClearContact = () => {
    setSelectedContact(null);
    setValue('recipientAddress', '');
    setIsSelfTransfer(false);
    setSelfTransferAcknowledged(false);
  };

  const handleMemoTypeChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const nextType = event.target.value as SendPaymentRequest['memoType'];
    setValue('memoType', nextType);
    if (nextType === 'none') setValue('memo', '');
  };

  const handleMemoTypeChange = (value: string) => {
    if (value === 'none') {
      setValue('memo', '');
      setValue('memoType', 'none');
      clearErrors(['memo', 'memoType']);
    } else {
      setValue('memoType', value as SendPaymentRequest['memoType']);
      void trigger();
    }
  };

  /** Strip empty memo values; 'none' is kept so the reviewed payload matches what was shown. */
  const sanitizePaymentData = (data: SendPaymentRequest): SendPaymentRequest => {
    const memoType = data.memoType;
    const hasMemo = !!memoType && memoType !== 'none' && !!data.memo?.trim();
    return {
      ...data,
      memo: hasMemo ? data.memo!.trim() : undefined,
      memoType: hasMemo || memoType === 'none' ? memoType : undefined,
      recipientContactId: selectedContact?.id,
    };
  };

  const selectionSummary = [
    watchedRecipient ? `Recipient ${watchedRecipient}` : null,
    watchedAmount ? `Amount ${watchedAmount} ${watchedToken ?? ''}`.trim() : null,
    watchedMemoType && watchedMemoType !== 'none' && watchedMemo
      ? `Memo ${watchedMemo} (${watchedMemoType})`
      : null,
  ]
    .filter(Boolean)
    .join('. ');

  const handleFormSubmit = (data: SendPaymentRequest) => {
    // Guard: warn user about self-transfer but allow them to proceed after
    // acknowledging. This is a UX safeguard only — the backend is the
    // authoritative check.
    if (isSelfTransfer && !selfTransferAcknowledged) {

      return;
    }

    const sanitizedData: SendPaymentRequest = {
      ...data,
      memo: data.memoType === 'none' ? undefined : data.memo?.trim() || undefined,
    };
    const now = new Date();
    const network = getStellarNetwork();
    const account = senderAddress?.trim() || null;
    setReviewPayment(sanitizedData);
    setQuoteCreatedAt(now.toISOString());
    setQuoteExpiresAt(new Date(now.getTime() + 5 * 60 * 1000).toISOString());
    setQuoteAccount(account);
    setQuoteNetwork(network);
    setQuoteSecondsRemaining(5 * 60);
    setContextChanged(false);
      return;
    }
    setReviewPayment(sanitizePaymentData(data));
    setIdempotencyKey(createPaymentIdempotencyKey());
    setPaymentError(null);
    setPaymentPhase('review');
  };

  const closeReview = () => {
    if (paymentPhase === 'submitting') return;
    setPaymentPhase('editing');
    setReviewPayment(null);
    setIdempotencyKey(null);
    setQuoteExpiresAt(null);
    setQuoteCreatedAt(null);
    setQuoteAccount(null);
    setQuoteNetwork(null);
    setContextChanged(false);
  };

  useEffect(() => {
    if (paymentPhase !== 'review' || !quoteExpiresAt) return;
    const updateQuote = () => {
      const remaining = Math.max(0, Math.ceil((Date.parse(quoteExpiresAt) - Date.now()) / 1000));
      setQuoteSecondsRemaining(remaining);
    };
    updateQuote();
    const timer = window.setInterval(updateQuote, 1000);
    return () => window.clearInterval(timer);
  }, [paymentPhase, quoteExpiresAt]);

  useEffect(() => {
    if (paymentPhase !== 'review') return;
    const changed =
      (quoteNetwork !== null && quoteNetwork !== getStellarNetwork()) ||
      (quoteAccount === null
        ? Boolean(senderAddress?.trim())
        : normalizeAddress(quoteAccount) !== normalizeAddress(senderAddress));
    setContextChanged(changed);
  }, [paymentPhase, quoteNetwork, quoteAccount, senderAddress]);

  const confirmPayment = async () => {
    if (!reviewPayment || !idempotencyKey) return;
    if (quoteExpiresAt && Date.parse(quoteExpiresAt) <= Date.now()) {
      setPaymentError('This payment quote has expired. Return to edit and create a fresh review.');
      return;
    }
    if (contextChanged) {
      setPaymentError('The network or wallet account changed. Return to edit and review the payment again.');
      return;
    }
  const applySubmissionResult = (result: PaymentSubmissionResult | void) => {
    if (!result) {
      // Legacy callers resolve void; treat a resolved submission as confirmed by the caller.
      setPaymentResult({ status: 'confirmed' });
      setPaymentPhase('success');
      setAnnouncement({ text: 'Payment sent.', tone: 'polite' });
      return;
    }
    setPaymentResult(result);
    if (result.status === 'failed') {
      setPaymentError(result.message || 'The payment failed.');
      setPaymentPhase('failed');
      setAnnouncement({ text: 'Payment failed.', tone: 'assertive' });
    } else if (result.status === 'pending' || result.status === 'submitted') {
      setPaymentPhase('submitting');
      setAnnouncement({ text: 'Payment submitted and waiting for confirmation.', tone: 'polite' });
    } else {
      setPaymentPhase('success');
      setAnnouncement({ text: 'Payment confirmed.', tone: 'polite' });
    }
  };

  const executePayment = async (payment: SendPaymentRequest, key: string) => {
    if (paymentPhase === 'submitting') return;

    setPaymentPhase('submitting');
    setPaymentError(null);
    setStatusCheckMessage(null);
    setAnnouncement({ text: 'Sending payment…', tone: 'polite' });
    try {
      const result = await onSubmit(reviewPayment, idempotencyKey);
      if (result && isPaymentOutcomeUnknown(result.status)) {
        setStatusCheckMessage('Submission outcome is uncertain. Check status before retrying.');
        setRetryAvailable(true);
      } else {
        setPaymentResult(result ?? null);
        setPaymentPhase('editing');
        setReviewPayment(null);
        setIdempotencyKey(null);
      }
    } catch (error: unknown) {
      setPaymentError(error instanceof Error ? error.message : 'Payment could not be submitted.');
      const result = await onSubmit(payment, key);
      applySubmissionResult(result);
    } catch (error: unknown) {
      if (isPaymentOutcomeUnknown(error) || error instanceof PaymentOutcomeUnknownError) {
        // The request may have reached the service — never claim it failed.
        setPaymentPhase('uncertain');
        setPaymentError(
          error instanceof Error
            ? error.message
            : 'We could not confirm whether the payment was submitted.',
        );
        setAnnouncement({ text: 'Payment status is uncertain. Check its status before retrying.', tone: 'assertive' });
      } else {
        const message = error instanceof Error ? error.message : 'Payment submission failed.';
        setPaymentResult(null);
        setPaymentError(message);
        setPaymentPhase('failed');
        setAnnouncement({ text: `Payment failed: ${message}`, tone: 'assertive' });
        toast.error(message, SILENT_TOAST);
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setRetryAvailable(true);
        }
      }
    }
  };

  const confirmPayment = () => {
    if (!reviewPayment || !idempotencyKey) return;
    return executePayment(reviewPayment, idempotencyKey);
  };

  const handleRetryPayment = () => {
    const parsed = sendPaymentSchema.safeParse(getValues());
    if (!parsed.success) return;
    setRetryAvailable(false);
    return executePayment(sanitizePaymentData(parsed.data), createPaymentIdempotencyKey());
  };

  const handleCheckStatus = async () => {
    if (!idempotencyKey || !onCheckStatus || isCheckingStatus) return;
    setIsCheckingStatus(true);
    setStatusCheckMessage(null);
    try {
      const status = await onCheckStatus(idempotencyKey);
      setStatusCheckMessage(`Status: ${status.status}${status.transactionHash ? ` — ${status.transactionHash}` : ''}`);
      if (status.status === 'confirmed' || status.status === 'submitted' || status.status === 'pending') {
        setPaymentResult({ status: status.status === 'pending' ? 'pending' : status.status, transactionHash: status.transactionHash, transactionId: status.transactionId, message: status.message });
        setPaymentPhase(status.status === 'confirmed' ? 'success' : 'submitting');
        setAnnouncement({ text: `Payment status: ${status.status}.`, tone: 'polite' });
      } else if (status.status === 'failed') {
        setPaymentError(status.message || 'The payment failed.');
        setPaymentPhase('failed');
        setAnnouncement({ text: 'Payment failed.', tone: 'assertive' });
      } else {
        setStatusCheckMessage('No payment found for this request yet.');
      }
    } catch (error: unknown) {
      setStatusCheckMessage(error instanceof Error ? error.message : 'Status check failed.');
    } finally {
      setIsCheckingStatus(false);
    }
  };

  const resetFlow = () => {
    setPaymentPhase('editing');
    setReviewPayment(null);
    setIdempotencyKey(null);
    setPaymentResult(null);
    setPaymentError(null);
    setStatusCheckMessage(null);
    setRetryAvailable(false);
    reset({ tokenType: defaultTokenType, memoType: 'none' });
    setSelectedContact(null);
    setIsSelfTransfer(false);
    setSelfTransferAcknowledged(false);
  };

  const isBusy = paymentPhase === 'submitting';

  return (
    <div className="space-y-6">
      <LiveAnnouncer announcement={announcement} />

      {/* Contact Selection */}
      <Card className="p-4 space-y-3">
        <div>
          <label htmlFor="payment-uri" className="mb-2 block text-sm font-medium text-gray-300">Import a Stellar payment link</label>
          <div className="flex gap-2">
            <Input
              id="payment-uri"
              value={paymentUriValue}
              onChange={(event) => setPaymentUriValue(event.target.value)}
              placeholder="stellar:..."
              className="min-w-0 flex-1 font-mono text-sm"
              helperText="Supported: stellar: addresses with amount, asset, and memo fields. Nothing is sent automatically."
            />
            <Button type="button" variant="secondary" onClick={() => applyPaymentUri(paymentUriValue)}>Parse draft</Button>
          </div>
          {paymentUriNotice && (
            <p role="status" className={`mt-2 text-xs ${paymentUriNotice.startsWith('Payment link parsed') ? 'text-emerald-300' : 'text-amber-300'}`}>
              {paymentUriNotice}
            </p>
          )}
        </div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-white">Recipient</h3>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsContactPickerOpen(true)}
            className="text-blue-400 hover:text-blue-300"
          >
            <User className="h-4 w-4 mr-1" aria-hidden="true" />
            {t("payment.selectContact")}
          </Button>
        </div>

        {selectedContact ? (
          <div className="flex items-center justify-between p-3 bg-blue-500/10 border border-blue-500/30 rounded-lg">
            <div className="flex items-center space-x-3">
              <div
                aria-hidden="true"
                className="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center text-white font-semibold text-sm"
              >
                {selectedContact.name.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <p className="font-medium text-white">{selectedContact.name}</p>
                <p className="text-xs text-gray-400">{selectedContact.tokenType}</p>
                {selectedContact.defaultMemo && selectedContact.defaultMemoType && selectedContact.defaultMemoType !== 'none' && (
                  <p className="text-xs text-blue-300 mt-0.5">
                    Memo preset applied — you can edit it below
                  </p>
                )}
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleClearContact}
              className="text-gray-400 hover:text-white"
              aria-label={`Remove ${selectedContact.name} as recipient`}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        ) : (
          <div className="text-center py-4 text-gray-500 text-sm">
            {t("payment.selectContactHint")}
          </div>
        )}
      </Card>

      {/* Payment status panel — shown after a payment leaves 'editing'/'review' */}
      {paymentPhase !== 'editing' && paymentPhase !== 'review' && (
        <Card className="p-6" role="status">
          <div className="space-y-4">
            {paymentPhase === 'success' && (
              <div className="flex items-start gap-3">
                <CheckCircle className="h-6 w-6 text-green-400 mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <h3 className="font-semibold text-white">Payment confirmed</h3>
                  <p className="text-sm text-gray-300">
                    {paymentResult?.transactionHash || paymentResult?.transactionId ? (
                      <>Transaction: <span className="font-mono">{paymentResult.transactionHash ?? paymentResult.transactionId}</span></>
                    ) : (
                      paymentResult?.message || 'Your payment was confirmed.'
                    )}
                  </p>
                </div>
              </div>
            )}

            {paymentPhase === 'submitting' && (
              <div className="flex items-start gap-3">
                <Loader2 className="h-6 w-6 text-blue-400 mt-0.5 shrink-0 animate-spin" aria-hidden="true" />
                <div>
                  <h3 className="font-semibold text-white">Payment submitted</h3>
                  <p className="text-sm text-gray-300">
                    {paymentResult?.transactionHash || paymentResult?.transactionId ? (
                      <>Transaction: <span className="font-mono">{paymentResult.transactionHash ?? paymentResult.transactionId}</span></>
                    ) : (
                      'Waiting for ledger confirmation…'
                    )}
                  </p>
                </div>
              </div>
            )}

            {paymentPhase === 'failed' && (
              <div className="flex items-start gap-3">
                <XCircle className="h-6 w-6 text-red-400 mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <h3 className="font-semibold text-white">Payment failed</h3>
                  <p role="alert" className="text-sm text-red-300">{paymentError || 'The payment could not be completed.'}</p>
                </div>
              </div>
            )}

            {paymentPhase === 'uncertain' && (
              <div className="flex items-start gap-3">
                <HelpCircle className="h-6 w-6 text-amber-400 mt-0.5 shrink-0" aria-hidden="true" />
                <div className="flex-1">
                  <h3 className="font-semibold text-white">Payment status unknown</h3>
                  <p role="alert" className="text-sm text-amber-200">
                    {paymentError || 'We could not confirm whether the payment was submitted.'}
                  </p>
                  <p className="mt-1 text-xs text-gray-400">
                    Check the status before retrying — resubmitting could create a duplicate payment.
                  </p>
                  {onCheckStatus && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="mt-3"
                      onClick={() => void handleCheckStatus()}
                      disabled={isCheckingStatus}
                    >
                      {isCheckingStatus ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                      Check payment status
                    </Button>
                  )}
                  {statusCheckMessage && (
                    <p role="status" className="mt-2 text-sm text-gray-200">{statusCheckMessage}</p>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-2">
              {(paymentPhase === 'success' || paymentPhase === 'failed') && (
                <Button type="button" onClick={resetFlow}>
                  {paymentPhase === 'success' ? 'Send another payment' : 'Try again'}
                </Button>
              )}
              {paymentPhase === 'submitting' && onCheckStatus && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => void handleCheckStatus()}
                  disabled={isCheckingStatus}
                >
                  Check payment status
                </Button>
              )}
              {(paymentPhase === 'uncertain' || paymentPhase === 'submitting') && (
                <Button type="button" variant="ghost" onClick={resetFlow}>
                  Dismiss
                </Button>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* Payment Form — hidden while a terminal/in-flight status is shown;
          kept visible on failure so the draft survives for retry */}
      {(paymentPhase === 'editing' || paymentPhase === 'review' || paymentPhase === 'failed') && (
      <Card className="p-6">
        {!isOnline && (
          <p role="status" className="mb-4 text-sm text-amber-300">
            You are offline. Payments are not queued. Your entered details will remain here until you can retry.
          </p>
        )}
        {isOnline && retryAvailable && hasPaymentDraft && (
          <div role="status" className="mb-4 flex items-center justify-between gap-4 rounded-lg border border-blue-700 bg-blue-900/30 p-3 text-sm text-blue-100">
            <span>Connection restored. Your payment draft is ready.</span>
            <Button
              type="button"
              size="sm"
              onClick={() => { void handleRetryPayment(); }}
              disabled={isBusy || isLoading}
            >
              Retry payment
            </Button>
          </div>
        )}
        {/* Live summary of the selected asset and memo for screen readers */}
        <p aria-live="polite" className="sr-only" data-testid="payment-selection-summary">
          {selectionSummary}
        </p>

        <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-6" noValidate>
          {/* Recipient Address */}
          <div>
            <label htmlFor="recipient-address" className="block text-sm font-medium text-gray-300 mb-2">
              {t("payment.recipientAddress")}
            </label>
            <div className="form-row-wrap">
              <Input
                id="recipient-address"
              {...register('recipientAddress', {
                onChange: (event) => handleRecipientChange(event.target.value),
              })}
              placeholder="GABCD1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890"
              className="font-mono"
              aria-invalid={Boolean(errors.recipientAddress)}
              aria-describedby={errors.recipientAddress ? 'recipient-address-error' : undefined}
              />
            </div>
            {errors.recipientAddress && (
              <p
                id="recipient-address-error"
                role="alert"
                className="mt-1 text-xs text-red-400"
              >
                {tv(errors.recipientAddress.message)}
              </p>
            )}

            {/* Self-transfer warning — advisory, not a hard block */}
            {isSelfTransfer && (
              <div
                id="self-transfer-warning"
                role="alert"
                className="mt-2 p-3 rounded-lg bg-yellow-500/10 border border-yellow-500/40 space-y-2"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle
                    className="h-4 w-4 text-yellow-400 mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <p className="text-xs text-yellow-300">
                    <strong>Sending to yourself?</strong> The recipient address
                    matches your own wallet. Double-check before continuing — most
                    self-transfers are accidental.
                  </p>
                </div>
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={selfTransferAcknowledged}
                    onChange={(e) => setSelfTransferAcknowledged(e.target.checked)}
                    className="rounded border-yellow-500 accent-yellow-400"
                  />
                  <span className="text-xs text-yellow-300">
                    {t("payment.ownAddressConfirm")}
                  </span>
                </label>
              </div>
            )}
          </div>

          {/* Amount */}
          <div>
            <label htmlFor="send-amount" className="block text-sm font-medium text-gray-300 mb-2">
              {t("payment.amount")}
            </label>
            <div className="form-row-wrap items-end">
              <div className="flex space-x-2 min-w-0">
              <Input
                id="send-amount"
                {...register('amount')}
                placeholder="0.00"
                type="number"
                step="0.0000001"
                min="0"
                className="flex-1 min-w-0"
                aria-invalid={Boolean(errors.amount)}
                aria-describedby={errors.amount ? 'amount-error' : undefined}
              />
              <div>
                <label htmlFor="token-type-select" className="block text-xs font-medium text-gray-400 mb-1">
                  {t("payment.tokenType")}
                </label>
                <select
                  id="token-type-select"
                  {...register('tokenType')}
                  aria-label={t("payment.tokenType")}
                  className="min-w-0 px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {SUPPORTED_ASSETS.map((token) => (
                    <option key={token} value={token}>
                      {token}
                    </option>
                  ))}
                </select>
              </div>
              </div>
            </div>
            {errors.amount && (
              <p id="amount-error" role="alert" className="mt-1 text-xs text-red-400">
                {tv(errors.amount.message)}
              </p>
            )}
            {errors.tokenType && (
              <p role="alert" className="mt-1 text-xs text-red-400">
                {tv(errors.tokenType.message)}
              </p>
            )}
          </div>

          {/* Memo */}
          <div>
            <label htmlFor="memo-type-select" className="block text-sm font-medium text-gray-300 mb-2">
              {t("payment.memoOptional")}
            </label>
            <div className="space-y-2">
              <select
                id="memo-type-select"
                aria-label="Memo type"
                {...register('memoType')}
                value={watchedMemoType ?? 'none'}
                onChange={(e) => handleMemoTypeChange(e.target.value)}
                className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="none">No Memo</option>
                <option value="text">Text Memo</option>
                <option value="id">ID Memo</option>
                <option value="hash">Hash Memo</option>
              </select>

              {watchedMemoType !== 'none' && watchedMemoType && (
                <Input
                  id="memo-value-input"
                  aria-label={t("payment.memoValue")}
                  {...register('memo')}
                  aria-invalid={Boolean(errors.memo)}
                  aria-describedby={errors.memo ? 'memo-value-error' : undefined}
                  placeholder={
                    watchedMemoType === 'text'
                      ? 'Enter memo text (max 28 characters)'
                      : watchedMemoType === 'id'
                        ? 'Enter numeric ID'
                        : 'Enter 64-character hex hash'
                  }
                  className={cn(
                    'font-mono text-sm',
                    watchedMemoType === 'hash' && 'uppercase'
                  )}
                  maxLength={MEMO_MAX_LENGTH[watchedMemoType as Exclude<ContactMemoType, 'none'>] ?? 28}
                />
              )}
            </div>
            {errors.memo && (
              <p id="memo-value-error" role="alert" className="mt-1 text-xs text-red-400">
                {tv(errors.memo.message)}
              </p>
            )}
            {errors.memoType && (
              <p id="memo-type-error" role="alert" className="mt-1 text-xs text-red-400">
                {tv(errors.memoType.message)}
              </p>
            )}
          </div>

          {/* Submit Button */}
          <Button
            type="submit"
            disabled={
              isLoading ||
              !isOnline ||
              (isSelfTransfer && !selfTransferAcknowledged)
            }
            className="w-full"
            size="lg"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden="true" />
                {t("payment.sending")}
              </>
            ) : (
              <>
                <Send className="h-4 w-4 mr-2" aria-hidden="true" />
                {isOnline ? t("payment.sendPayment") : 'Unavailable offline'}
              </>
            )}
          </Button>
        </form>
      </Card>
      )}

      {/* Contact Picker Modal */}
      <ContactPicker
        contacts={contacts}
        onSelect={handleContactSelect}
        onClose={() => setIsContactPickerOpen(false)}
        isOpen={isContactPickerOpen}
        tokenType={watchedToken}
      />

      {/* Review payment — explicit confirmation before anything is sent */}
      <Modal
        isOpen={paymentPhase === 'review' && !!reviewPayment}
        onClose={closeReview}
        title="Review payment"
        className="border border-gray-700 bg-gray-950 text-white"
        titleClassName="text-white"
      >
        {reviewPayment && (
          <div className="space-y-5">
            <dl className="space-y-4 text-sm">
              <div>
                <dt className="text-gray-400">Recipient</dt>
                <dd className="mt-1 break-all font-mono text-gray-100">{reviewPayment.recipientAddress}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-400">Amount</dt>
                <dd className="text-right font-semibold text-white">{reviewPayment.amount} {reviewPayment.tokenType}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-gray-400">Network Fee ({reviewPayment.feeSource === 'confirmed' ? 'Confirmed' : 'Estimated'})</dt>
                <dd className="text-right font-mono text-gray-200">{reviewPayment.fee ?? '0.0000100'} XLM <span className={cn('text-xs', reviewPayment.feeSource === 'confirmed' ? 'text-emerald-400' : 'text-amber-400')}>({reviewPayment.feeSource === 'confirmed' ? 'Confirmed / Authoritative' : 'Estimated'})</span></dd>
              </div>
              <div>
                <dt className="text-gray-400">Memo</dt>
                <dd className="mt-1 break-all text-gray-100">
                  {reviewPayment.memo ? `${reviewPayment.memo} (${reviewPayment.memoType ?? 'text'})` : 'No memo'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-gray-400">Network</dt>
                <dd className="flex items-center gap-2">
                  <StellarNetworkBadge />
                  <span className="text-xs text-gray-300 font-mono">Stellar Horizon / Testnet</span>
                </dd>
              </div>
              <div>
                <dt className="text-gray-400">Payment quote validity</dt>
                <dd className="mt-1 text-gray-100">
                  {quoteCreatedAt && quoteExpiresAt
                    ? `Created ${new Date(quoteCreatedAt).toLocaleTimeString()} · expires ${new Date(quoteExpiresAt).toLocaleTimeString()}`
                    : 'Validity unavailable'}
                </dd>
                <dd className={`mt-1 text-xs ${quoteSecondsRemaining <= 60 ? 'text-amber-300' : 'text-gray-400'}`}>
                  {quoteSecondsRemaining > 0 ? `Expires in ${Math.floor(quoteSecondsRemaining / 60)}:${String(quoteSecondsRemaining % 60).padStart(2, '0')}` : 'Quote expired'}
                </dd>
              </div>
            </dl>

            {contextChanged && (
              <p role="alert" className="text-sm text-amber-300">
                The network or wallet account changed. Return to edit and review the payment again.
              </p>
            )}
            {paymentError && <p role="alert" className="text-sm text-red-300">{paymentError}</p>}

            {!reviewPayment.fee || !reviewPayment.feeSource ? (
              <p role="alert" className="text-sm text-amber-300">Submission blocked: required fee data or fee source is unavailable.</p>
            ) : null}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="ghost" onClick={closeReview} disabled={isBusy}>
                Return to edit
              </Button>
              <Button
                type="button"
                onClick={() => void confirmPayment()}
                disabled={isBusy || !reviewPayment.fee || !reviewPayment.feeSource}
              >
                {isBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                Confirm and send
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default SendPaymentForm;
