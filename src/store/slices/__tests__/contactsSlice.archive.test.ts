import { describe, it, expect } from 'vitest';
import type { Contact } from '@/types';
import { filterContacts } from '../contactsSlice';
import { setContactArchived } from '@/utils/contactArchive';

const makeContact = (overrides: Partial<Contact> = {}): Contact => ({
  id: 'c1',
  name: 'Alice',
  address: `G${'A'.repeat(55)}`,
  tokenType: 'XLM' as Contact['tokenType'],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

describe('filterContacts — archived contacts', () => {
  it('excludes archived contacts from search results', () => {
    const active = makeContact({ id: '1', name: 'Alice Active' });
    const archived = setContactArchived(
      makeContact({ id: '2', name: 'Alice Archived' }),
      true,
    );

    const results = filterContacts([active, archived], 'alice');

    expect(results.map((c) => c.id)).toEqual(['1']);
  });

  it('excludes archived contacts when no search term is provided', () => {
    const active = makeContact({ id: '1', name: 'Active' });
    const archived = setContactArchived(
      makeContact({ id: '2', name: 'Archived' }),
      true,
    );

    const results = filterContacts([active, archived], '');

    expect(results.map((c) => c.id)).toEqual(['1']);
  });
});
