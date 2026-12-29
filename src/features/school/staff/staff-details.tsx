'use client';

import { KeyValueList } from '@/components/ui/key-value-list';
import { Mono } from '@/components/ui/mono';
import { StatusChip } from '@/components/ui/status-chip';
import { formatSchoolDate } from '@/lib/format/date';
import { useWords } from '@/words/words';
import { DetailCard, given, personalFacts, phoneText } from '../details';
import { useAddressText } from '../masters/use-masters';
import { employmentName } from './staff-names';
import type { Education, EmergencyContact, StaffMember } from './types';
import { useStaffNames } from './use-staff-names';

/**
 * Who a staff member is, how to reach them, their employment, education and emergency contacts (STF-03), as the Admin
 * and the staff member themselves read it.
 */
export function StaffDetails({ member }: { member: StaffMember }) {
  const t = useWords();
  const names = useStaffNames();
  const address = useAddressText(member.address);
  const personal = given([
    [
      t('staffEmployeeId'),
      member.employeeCode && <Mono className="wrap-anywhere">{member.employeeCode}</Mono>,
    ],
    [t('staffDesignation'), names.designation(member.designationId)],
    [t('staffCategory'), names.category(member.classCategoryId)],
    ...personalFacts(t, member),
  ]);
  const contact = given([
    [t('profileEmail'), member.person.email],
    [t('personMobile'), phoneText(member.mobile)],
    [t('personAlternateNumber'), member.alternateNumber],
    [t('staffAddress'), address ? <span className="whitespace-pre-line">{address}</span> : null],
  ]);
  const employment = given([
    [t('staffEmploymentType'), employmentName(t, member.employmentType)],
    [t('staffJoiningDate'), member.joiningDate && formatSchoolDate(member.joiningDate)],
    [t('staffResignationDate'), member.resignationDate && formatSchoolDate(member.resignationDate)],
  ]);
  return (
    <>
      {personal.length > 0 ? (
        <DetailCard>
          <KeyValueList items={personal} />
        </DetailCard>
      ) : null}
      <DetailCard title={t('personFormContact')}>
        <KeyValueList items={contact} />
      </DetailCard>
      {employment.length > 0 ? (
        <DetailCard title={t('staffSectionEmployment')}>
          <KeyValueList items={employment} />
        </DetailCard>
      ) : null}
      {member.educations.length > 0 ? (
        <DetailCard title={t('staffSectionEducation')}>
          <ul className="flex flex-col divide-y divide-line-subtle">
            {member.educations.map((education, index) => (
              <EducationItem key={index} education={education} />
            ))}
          </ul>
        </DetailCard>
      ) : null}
      {member.emergencyContacts.length > 0 ? (
        <DetailCard title={t('staffSectionEmergency')}>
          <ul className="flex flex-col divide-y divide-line-subtle">
            {member.emergencyContacts.map((contact, index) => (
              <ContactItem key={index} contact={contact} />
            ))}
          </ul>
        </DetailCard>
      ) : null}
    </>
  );
}

function EducationItem({ education }: { education: Education }) {
  const detail = [
    education.qualification,
    education.specialization,
    education.institutionName,
    education.yearOfPassing,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <h3 className="text-body font-semibold wrap-anywhere">{education.degree}</h3>
      {detail ? <p className="text-caption wrap-anywhere text-ink-secondary">{detail}</p> : null}
    </li>
  );
}

function ContactItem({ contact }: { contact: EmergencyContact }) {
  const t = useWords();
  return (
    <li className="flex flex-col items-start gap-1 py-3 first:pt-0 last:pb-0">
      <h3 className="text-body font-semibold wrap-anywhere">
        {contact.relation
          ? t('staffContactRelation', { name: contact.contactName, relation: contact.relation })
          : contact.contactName}
      </h3>
      <p className="text-caption wrap-anywhere text-ink-secondary">
        {[phoneText(contact.phone), contact.alternateNumber].filter(Boolean).join(' · ')}
      </p>
      {contact.isPrimary ? <StatusChip tone="info" label={t('staffPrimaryContact')} wrap /> : null}
    </li>
  );
}
