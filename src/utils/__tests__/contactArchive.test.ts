import { describe, it, expect } from 'vitest';
import type { Contact } from '@/types';
import {
  isContactArchived,
  getContactArchivedAt,
  setContactArchived,
  toggleContactArchived,
  filterActiveContacts,
  filterArchivedContacts,
  countArchivedContacts,
} from '../contactArchive';

const makeContact = (overrides: Partial<Contact> = {}): Contact => ({
  id: 'c1',
  name: 'Alice',
  address: `G${'A'.repeat(55)}`,
  tokenType: 'XLM' as Contact['tokenType'],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

describe('contact archiving', () => {
  it('treats contacts as active by default', () => {
    const contact = makeContact();
    expect(isContactArchived(contact)).toBe(false);
    expect(getContactArchivedAt(contact)).toBeNull();
  });

  it('archives a contact and records an archivedAt timestamp', () => {
    const archived = setContactArchived(makeContact(), true);
    expect(isContactArchived(archived)).toBe(true);
    expect(getContactArchivedAt(archived)).toEqual(expect.any(String));
  });

  it('restores an archived contact and clears archivedAt', () => {
    const archived = setContactArchived(makeContact(), true);
    const restored = setContactArchived(archived, false);
    expect(isContactArchived(restored)).toBe(false);
    expect(getContactArchivedAt(restored)).toBeNull();
  });

  it('does not mutate the original contact when archiving', () => {
    const original = makeContact();
    setContactArchived(original, true);
    expect(isContactArchived(original)).toBe(false);
  });

  it('toggles archived state reversibly', () => {
    const original = makeContact();
    const archived = toggleContactArchived(original);
    expect(isContactArchived(archived)).toBe(true);
    const restored = toggleContactArchived(archived);
    expect(isContactArchived(restored)).toBe(false);
  });

  it('removes archived contacts from normal selection lists', () => {
    const active = makeContact({ id: 'active', name: 'Active' });
    const archived = setContactArchived(
      makeContact({ id: 'archived', name: 'Archived' }),
      true,
    );

    expect(filterActiveContacts([active, archived]).map((c) => c.id)).toEqual(['active']);
    expect(filterArchivedContacts([active, archived]).map((c) => c.id)).toEqual(['archived']);
    expect(countArchivedContacts([active, archived])).toBe(1);
  });
});
