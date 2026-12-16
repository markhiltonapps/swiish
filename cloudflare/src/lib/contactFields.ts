import type { ContactInfo } from '../../shared/types';

/** The contact fields people review after a scan and edit later on the Leads page. */
export const CONTACT_FIELDS: { key: keyof ContactInfo; label: string; type?: string; multiline?: boolean }[] = [
  { key: 'name', label: 'Name' },
  { key: 'title', label: 'Job title' },
  { key: 'company', label: 'Company' },
  { key: 'phone', label: 'Phone', type: 'tel' },
  { key: 'email', label: 'Email', type: 'email' },
  { key: 'website', label: 'Website', type: 'url' },
  { key: 'address', label: 'Address', multiline: true },
  { key: 'notes', label: 'Notes', multiline: true },
];
