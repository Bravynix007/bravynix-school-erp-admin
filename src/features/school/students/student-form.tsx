'use client';

import type { Route } from 'next';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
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
import { useCountryChoice } from '../masters/use-masters';
import { AddressSection, boundFields, PersonalFields, PhoneFields } from '../person-fields';
import type { PersonText } from '../person-values';
import type { SectionChoice } from '../section-options';
import { useFormRows } from '../use-form-rows';
import { useSchoolForm } from '../use-school-form';
import { STUDENT_ERRORS } from './errors';
import { GuardianFields } from './guardian-fields';
import {
  MAX_GUARDIANS,
  newGuardian,
  studentProblems,
  studentValues,
  type GuardianValues,
  type StudentValues,
} from './student-values';
import type { Student } from './types';
import { STUDENT_PHOTO } from './use-students';

/** The fields the form shows an error under, named as the API names them. */
const FIELDS = [
  'firstName',
  'lastName',
  'gender',
  'dateOfBirth',
  'bloodGroup',
  'nationality',
  'admissionNo',
  'admissionDate',
  'contactEmail',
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
  'enrolment.academicYearId',
  'enrolment.classId',
  'enrolment.sectionId',
  'enrolment.rollNumber',
  'identity.aadhaarNumber',
  'identity.birthCertificateNumber',
];
const GUARDIAN_FIELDS = [
  'firstName',
  'lastName',
  'relation',
  'phone',
  'phone.countryCode',
  'phone.number',
  'alternatePhone',
  'email',
  'occupation',
];

/** Exactly one of the guardians left is primary. */
const onePrimary = (left: GuardianValues[]) =>
  left.some((one) => one.isPrimary) ? left : left.map((one, index) => ({ ...one, isPrimary: index === 0 }));

/** Where a new student can be placed. */
export interface Placements {
  years: { id: string; name: string }[];
  classes: { id: string; name: string }[];
  sections: SectionChoice[];
  /** The year a new student starts in: the current one. */
  yearId: string;
}

/**
 * Adds a student to an Institution, with `placements`, or changes `existing` (STU-02, STU-04). The class, section, roll
 * number, guardians and identity numbers of a student already there change on their profile.
 */
