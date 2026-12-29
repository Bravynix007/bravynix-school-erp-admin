'use client';

import type { Route } from 'next';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { PictureSection } from '@/components/shell/picture-section';
import { Button } from '@/components/ui/button';
import { DateField } from '@/components/ui/date-field';
import { LinkButton } from '@/components/ui/link-button';
import { Select } from '@/components/ui/select';
import { TextField } from '@/components/ui/text-field';
import { ApiError } from '@/lib/api/api-error';
import { onlyFields } from '@/lib/api/field-errors';
import { halfTypedDates } from '@/lib/dom/half-typed';
import { useFileLink } from '@/lib/files/use-file-link';
import { useWords } from '@/words/words';
import { fullName } from '../display-name';
import { UPLOAD_ERRORS } from '../errors';
import { FormSection } from '../form-section';
import { useMasterEntries } from '../masters/use-masters';
import { AddressFields, PersonalFields, PhoneFields, type Bound } from '../person-fields';
import type { PersonText } from '../person-values';
import type { SectionChoice } from '../section-options';
import { useSchoolForm } from '../use-school-form';
import { WriteFailed } from '../write-failed';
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
import { useStudentPhoto } from './use-students';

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
  const countries = useMasterEntries({ type: 'countries' });
  // The rows the last save sent, in the order it sent them: the API names a row by its place in that order, and rows
  // are added and removed afterwards.
  const [sent, setSent] = useState<number[]>([]);
  const [added, setAdded] = useState<number | null>(null);
  const nextKey = useRef(1);
  const addButton = useRef<HTMLButtonElement>(null);
  const { body, ...form } = useSchoolForm<HTMLFormElement>(saveError, {
    INVALID_AADHAAR: 'errorAadhaarInvalid',
  });

  const photo = useStudentPhoto(institutionId);
  const stored = useFileLink(existing?.photoFileId ?? null);
  // The picture just chosen is shown from the file itself.
  const [preview, setPreview] = useState<string>();
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  const sole = countries.data?.length === 1 ? countries.data[0]!.id : null;
  const countryId = values.countryId === undefined ? sole : values.countryId;

  const change = (patch: Partial<StudentValues>, ...fields: string[]) => {
    setValues((held) => ({ ...held, ...patch }));
    form.edit(...fields);
  };
  const bound = (key: keyof StudentValues & string, name: string = key): Bound => ({
    value: values[key] as string,
    error: form.errorOf(name),
    onChange: (event) => change({ [key]: event.target.value }, name),
  });
  const person = (key: PersonText, name?: string) => bound(key, name);

  const changeGuardian = (key: number, patch: Partial<GuardianValues>) =>
    setValues((held) => ({
      ...held,
      guardians: held.guardians.map((one) => (one.key === key ? { ...one, ...patch } : one)),
    }));
  const guardianField =
    (guardian: GuardianValues) =>
    (key: keyof GuardianValues & string, name: string = key): Bound => {
      const at = sent.indexOf(guardian.key);
      const apiName = at < 0 ? undefined : `guardians[${at}].${name}`;
      return {
        value: guardian[key] as string,
        // The API can refuse the phone as a whole; that is said under the number.
        error: apiName
          ? (form.errorOf(apiName) ??
            (name === 'phone.number' ? form.errorOf(`guardians[${at}].phone`) : undefined))
          : undefined,
        onChange: (event) => {
          changeGuardian(guardian.key, { [key]: event.target.value });
          if (apiName) form.edit(apiName, `guardians[${at}].phone`);
        },
      };
    };

  // The button that calls this takes no press once there are as many as there may be.
  const addGuardian = () => {
    const key = nextKey.current++;
    setAdded(key);
    setValues((held) => ({ ...held, guardians: [...held.guardians, newGuardian(key)] }));
  };
  const removeGuardian = (key: number) => {
    setValues((held) => {
      const left = held.guardians.filter((one) => one.key !== key);
      // Exactly one of those left is primary.
      return {
        ...held,
        guardians: left.some((one) => one.isPrimary)
          ? left
          : left.map((one, index) => ({ ...one, isPrimary: index === 0 })),
      };
    });
    // The button that was pressed goes with the row.
    addButton.current?.focus();
  };

  function submit(event: FormEvent) {
    event.preventDefault();
    // The place is sent with the rest, and a photo on its way has no ID yet.
    if (saving || !countries.data || photo.isPending) return;
    setSent(values.guardians.map((one) => one.key));
    const halves = halfTypedDates(body.current, t('webDateIncomplete'));
    if (form.accept(studentProblems(t, values, !existing, halves))) onSave({ ...values, countryId });
  }

  const shown = new Set([
    ...FIELDS,
    ...sent.flatMap((_, index) => GUARDIAN_FIELDS.map((name) => `guardians[${index}].${name}`)),
  ]);
  const picture = preview ?? stored;
  const sections = placements?.sections.filter((section) => section.classId === values.classId) ?? [];

  return (
    <form ref={body} noValidate onSubmit={submit} className="flex max-w-3xl flex-col gap-4">
      <div className="rounded-xl border border-line bg-surface p-6">
        <PictureSection
          name={fullName(values) || t('studentPhotoLabel')}
          imageUrl={picture ?? null}
          shape="circle"
          heading={t('personFormPhoto')}
          note={
            photo.isPending
              ? t('personUploadingWait')
              : existing?.photoFileId && !values.photoFileId
                ? t('personPhotoKept')
                : t('studentPhotoLabel')
          }
          editing={{
            inputLabel: t('studentPhotoLabel'),
            chooseLabel: picture ? t('filesChangePhoto') : t('filesAddPhoto'),
            removeLabel: t('filesRemovePhoto'),
            pending: photo.isPending ? 'upload' : null,
            onFile: (file) =>
              photo.mutate(file, {
                onSuccess: (id) => {
                  change({ photoFileId: id });
                  setPreview(URL.createObjectURL(file));
                },
              }),
            // Only the one chosen here is taken off; a saved one is removed on the profile.
            onRemove: values.photoFileId
              ? () => {
                  change({ photoFileId: null });
                  setPreview(undefined);
                }
              : undefined,
          }}
          error={photo.isError ? <WriteFailed error={photo.error} words={UPLOAD_ERRORS} /> : null}
        />
      </div>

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

      <FormSection title={t('personFormAddress')}>
        <AddressFields
          field={person}
          place={{ countryId, stateId: values.stateId, cityId: values.cityId }}
          onPlace={(place, changed) => change(place, `address.${changed}`)}
          errors={{
            countryId: form.errorOf('address.countryId'),
            stateId: form.errorOf('address.stateId'),
            cityId: form.errorOf('address.cityId'),
          }}
        />
      </FormSection>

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
                field={guardianField(guardian)}
                takeFocus={guardian.key === added}
                onPrimary={() =>
                  setValues((held) => ({
                    ...held,
                    guardians: held.guardians.map((one) => ({ ...one, isPrimary: one.key === guardian.key })),
                  }))
                }
                onEmergency={(value) => changeGuardian(guardian.key, { isEmergencyContact: value })}
                onRemove={values.guardians.length > 1 ? () => removeGuardian(guardian.key) : undefined}
              />
            ))}
            <div className="sm:col-span-2">
              <Button
                ref={addButton}
                variant="secondary"
                aria-disabled={values.guardians.length >= MAX_GUARDIANS || undefined}
                onClick={addGuardian}
              >
                {t('studentAddGuardian')}
              </Button>
            </div>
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

      {form.error && !onlyFields(form.error, shown) ? (
        <WriteFailed
          error={form.error}
          words={{
            ...STUDENT_ERRORS,
            // On an edit the student was deactivated meanwhile: nothing else the save sends can be missing.
            NOT_FOUND: existing ? 'errorStudentNotFound' : 'errorStudentFormNotFound',
          }}
          action={
            onReload && form.error instanceof ApiError && form.error.code === 'VERSION_CONFLICT' ? (
              <Button variant="secondary" size="sm" onClick={onReload}>
                {t('institutionReload')}
              </Button>
            ) : undefined
          }
        />
      ) : null}

      <div className="flex flex-wrap justify-end gap-3">
        <LinkButton href={cancelHref} variant="secondary">
          {t('cancel')}
        </LinkButton>
        <Button
          type="submit"
          loading={saving}
          aria-disabled={!countries.data || photo.isPending || undefined}
        >
          {t('formSave')}
        </Button>
      </div>
    </form>
  );
}
