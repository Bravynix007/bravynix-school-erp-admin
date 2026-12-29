import type { StaffMember, StaffSummary } from '@/features/school/staff/types';

/** A made-up staff member for the tests, as the list and as the record give her. */
export function summary(overrides: Partial<StaffSummary> = {}): StaffSummary {
  return {
    id: 'm1',
    homeInstitutionId: 'i1',
    employeeCode: 'T-12',
    firstName: 'Meera',
    lastName: 'Nair',
    photoFileId: null,
    designationId: 'd1',
    classCategoryId: 'cat1',
    isBlocked: false,
    ...overrides,
  };
}

export function member(overrides: Partial<StaffMember> = {}): StaffMember {
  return {
    ...summary(),
    person: { id: 'p9', email: 'meera@staff.test' },
    gender: 2,
    dateOfBirth: '1990-05-17',
    bloodGroup: 'O+',
    nationality: 'Indian',
    mobile: { countryCode: '91', number: '9000000011' },
    alternateNumber: '9000000012',
    address: {
      line1: '4 Lake Road',
      line2: null,
      countryId: 'in',
      stateId: 'ka',
      cityId: 'blr',
      pincode: '560002',
    },
    joiningDate: '2020-06-01',
    resignationDate: '2027-03-31',
    employmentType: 4,
    educations: [
      {
        degree: 'B.Ed',
        qualification: 'Bachelor',
        specialization: 'Mathematics',
        institutionName: 'Mysore College',
        yearOfPassing: 2012,
      },
      {
        degree: 'M.Sc',
        qualification: null,
        specialization: null,
        institutionName: null,
        yearOfPassing: null,
      },
    ],
    emergencyContacts: [
      {
        contactName: 'Arun',
        relation: 'Brother',
        phone: { countryCode: '91', number: '9000000013' },
        alternateNumber: '9000000014',
        isPrimary: true,
      },
      {
        contactName: 'Latha',
        relation: null,
        phone: { countryCode: '91', number: '9000000015' },
        alternateNumber: null,
        isPrimary: false,
      },
    ],
    subjectIds: [],
    institutionIds: [],
    classTeachers: [],
    status: 1,
    version: 3,
    ...overrides,
  };
}
