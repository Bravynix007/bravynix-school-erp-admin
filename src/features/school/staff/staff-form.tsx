'use client';

import type { Route } from 'next';
import { useState, type FormEvent } from 'react';
import { DateField } from '@/components/ui/date-field';
import { Select } from '@/components/ui/select';
import { TextField } from '@/components/ui/text-field';
import { halfTypedDates } from '@/lib/dom/half-typed';
import { useWords } from '@/words/words';
import { fullName } from '../display-name';
import { FormEnd } from '../form-end';
import { FormPhoto, usePhotoUpload } from '../form-photo';
import { AddRow } from '../form-row';
import { FormSection } from '../form-section';
import { masterOptions } from '../masters/master-options';
import type { MasterEntry } from '../masters/masters-api';
import { useCountryChoice } from '../masters/use-masters';
import { AddressSection, boundFields, PersonalFields, PhoneFields } from '../person-fields';
import type { PersonText } from '../person-values';
import { useFormRows } from '../use-form-rows';
import { useSchoolForm } from '../use-school-form';
import { ContactFields } from './contact-fields';
import { EducationFields } from './education-fields';
import { STAFF_ERRORS } from './errors';
import { EMPLOYMENT_TYPES, employmentName } from './staff-names';
import {
  MAX_CONTACTS,
  MAX_EDUCATIONS,
  newContact,
  newEducation,
  staffProblems,
  staffValues,
  type ContactValues,
  type EducationValues,
  type StaffValues,
} from './staff-values';
import type { StaffMember } from './types';
import { STAFF_PHOTO } from './use-staff';

/** The fields the form shows an error under, named as the API names them. */
const FIELDS = [
  'firstName',
  'lastName',
  'gender',
  'dateOfBirth',
  'bloodGroup',
  'nationality',
  'email',
  'mobile',
  'mobile.countryCode',
  'mobile.number',
  'alternateNumber',
  'address.line1',
  'address.line2',
  'address.pincode',
  'address.countryId',
  'address.stateId',
  'address.cityId',
  'employeeCode',
  'classCategoryId',
  'designationId',
  'employmentType',
  'joiningDate',
  'resignationDate',
];
const EDUCATION_FIELDS = ['degree', 'qualification', 'specialization', 'institutionName', 'yearOfPassing'];
const CONTACT_FIELDS = [
  'contactName',
  'relation',
  'phone',
  'phone.countryCode',
  'phone.number',
  'alternateNumber',
  'isPrimary',
];

