import React, { useEffect, useState } from 'react';
import { Phone } from 'lucide-react';
import { authed } from '../../../shared/afApiSession';

interface OperationsContact { phone: string; email: string; hours: string }

const EMPTY: OperationsContact = { phone: '', email: '', hours: '' };

/** The Operations desk contact that the customer, driver and provider apps show (setting contact.operations). */
export const OperationsContactCard: React.FC = () => {
  const [value, setValue] = useState<OperationsContact>(EMPTY);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [status, setStatus] = useState<string>('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    authed<{ value: Partial<OperationsContact> | null; updatedAt: string | null }>('GET', '/api/v1/settings/contact.operations')
      .then((res) => {
        setValue({ ...EMPTY, ...(res.value ?? {}) });
        setUpdatedAt(res.updatedAt);
      })
      .catch(() => setStatus('Could not load the Operations contact.'));
  }, []);

  const save = async () => {
    setSaving(true);
    setStatus('');
    try {
      const clean = { phone: value.phone.trim(), email: value.email.trim(), hours: value.hours.trim() };
      await authed('PUT', '/api/v1/settings/contact.operations', { value: clean });
      setValue(clean);
      setUpdatedAt(new Date().toISOString());
      setStatus('Saved. The apps show the new contact straight away.');
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Could not save.');
    } finally {
      setSaving(false);
    }
  };

  const field = (key: keyof OperationsContact, label: string, placeholder: string) => (
    <label className="flex flex-col gap-1 text-[12px] text-[#596273]">
      {label}
      <input
        value={value[key]}
        placeholder={placeholder}
        onChange={(e) => setValue({ ...value, [key]: e.target.value })}
        className="px-3 py-2 border border-[#D9DDE5] rounded-[8px] text-[13px] text-[#111827]"
      />
    </label>
  );

  return (
    <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-4">
      <div className="flex items-center gap-2">
        <Phone className="w-4 h-4 text-[#1257D6]" />
        <h2 className="text-[14px] font-semibold text-[#111827]">Operations desk contact</h2>
      </div>
      <p className="text-[12px] text-[#596273]">
        Shown in the customer, driver and provider apps for calls and help. Leave blank until the number is live.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {field('phone', 'Phone', '+91 …')}
        {field('email', 'Email', 'ops@…')}
        {field('hours', 'Hours', '24 x 7')}
      </div>
      <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 gap-3">
        <span className="text-[11px] text-[#596273]">
          {status || (updatedAt ? `Last saved ${new Date(updatedAt).toLocaleString('en-IN')}` : 'Not set yet')}
        </span>
        <button
          onClick={save}
          disabled={saving}
          className="px-4 py-2 bg-[#1565F0] text-white text-[13px] font-medium rounded-[8px] disabled:opacity-60"
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  );
};
