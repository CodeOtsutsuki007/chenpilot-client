"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Download, Plus, Search, Star, Upload, Pin } from "lucide-react";
import toast from "react-hot-toast";
import { useAppDispatch, useAppSelector } from "@/store";
import { createContact, deleteContact, getContacts, toggleFavorite, optimisticToggleFavorite, updateContact } from "@/store/slices/contactsSlice";
import { ChatLayout } from "@/components/layout/ChatLayout";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { LtrText } from "@/components/ui/LtrText";
import { ImportPreviewModal } from "@/components/contacts/ImportPreviewModal";
import { parseImportFile, SUPPORTED_IMPORT_VERSION, type ContactsImportPreview } from "@/utils/contactsImport";
import { buildSelectedContactExport } from "@/utils/selectedContactExport";
import { downloadTextFile, formatAddress } from "@/utils/format";
import { buildLoginUrl, getCurrentPath } from "@/utils/authRedirect";
import { readPinnedContactIds, togglePinnedContact } from "@/utils/pinnedContacts";
import type { Contact, CreateContactRequest, UpdateContactRequest } from "@/types";

const emptyForm = (): CreateContactRequest => ({ name: "", address: "", tokenType: "XLM", note: "" });

export default function ContactsPage() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { isAuthenticated, user } = useAppSelector((state) => state.auth);
  const { list: contacts, isLoading } = useAppSelector((state) => state.contacts);
  const [searchTerm, setSearchTerm] = useState("");
  const [formData, setFormData] = useState<CreateContactRequest>(emptyForm());
  const [createOpen, setCreateOpen] = useState(false);
  const [editContact, setEditContact] = useState<Contact | null>(null);
  const [importPreview, setImportPreview] = useState<ContactsImportPreview | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const importRef = useRef<HTMLInputElement>(null);
  const accountId = user?.id ?? "anonymous";

  useEffect(() => {
    if (!isAuthenticated) {
      router.replace(buildLoginUrl(getCurrentPath()));
      return;
    }
    const controller = new AbortController();
    void dispatch(getContacts(undefined, { signal: controller.signal }));
    setPinnedIds(readPinnedContactIds(accountId));
    return () => controller.abort();
  }, [dispatch, isAuthenticated, router, accountId]);

  const filteredContacts = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const filtered = term
      ? contacts.filter((contact) =>
          contact.name.toLowerCase().includes(term) ||
          contact.address.toLowerCase().includes(term) ||
          (contact.note ?? "").toLowerCase().includes(term)
        )
      : [...contacts];
    return filtered.sort((a, b) => {
      const pinDiff = Number(pinnedIds.includes(b.id)) - Number(pinnedIds.includes(a.id));
      if (pinDiff !== 0) return pinDiff;
      return Number(Boolean(b.isFavorite)) - Number(Boolean(a.isFavorite));
    });
  }, [contacts, pinnedIds, searchTerm]);

  const togglePin = (contactId: string) => {
    setPinnedIds(togglePinnedContact(accountId, contactId));
  };

  const toggleFavoriteContact = (contact: Contact) => {
    dispatch(optimisticToggleFavorite(contact.id));
    void dispatch(toggleFavorite(contact.id));
  };

  const createContactHandler = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      await dispatch(createContact(formData)).unwrap();
      setCreateOpen(false);
      setFormData(emptyForm());
      toast.success("Contact created.");
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Could not create contact.");
    }
  };

  const updateContactHandler = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editContact) return;
    const data: UpdateContactRequest = { name: editContact.name, address: editContact.address, tokenType: editContact.tokenType, note: editContact.note };
    try {
      await dispatch(updateContact({ id: editContact.id, data })).unwrap();
      setEditContact(null);
      toast.success("Contact updated.");
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Could not update contact.");
    }
  };

  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    try {
      const result = parseImportFile(await file.text(), contacts);
      if (!result.ok) toast.error(result.error.message);
      else setImportPreview(result.preview);
    } catch {
      toast.error("Could not read contact file.");
    }
  };

  const confirmImport = async () => {
    if (!importPreview || isImporting) return;
    setIsImporting(true);
    let imported = 0;
    for (const row of importPreview.rows) {
      if (row.status !== "valid") continue;
      try {
        await dispatch(createContact(row.data)).unwrap();
        imported += 1;
      } catch {
        // Continue with remaining rows.
      }
    }
    setImportPreview(null);
    setIsImporting(false);
    toast.success(`Imported ${imported} contact${imported === 1 ? "" : "s"}.`);
  };

  const exportSelected = () => {
    if (!selectedIds.length) return;
    const payload = buildSelectedContactExport(contacts, selectedIds);
    downloadTextFile(payload.filename, payload.content, payload.mimeType);
  };

  if (!isAuthenticated) return null;

  return (
    <ChatLayout>
      <main className="h-full overflow-auto px-6 py-8">
        <div className="mx-auto max-w-6xl">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div><h1 className="text-2xl font-bold">Contacts</h1><p className="text-sm text-gray-400">{contacts.length} total</p></div>
            <div className="flex flex-wrap gap-2">
              <input ref={importRef} type="file" accept=".json,application/json" aria-label="Choose contacts JSON v1 file" className="sr-only" onChange={(event) => void handleImport(event)} />
              <Button type="button" variant="secondary" onClick={() => importRef.current?.click()}><Upload aria-hidden="true" className="mr-2 h-4 w-4" />Import JSON v{SUPPORTED_IMPORT_VERSION}</Button>
              <Button type="button" variant="secondary" disabled={!selectedIds.length} onClick={exportSelected}><Download aria-hidden="true" className="mr-2 h-4 w-4" />Export selected</Button>
              <Button type="button" onClick={() => setCreateOpen(true)}><Plus aria-hidden="true" className="mr-2 h-4 w-4" />Add contact</Button>
            </div>
          </div>

          <div className="mb-6">
            <label htmlFor="contact-search" className="sr-only">Search contacts</label>
            <div className="relative"><Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" /><Input id="contact-search" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Search by name or full address" className="pl-10" /></div>
          </div>

          {isLoading ? (
            <p role="status" className="py-12 text-center text-gray-400">Loading contacts...</p>
          ) : filteredContacts.length === 0 ? (
            <EmptyState icon={<Users aria-hidden="true" className="h-8 w-8" />} title={searchTerm ? "No contacts found" : "No contacts yet"} description={searchTerm ? "Try another name or full address." : "Add a contact to get started."} />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredContacts.map((contact) => {
                const pinned = pinnedIds.includes(contact.id);
                return (
                  <Card key={contact.id} className="min-w-0 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0"><h2 className="truncate font-semibold">{contact.name}</h2><LtrText><code className="mt-2 block break-all text-xs text-gray-400" title={contact.address}>{contact.address}</code></LtrText></div>
                      <div className="flex shrink-0 gap-1">
                        <button type="button" aria-label={`${pinned ? "Unpin" : "Pin"} ${contact.name}`} aria-pressed={pinned} onClick={() => togglePin(contact.id)} className={`rounded p-2 ${pinned ? "text-amber-300" : "text-gray-400 hover:text-white"}`}><Pin aria-hidden="true" className="h-4 w-4" /></button>
                        <button type="button" aria-label={`${contact.isFavorite ? "Remove favorite" : "Add favorite"} ${contact.name}`} onClick={() => toggleFavoriteContact(contact)} className={`rounded p-2 ${contact.isFavorite ? "text-amber-300" : "text-gray-400 hover:text-white"}`}><Star aria-hidden="true" className="h-4 w-4" /></button>
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <input type="checkbox" aria-label={`Select ${contact.name} for export`} checked={selectedIds.includes(contact.id)} onChange={(event) => setSelectedIds((current) => event.target.checked ? [...current, contact.id] : current.filter((id) => id !== contact.id))} />
                      <Button type="button" variant="ghost" size="sm" onClick={() => setEditContact(contact)}>Edit</Button>
                      <Button type="button" variant="ghost" size="sm" onClick={async () => { await dispatch(deleteContact(contact.id)).unwrap(); }} className="text-red-300">Delete</Button>
                      <Button type="button" variant="ghost" size="sm" onClick={() => void navigator.clipboard.writeText(contact.address)}><Copy aria-hidden="true" className="mr-1 h-3 w-3" />Copy</Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} title="Add Contact"><form onSubmit={createContactHandler} className="space-y-4"><Input label="Name" value={formData.name} onChange={(event) => setFormData((current) => ({ ...current, name: event.target.value }))} /><Input label="Address" value={formData.address} onChange={(event) => setFormData((current) => ({ ...current, address: event.target.value }))} /><Button type="submit">Create</Button></form></Modal>
        <Modal isOpen={Boolean(editContact)} onClose={() => setEditContact(null)} title="Edit Contact">{editContact && <form onSubmit={updateContactHandler} className="space-y-4"><Input label="Name" value={editContact.name} onChange={(event) => setEditContact((current) => current ? { ...current, name: event.target.value } : current)} /><Input label="Address" value={editContact.address} onChange={(event) => setEditContact((current) => current ? { ...current, address: event.target.value } : current)} /><Button type="submit">Save</Button></form>}</Modal>
        <ImportPreviewModal isOpen={Boolean(importPreview)} onClose={() => setImportPreview(null)} preview={importPreview} isImporting={isImporting} onConfirm={() => void confirmImport()} />
      </main>
    </ChatLayout>
  );
}
