import type { Metadata } from 'next';
import { FeeReceiptScreen } from '@/features/school/fee-receipt/fee-receipt-screen';

export const metadata: Metadata = { title: 'Fee receipt' };

export default function Page() {
  return <FeeReceiptScreen />;
}
