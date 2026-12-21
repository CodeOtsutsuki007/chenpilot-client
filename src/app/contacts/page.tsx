'use client';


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

import { BIDI_LTR_INPUT_PROPS, LtrText } from '@/components/ui/LtrText';
import toast from 'react-hot-toast';
import { useT } from '@/lib/i18n/useT';
import { buildLoginUrl, getCurrentPath } from '@/utils/authRedirect';
import { matchesContactAlias } from '@/utils/contactPreferences';
import { parseImportFile, SUPPORTED_IMPORT_VERSION, type ContactsImportPreview } from '@/utils/contactsImport';
import { buildSelectedContactExport } from '@/utils/selectedContactExport';
import { downloadTextFile } from '@/utils/format';
import { ImportPreviewModal } from '@/components/contacts/ImportPreviewModal';

const MAX_CONTACT_IMPORT_SIZE_BYTES = 2 * 1024 * 1024;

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
  const isOnline = useOnlineStatus();
  const { isAuthenticated } = useAppSelector((state) => state.auth);
  const { list: contacts, isLoading } = useAppSelector((state) => state.contacts);

  const { t } = useT();
  const resultCountId = useId();

  const [searchTerm, setSearchTerm] = useState('');
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all');

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);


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


    try {
      const contactPayload = {
        ...formData,
        labels: formData.labelsInput ? formData.labelsInput.split(',').map(s => s.trim()).filter(Boolean) : (formData.labels || []),
      };
      await dispatch(createContact(contactPayload)).unwrap();
      toast.success('Contact created successfully!');
      setIsCreateModalOpen(false);

    }
  };

  const handleUpdateContact = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingContact) return;


  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await dispatch(deleteContact(deleteTarget.id)).unwrap();
      toast.success('Contact deleted successfully!');
      setDeleteTarget(null);
    } catch (error: unknown) {

  };

  const copyToClipboard = (text: string, label: string) => {
    void navigator.clipboard.writeText(text);
    toast.success(`${label} copied to clipboard`);
  };



  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-black">
        <div className="text-center">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-primary-600 mx-auto" />
          <p className="mt-4 text-gray-300">Loading...</p>
        </div>
      </div>
    );
  }


        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-2xl font-bold">{t('contacts.yourContacts')}</h1>
              <p className="text-gray-300">
                {contacts.length} contact{contacts.length !== 1 ? 's' : ''} total
              </p>
            </div>


          {isLoading ? (
            <div className="py-12 text-center">
              <div className="mx-auto h-12 w-12 animate-spin rounded-full border-b-2 border-primary-600" />
              <p className="mt-4 text-gray-300">Loading contacts...</p>
            </div>
          ) : filteredContacts.length === 0 ? (
            <EmptyState
              icon={<Users aria-hidden="true" className="h-8 w-8" />}

                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"

                  <div className="space-y-3">
                    <div>
                      <p className="mb-1 text-sm font-medium text-gray-300">{t("contacts.address")}</p>
                      <div className="flex items-center gap-2">
                        <code
                          dir="ltr"
                          title={contact.address}
                          aria-label={`Full address: ${contact.address}`}

                        >
                          <LtrText>{formatAddress(contact.address)}</LtrText>
                        </code>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`Copy full address for ${contact.name}`}

                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </main>


            </Button>
            <Button type="button" variant="danger" onClick={() => void handleConfirmDelete()} disabled={isDeleting}>
              {isDeleting ? 'Deleting…' : 'Delete'}
            </Button>
          </div>

      </div>
    </ChatLayout>
  );
}