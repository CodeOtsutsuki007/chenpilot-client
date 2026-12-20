import type { Contact } from '@/types';

/**
 * A contact that may carry a reversible archived flag.
 *
 * Archiving removes a contact from normal selection lists without deleting the
 * underlying record, so it can always be restored later.
 */
export type ArchivableContact = Contact & {
  archived?: boolean;
  archivedAt?: string | null;
};

const asArchivable = (contact: Contact): ArchivableContact =>
  contact as ArchivableContact;

/** True when the contact has been archived rather than deleted. */
export const isContactArchived = (contact: Contact): boolean =>
  Boolean(asArchivable(contact).archived);

/** ISO timestamp of when the contact was archived, if recorded. */
export const getContactArchivedAt = (contact: Contact): string | null =>
  asArchivable(contact).archivedAt ?? null;

/**
 * Returns a copy of the contact with its archived state set.
 * Archiving records the archivedAt timestamp; restoring clears it.
 */
export const setContactArchived = (contact: Contact, archived: boolean): Contact => {
  const next: ArchivableContact = { ...asArchivable(contact), archived };
  if (archived) {
    next.archivedAt = new Date().toISOString();
  } else {
    delete next.archivedAt;
  }
  return next;
};

/** Returns a copy of the contact with its archived state toggled. */
export const toggleContactArchived = (contact: Contact): Contact =>
  setContactArchived(contact, !isContactArchived(contact));

/** Contacts that should appear in normal selection lists. */
export const filterActiveContacts = (contacts: Contact[]): Contact[] =>
  contacts.filter((contact) => !isContactArchived(contact));

/** Contacts that have been archived and remain available for restoration. */
export const filterArchivedContacts = (contacts: Contact[]): Contact[] =>
  contacts.filter((contact) => isContactArchived(contact));

/** Number of archived contacts in the given collection. */
export const countArchivedContacts = (contacts: Contact[]): number =>
  contacts.reduce(
    (count, contact) => (isContactArchived(contact) ? count + 1 : count),
    0,
  );
