import Image from 'next/image';

/** The product's mark and name, as the schools know it from the phone app. */
export function Brand() {
  return (
    <span className="flex items-center gap-3">
      <Image src="/logo.png" alt="" width={32} height={32} className="shrink-0 rounded-md" />
      <span className="text-h3 font-semibold text-white">Bravynix ERP</span>
    </span>
  );
}
