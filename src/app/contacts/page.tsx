'use client';

import React, { useEffect, useId, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAppDispatch, useAppSelector } from '@/store';
import {
  getContacts,
  createContact,
  updateContact,
  deleteContact,
  toggleFavorite,
  optimisticToggleFavorite,
  clearCreateError,
  clearUpdateError,
  filterContacts,
} from '@/store/slices/contactsSlice';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { ChatLayout } from '@/components/layout/ChatLayout';
import {
  Users,
  Plus,
  Search,
  SquarePen,
  Trash2,
  Copy,
  Star,
} from 'lucide-react';
import { formatAddress, formatDate } from '@/utils/format';
import { Contact, CreateContactRequest, TokenType } from '@/types';
import { SUPPORTED_ASSETS } from '@/types';
import { BIDI_LTR_INPUT_PROPS, LtrText } from '@/components/ui/LtrText';
import toast from 'react-hot-toast';
import { useT } from '@/lib/i18n/useT';
import { buildLoginUrl, getCurrentPath } from '@/utils/authRedirect';

type ActivityFilter = 'all' | 'favorites' | 'recent';

/** A contact counts as "recently used" when lastUsed falls inside this window. */
const RECENT_ACTIVITY_DAYS = 30;

const emptyForm = (): CreateContactRequest => ({
  name: '',
  address: '',
  tokenType: 'XLM',
  note: '',
});