/** Adds a staff member at an Institution, or changes `existing` (STF-02, STF-04). The login changes apart (STF-13). */
export function StaffForm({
  institutionId,
  existing,
  categories,
  designations,
  saving,
  error: saveError,
  onSave,
  onReload,
  cancelHref,
}: {
  institutionId: string;
  existing?: StaffMember;
  categories: MasterEntry[];
  designations: MasterEntry[];
  saving: boolean;
  /** The last save that failed. */
  error: unknown;
  onSave: (values: StaffValues) => void;
  /** Starts the form again from what is stored, after someone else saved first. */
  onReload?: () => void;
  cancelHref: Route;
}) {
  const t = useWords();
  const [values, setValues] = useState(() => staffValues(existing));
  const { body, ...form } = useSchoolForm<HTMLFormElement>(saveError);
  const photo = usePhotoUpload(STAFF_PHOTO, institutionId);
  const { ready: placeReady, countryId } = useCountryChoice(values.countryId);

  const change = (patch: Partial<StaffValues>, ...fields: string[]) => {
    setValues((held) => ({ ...held, ...patch }));
    form.edit(...fields);
  };
  const bound = boundFields<StaffValues>(values, change, form.errorOf);
  const person = (key: PersonText, name?: string) => bound(key, name);

  const [educations, addEducation] = useFormRows<EducationValues>({
    list: 'educations',
    rows: values.educations,
    onChange: (next) => setValues((held) => ({ ...held, educations: next(held.educations) })),
    form,
  });
  const [contacts, addContact] = useFormRows<ContactValues>({
    list: 'emergencyContacts',
    rows: values.contacts,
    onChange: (next) => setValues((held) => ({ ...held, contacts: next(held.contacts) })),
    form,
  });

  /** At most one contact is primary. */
  const choosePrimary = (key: number, isPrimary: boolean) => {
    setValues((held) => ({
      ...held,
      contacts: held.contacts.map((one) => ({ ...one, isPrimary: one.key === key && isPrimary })),
    }));
    form.edit(...contacts.sentFields(['isPrimary']));
  };

  function submit(event: FormEvent) {
    event.preventDefault();
    // The place is sent with the rest, and a photo on its way has no ID yet.
    if (saving || !placeReady || photo.isPending) return;
    educations.markSent();
    contacts.markSent();
    const halves = halfTypedDates(body.current, t('webDateIncomplete'));
    if (form.accept(staffProblems(t, values, !existing, halves))) onSave({ ...values, countryId });
  }

  const shown = new Set([
    ...FIELDS,
    ...educations.sentFields(EDUCATION_FIELDS),
    ...contacts.sentFields(CONTACT_FIELDS),
  ]);

  return (
    <form ref={body} noValidate onSubmit={submit} className="flex max-w-3xl flex-col gap-4">
      <FormPhoto
        name={fullName(values)}
        label={t('staffPhotoLabel')}
        stored={existing?.photoFileId ?? null}
        chosen={values.photoFileId}
        upload={photo}
        onChange={(photoFileId) => change({ photoFileId })}
      />

      <FormSection title={t('personFormPersonal')}>
        <PersonalFields field={person} />
      </FormSection>

      <FormSection title={t('personFormContact')}>
        <TextField
          label={t('profileEmail')}
          type="email"
          autoComplete="off"
          // The login is named when a staff member is added; STF-13 changes it.
          readOnly={existing !== undefined}
          requiredMark={existing === undefined}
          hint={existing ? t('staffEmailEditHelper') : t('staffEmailAddHelper')}
          className="sm:col-span-2"
          {...bound('email')}
        />
        <PhoneFields
          countryCode={person('mobileCountryCode', 'mobile.countryCode')}
          number={{
            ...person('mobileNumber', 'mobile.number'),
            // The API can refuse the phone as a whole; that is said here too.
            error: form.errorOf('mobile.number') ?? form.errorOf('mobile'),
            onChange: (event) => change({ mobileNumber: event.target.value }, 'mobile.number', 'mobile'),
          }}
          alternate={person('alternateNumber')}
        />
      </FormSection>

      <AddressSection
        field={person}
        place={{ countryId, stateId: values.stateId, cityId: values.cityId }}
        onPlace={change}
        errorOf={form.errorOf}
      />

      <FormSection title={t('staffSectionEmployment')}>
        <TextField label={t('staffEmployeeId')} inputClassName="font-mono" {...bound('employeeCode')} />
        <Select
          label={t('staffCategory')}
          requiredMark
          placeholder={t('choiceNone')}
          options={masterOptions(t, categories, values.categoryId || null)}
          {...bound('categoryId', 'classCategoryId')}
        />
        <Select
          label={t('staffDesignation')}
          placeholder={t('choiceNone')}
          options={masterOptions(t, designations, values.designationId || null)}
          {...bound('designationId')}
        />
        <Select
          label={t('staffEmploymentType')}
          placeholder={t('choiceNone')}
          options={EMPLOYMENT_TYPES.map((code) => ({ value: String(code), label: employmentName(t, code)! }))}
          {...bound('employmentType')}
        />
        <DateField
          label={t('staffJoiningDate')}
          name="joiningDate"
          min="1950-01-01"
          max="2100-12-31"
          {...bound('joiningDate')}
        />
        <DateField
          label={t('staffResignationDate')}
          name="resignationDate"
          min="1950-01-01"
          max="2100-12-31"
          {...bound('resignationDate')}
        />
      </FormSection>

      <FormSection title={t('staffFormEducation')}>
        {values.educations.map((line, index) => (
          <EducationFields
            key={line.key}
            number={index + 1}
            field={educations.field(line)}
            takeFocus={line.key === educations.added}
            onRemove={() => educations.remove(line.key)}
          />
        ))}
        <AddRow
          ref={addEducation}
          label={t('staffAddEducation')}
          full={values.educations.length >= MAX_EDUCATIONS}
          onAdd={() => educations.add((key) => newEducation(key))}
        />
      </FormSection>

      <FormSection title={t('staffFormEmergency')}>
        {values.contacts.map((contact, index) => (
          <ContactFields
            key={contact.key}
            number={index + 1}
            contact={contact}
            field={contacts.field(contact)}
            primaryError={contacts.errorOf(contact, 'isPrimary')}
            takeFocus={contact.key === contacts.added}
            onPrimary={(value) => choosePrimary(contact.key, value)}
            onRemove={() => contacts.remove(contact.key)}
          />
        ))}
        <AddRow
          ref={addContact}
          label={t('staffAddContact')}
          full={values.contacts.length >= MAX_CONTACTS}
          onAdd={() => contacts.add((key) => newContact(key))}
        />
      </FormSection>

      <FormEnd
        error={form.error}
        shown={shown}
        words={{
          ...STAFF_ERRORS,
          // On an edit the record was deactivated meanwhile; on an add the Institution is gone.
          NOT_FOUND: existing ? 'errorStaffNotFound' : 'errorInstitutionNotFound',
        }}
        onReload={onReload}
        cancelHref={cancelHref}
        saving={saving}
        notReady={!placeReady || photo.isPending}
      />
    </form>
  );
}