export function StudentForm({
  institutionId,
  existing,
  placements,
  saving,
  error: saveError,
  onSave,
  onReload,
  cancelHref,
}: {
  institutionId: string;
  existing?: Student;
  placements?: Placements;
  saving: boolean;
  /** The last save that failed. */
  error: unknown;
  onSave: (values: StudentValues) => void;
  /** Starts the form again from what is stored, after someone else saved first. */
  onReload?: () => void;
  cancelHref: Route;
}) {
  const t = useWords();
  const [values, setValues] = useState(() => studentValues(existing, placements?.yearId));
  const { body, ...form } = useSchoolForm<HTMLFormElement>(saveError, {
    INVALID_AADHAAR: 'errorAadhaarInvalid',
  });

  const photo = usePhotoUpload(STUDENT_PHOTO, institutionId);
  const { ready: placeReady, countryId } = useCountryChoice(values.countryId);

  const change = (patch: Partial<StudentValues>, ...fields: string[]) => {
    setValues((held) => ({ ...held, ...patch }));
    form.edit(...fields);
  };
  const bound = boundFields<StudentValues>(values, change, form.errorOf);
  const person = (key: PersonText, name?: string) => bound(key, name);

  const guardians = useFormRows<GuardianValues>({
    list: 'guardians',
    rows: values.guardians,
    onChange: (next) => setValues((held) => ({ ...held, guardians: next(held.guardians) })),
    form,
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    // The place is sent with the rest, and a photo on its way has no ID yet.
    if (saving || !placeReady || photo.isPending) return;
    guardians.markSent();
    const halves = halfTypedDates(body.current, t('webDateIncomplete'));
    if (form.accept(studentProblems(t, values, !existing, halves))) onSave({ ...values, countryId });
  }

  const shown = new Set([...FIELDS, ...guardians.sentFields(GUARDIAN_FIELDS)]);
  const sections = placements?.sections.filter((section) => section.classId === values.classId) ?? [];

  return (
    <form ref={body} noValidate onSubmit={submit} className="flex max-w-3xl flex-col gap-4">
      <FormPhoto
        name={fullName(values)}
        label={t('studentPhotoLabel')}
        stored={existing?.photoFileId ?? null}
        chosen={values.photoFileId}
        upload={photo}
        onChange={(photoFileId) => change({ photoFileId })}
      />

      <FormSection title={t('personFormPersonal')}>
        <PersonalFields field={person} />
      </FormSection>

      <FormSection title={t('studentFormAdmission')}>
        <TextField label={t('studentAdmissionNo')} inputClassName="font-mono" {...bound('admissionNo')} />
        <DateField
          label={t('studentAdmissionDate')}
          hint={t('studentAdmissionDateHelper')}
          name="admissionDate"
          min="2000-01-01"
          max="2100-12-31"
          {...bound('admissionDate')}
        />
      </FormSection>

      <FormSection title={t('personFormContact')}>
        <TextField
          label={t('studentContactEmail')}
          type="email"
          autoComplete="off"
          hint={t('studentContactEmailHelper')}
          className="sm:col-span-2"
          {...bound('contactEmail')}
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

      {placements ? (
        <>
          <FormSection title={t('studentFormPlacement')}>
            <Select
              label={t('studentYear')}
              requiredMark
              placeholder={t('choiceNone')}
              options={placements.years.map((year) => ({ value: year.id, label: year.name }))}
              {...bound('academicYearId', 'enrolment.academicYearId')}
            />
            <Select
              label={t('studentClass')}
              requiredMark
              placeholder={t('choiceNone')}
              options={placements.classes.map((one) => ({ value: one.id, label: one.name }))}
              {...bound('classId', 'enrolment.classId')}
              onChange={(event) =>
                // A section of another class is let go.
                change({ classId: event.target.value, sectionId: '' }, 'enrolment.classId')
              }
            />
            <Select
              label={t('studentSection')}
              requiredMark
              placeholder={t('choiceNone')}
              options={sections.map((section) => ({ value: section.id, label: section.name }))}
              disabled={values.classId === ''}
              {...bound('sectionId', 'enrolment.sectionId')}
            />
            <TextField
              label={t('studentRollNumber')}
              requiredMark
              inputClassName="font-mono"
              {...bound('rollNumber', 'enrolment.rollNumber')}
            />
          </FormSection>

          <FormSection title={t('studentFormGuardians')}>
            <p className="text-caption text-ink-secondary sm:col-span-2">{t('studentFormGuardiansHelper')}</p>
            {values.guardians.map((guardian, index) => (
              <GuardianFields
                key={guardian.key}
                number={index + 1}
                guardian={guardian}
                field={guardians.field(guardian)}
                takeFocus={guardian.key === guardians.added}
                onPrimary={() =>
                  setValues((held) => ({
                    ...held,
                    guardians: held.guardians.map((one) => ({ ...one, isPrimary: one.key === guardian.key })),
                  }))
                }
                onEmergency={(value) => guardians.change(guardian.key, { isEmergencyContact: value })}
                onRemove={
                  values.guardians.length > 1 ? () => guardians.remove(guardian.key, onePrimary) : undefined
                }
              />
            ))}
            <AddRow
              ref={guardians.addButton}
              label={t('studentAddGuardian')}
              full={values.guardians.length >= MAX_GUARDIANS}
              onAdd={() => guardians.add((key) => newGuardian(key))}
            />
          </FormSection>

          <FormSection title={t('studentFormIdentity')}>
            <TextField
              label={t('studentAadhaar')}
              hint={t('studentAadhaarHelper')}
              inputMode="numeric"
              autoComplete="off"
              maxLength={14}
              inputClassName="font-mono"
              {...bound('aadhaar', 'identity.aadhaarNumber')}
            />
            <TextField
              label={t('studentBirthCertificate')}
              inputClassName="font-mono"
              {...bound('birthCertificate', 'identity.birthCertificateNumber')}
            />
          </FormSection>
        </>
      ) : null}

      <FormEnd
        error={form.error}
        shown={shown}
        words={{
          ...STUDENT_ERRORS,
          // On an edit the student was deactivated meanwhile: nothing else the save sends can be missing.
          NOT_FOUND: existing ? 'errorStudentNotFound' : 'errorStudentFormNotFound',
        }}
        onReload={onReload}
        cancelHref={cancelHref}
        saving={saving}
        notReady={!placeReady || photo.isPending}
      />
    </form>
  );
}