export default function ContactsPage() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { isAuthenticated } = useAppSelector((state) => state.auth);
  const { list: contacts, isLoading } = useAppSelector((state) => state.contacts);
  const { t } = useT();
  const resultCountId = useId();

  const [searchTerm, setSearchTerm] = useState('');
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all');

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [formData, setFormData] = useState<CreateContactRequest>(emptyForm());
  const [addressError, setAddressError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<Contact | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      router.replace(buildLoginUrl(getCurrentPath()));
      return;
    }

    const controller = new AbortController();
    dispatch(getContacts(undefined, { signal: controller.signal }));

    return () => {
      controller.abort();
    };
  }, [dispatch, isAuthenticated, router]);

  const recentCutoff = useMemo(
    () => Date.now() - RECENT_ACTIVITY_DAYS * 24 * 60 * 60 * 1000,
    [],
  );

  const filteredContacts = useMemo(() => {
    const searched = filterContacts(contacts, searchTerm);
    const filtered = searched.filter((contact) => {
      if (activityFilter === 'favorites') return Boolean(contact.isFavorite);
      if (activityFilter === 'recent') {
        return Boolean(contact.lastUsed && new Date(contact.lastUsed).getTime() >= recentCutoff);
      }
      return true;
    });
    // Favorites first, then most recently used, then name — matches ContactPicker ordering.
    return [...filtered].sort((a, b) => {
      if (Boolean(a.isFavorite) !== Boolean(b.isFavorite)) return a.isFavorite ? -1 : 1;
      const aUsed = a.lastUsed ? new Date(a.lastUsed).getTime() : 0;
      const bUsed = b.lastUsed ? new Date(b.lastUsed).getTime() : 0;
      if (aUsed !== bUsed) return bUsed - aUsed;
      return a.name.localeCompare(b.name);
    });
  }, [contacts, searchTerm, activityFilter, recentCutoff]);

  const favoriteCount = contacts.filter((c) => c.isFavorite).length;
  const recentCount = contacts.filter(
    (c) => c.lastUsed && new Date(c.lastUsed).getTime() >= recentCutoff,
  ).length;

  // ─── Create / Edit ───────────────────────────────────────────────────────────

  const openCreateModal = () => {
    dispatch(clearCreateError());
    setFormData(emptyForm());
    setAddressError(null);
    setIsCreateModalOpen(true);
  };

  const openEditModal = (contact: Contact) => {
    dispatch(clearUpdateError(contact.id));
    setEditingContact(contact);
    setFormData({
      name: contact.name,
      address: contact.address,
      tokenType: contact.tokenType as TokenType,
      note: contact.note ?? '',
      defaultMemo: contact.defaultMemo,
      defaultMemoType: contact.defaultMemoType,
    });
    setAddressError(null);
    setIsEditModalOpen(true);
  };

  const handleCreateContact = async (e: React.FormEvent) => {
    e.preventDefault();
    dispatch(clearCreateError());
    setAddressError(null);
    try {
      await dispatch(createContact(formData)).unwrap();
      toast.success('Contact created successfully!');
      setIsCreateModalOpen(false);
      setFormData(emptyForm());
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error ?? 'Failed to create contact');
      if (msg.includes('already uses this address')) {
        setAddressError(msg);
      } else {
        toast.error(msg);
      }
    }
  };

  const handleUpdateContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingContact) return;
    dispatch(clearUpdateError(editingContact.id));
    setAddressError(null);
    try {
      await dispatch(updateContact({ id: editingContact.id, data: formData })).unwrap();
      toast.success('Contact updated successfully!');
      setIsEditModalOpen(false);
      setEditingContact(null);
      setFormData(emptyForm());
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error ?? 'Failed to update contact');
      if (msg.includes('already uses this address')) {
        setAddressError(msg);
      } else {
        toast.error(msg);
      }
    }
  };

  // ─── Delete ──────────────────────────────────────────────────────────────────

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await dispatch(deleteContact(deleteTarget.id)).unwrap();
      toast.success('Contact deleted successfully!');
      setDeleteTarget(null);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error ?? 'Failed to delete contact');
      toast.error(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleToggleFavorite = (contact: Contact) => {
    dispatch(optimisticToggleFavorite(contact.id));
    void dispatch(toggleFavorite(contact.id));
  };

  const copyToClipboard = (text: string, label: string) => {
    void navigator.clipboard.writeText(text);
    toast.success(`${label} copied to clipboard`);
  };

  /** Readable summary of the current results for the live region. */
  const resultCountMessage =
    searchTerm || activityFilter !== 'all'
      ? filteredContacts.length === 0
        ? 'No contacts found.'
        : `${filteredContacts.length} contact${filteredContacts.length !== 1 ? 's' : ''} found.`
      : '';

  const activityOptions: { value: ActivityFilter; label: string; count: number }[] = [
    { value: 'all', label: 'All', count: contacts.length },
    { value: 'favorites', label: 'Favorites', count: favoriteCount },
    { value: 'recent', label: `Recently used (${RECENT_ACTIVITY_DAYS}d)`, count: recentCount },
  ];

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-primary-600 mx-auto" />
          <p className="mt-4 text-gray-300">Loading...</p>
        </div>
      </div>
    );
  }

  const emptyTitle =
    activityFilter === 'favorites'
      ? 'No favorites yet'
      : activityFilter === 'recent'
        ? 'No recent activity'
        : searchTerm
          ? 'No contacts found'
          : 'No contacts yet';

  const emptyDescription =
    activityFilter === 'favorites'
      ? 'Star a contact to add it here.'
      : activityFilter === 'recent'
        ? `Contacts you used in the last ${RECENT_ACTIVITY_DAYS} days appear here.`
        : searchTerm
          ? 'Try another name or address.'
          : 'Save a contact to make future transfers easier.';

  const tokenTypeOptions: TokenType[] = [...SUPPORTED_ASSETS];

  return (
    <ChatLayout>
      <div className="h-full overflow-auto bg-[#0F0F23] text-white">
        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-2xl font-bold">{t('contacts.yourContacts')}</h1>
              <p className="text-gray-300">
                {contacts.length} contact{contacts.length !== 1 ? 's' : ''} total
              </p>
            </div>
            <Button onClick={openCreateModal}>
              <Plus className="h-4 w-4 mr-2" aria-hidden="true" />
              {t('contacts.addNew')}
            </Button>
          </div>

          {/* Search + activity filter */}
          <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div
              role="group"
              aria-label="Filter contacts by activity"
              className="flex flex-wrap gap-2"
            >
              {activityOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={activityFilter === option.value}
                  onClick={() => setActivityFilter(option.value)}
                  className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${
                    activityFilter === option.value
                      ? 'border-purple-500 bg-purple-600/20 text-purple-200'
                      : 'border-gray-700 bg-gray-900/60 text-gray-300 hover:border-gray-500 hover:text-white'
                  }`}
                >
                  {option.label}
                  <span className="ml-1.5 text-xs text-gray-400">{option.count}</span>
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
              <Input
                placeholder={t('contacts.searchPlaceholder')}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full ps-10 sm:w-72"
                aria-label="Search contacts by name or address"
              />
            </div>
          </div>

          {/*
            Polite live region — announces the result count to screen readers
            when the search term or activity filter changes.
          */}
          <p id={resultCountId} className="sr-only" role="status" aria-live="polite" aria-atomic="true">
            {resultCountMessage}
          </p>

          {isLoading ? (
            <div className="py-12 text-center">
              <div className="mx-auto h-12 w-12 animate-spin rounded-full border-b-2 border-primary-600" />
              <p className="mt-4 text-gray-300">Loading contacts...</p>
            </div>
          ) : filteredContacts.length === 0 ? (
            <EmptyState
              icon={<Users aria-hidden="true" className="h-8 w-8" />}
              title={emptyTitle}
              description={emptyDescription}
              action={
                !searchTerm && activityFilter === 'all'
                  ? {
                      label: 'Add your first contact',
                      onClick: openCreateModal,
                      icon: <Plus aria-hidden="true" className="h-4 w-4" />,
                    }
                  : undefined
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredContacts.map((contact) => (
                <Card key={contact.id} className="min-w-0">
                  <div className="mb-4 flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div
                        aria-hidden="true"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-purple-600/30 text-sm font-semibold text-purple-200"
                      >
                        {contact.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold text-white">{contact.name}</h3>
                        <p className="text-sm text-gray-300">
                          <LtrText>{contact.tokenType}</LtrText>
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleToggleFavorite(contact)}
                        aria-label={contact.isFavorite ? `Remove ${contact.name} from favorites` : `Add ${contact.name} to favorites`}
                        aria-pressed={Boolean(contact.isFavorite)}
                        className={contact.isFavorite ? 'text-yellow-400' : 'text-gray-500'}
                      >
                        <Star className={`h-4 w-4 ${contact.isFavorite ? 'fill-current' : ''}`} aria-hidden="true" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => openEditModal(contact)} aria-label={`Edit ${contact.name}`}>
                        <SquarePen className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Delete ${contact.name}`}
                        onClick={() => setDeleteTarget(contact)}
                        className="text-red-400 hover:text-red-300"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <p className="mb-1 text-sm font-medium text-gray-300">{t("contacts.address")}</p>
                      <div className="flex items-center gap-2">
                        <code
                          dir="ltr"
                          title={contact.address}
                          aria-label={`Full address: ${contact.address}`}
                          className="bidi-ltr-isolate break-long-value flex-1 min-w-0 text-start break-all rounded bg-gray-800 px-2 py-1 text-sm"
                        >
                          <LtrText>{formatAddress(contact.address)}</LtrText>
                        </code>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`Copy full address for ${contact.name}`}
                          onClick={() => copyToClipboard(contact.address, 'Address')}
                        >
                          <Copy className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>

                    {contact.note && (
                      <p className="text-sm text-gray-400">{contact.note}</p>
                    )}

                    <div className="flex items-center justify-between border-t border-gray-700 pt-3">
                      <span className="text-xs text-gray-500">
                        Added {formatDate(contact.createdAt)}
                        {contact.lastUsed ? ` · Used ${formatDate(contact.lastUsed)}` : ''}
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => router.push(`/send?contactId=${encodeURIComponent(contact.id)}`)}
                      >
                        Send
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </main>

        {/* Create Contact Modal */}
        <Modal isOpen={isCreateModalOpen} onClose={() => setIsCreateModalOpen(false)} title={t('contacts.addNew')}>
          <form onSubmit={handleCreateContact} className="space-y-4">
            <Input
              label={t("contacts.name")}
              placeholder={t('contacts.namePlaceholder')}
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />
            <Input
              label={t("contacts.address")}
              placeholder={t('contacts.addressPlaceholder')}
              value={formData.address}
              onChange={(e) => {
                setFormData({ ...formData, address: e.target.value });
                if (addressError) setAddressError(null);
              }}
              {...BIDI_LTR_INPUT_PROPS}
              className="font-mono"
              error={addressError ?? undefined}
              required
            />
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-300" htmlFor="contact-token-type">
                {t('contacts.tokenType')}
              </label>
              <select
                id="contact-token-type"
                value={formData.tokenType}
                onChange={(e) => setFormData({ ...formData, tokenType: e.target.value as TokenType })}
                className="block w-full rounded-lg border border-gray-600 bg-gray-800 px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                {tokenTypeOptions.map((token) => (
                  <option key={token} value={token}>
                    {token}
                  </option>
                ))}
              </select>
            </div>
            <Input
              label="Note (optional)"
              placeholder="Add a note about this contact"
              value={formData.note ?? ''}
              onChange={(e) => setFormData({ ...formData, note: e.target.value })}
            />
            <div className="flex flex-wrap justify-end gap-3 pt-4">
              <Button type="button" variant="secondary" onClick={() => setIsCreateModalOpen(false)}>
                {t('contacts.cancel')}
              </Button>
              <Button type="submit">{t('contacts.add')}</Button>
            </div>
          </form>
        </Modal>

        {/* Edit Contact Modal */}
        <Modal isOpen={isEditModalOpen} onClose={() => setIsEditModalOpen(false)} title={t('contacts.edit')}>
          <form onSubmit={handleUpdateContact} className="space-y-4">
            <Input
              label={t("contacts.name")}
              placeholder={t('contacts.namePlaceholder')}
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />
            <Input
              label={t("contacts.address")}
              placeholder={t('contacts.addressPlaceholder')}
              value={formData.address}
              onChange={(e) => {
                setFormData({ ...formData, address: e.target.value });
                if (addressError) setAddressError(null);
              }}
              {...BIDI_LTR_INPUT_PROPS}
              className="font-mono"
              error={addressError ?? undefined}
              required
            />
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-300" htmlFor="edit-contact-token-type">
                {t('contacts.tokenType')}
              </label>
              <select
                id="edit-contact-token-type"
                value={formData.tokenType}
                onChange={(e) => setFormData({ ...formData, tokenType: e.target.value as TokenType })}
                className="block w-full rounded-lg border border-gray-600 bg-gray-800 px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                {tokenTypeOptions.map((token) => (
                  <option key={token} value={token}>
                    {token}
                  </option>
                ))}
              </select>
            </div>
            <Input
              label="Note (optional)"
              placeholder="Add a note about this contact"
              value={formData.note ?? ''}
              onChange={(e) => setFormData({ ...formData, note: e.target.value })}
            />
            <div className="flex flex-wrap justify-end gap-3 pt-4">
              <Button type="button" variant="secondary" onClick={() => setIsEditModalOpen(false)}>
                {t('contacts.cancel')}
              </Button>
              <Button type="submit">{t('contacts.update')}</Button>
            </div>
          </form>
        </Modal>

        {/* Delete Contact Confirmation */}
        <Modal
          isOpen={deleteTarget !== null}
          onClose={() => setDeleteTarget(null)}
          title="Delete Contact"
        >
          <p className="text-sm text-gray-300">
            This will permanently remove <strong>{deleteTarget?.name}</strong> from your contacts. This action cannot be undone.
          </p>
          <div className="mt-6 flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={() => setDeleteTarget(null)} disabled={isDeleting}>
              Cancel
            </Button>
            <Button type="button" variant="danger" onClick={() => void handleConfirmDelete()} disabled={isDeleting}>
              {isDeleting ? 'Deleting…' : 'Delete'}
            </Button>
          </div>
        </Modal>
      </div>
    </ChatLayout>
  );
}
