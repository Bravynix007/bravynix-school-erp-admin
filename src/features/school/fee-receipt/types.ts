/** What a school chose to print at the head of its fee receipts, under its name (PRD 8.4). */
export interface ReceiptChoice {
  showLogo: boolean;
  showAddress: boolean;
  /** Printed instead of the school profile's address; `null` follows the profile. */
  address: string | null;
  showPhone: boolean;
  /** Printed instead of the school profile's number; `null` follows the profile. */
  phone: string | null;
}

/** The choice in force for an Institution, and what its profile holds to choose from (FEE-16). */
export interface ReceiptSettings extends ReceiptChoice {
  /** 0 while the Institution has saved none. */
  version: number;
  profile: {
    address: string | null;
    phone: string | null;
    logoUrl: string | null;
    /** False when the logo is a picture a receipt cannot draw (a WebP one, say). */
    logoPrintable: boolean;
  };
}
