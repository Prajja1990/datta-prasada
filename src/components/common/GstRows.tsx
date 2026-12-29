import React from 'react';

export function GstRows({ taxAmount, thermal = false }: { taxAmount: number; thermal?: boolean }) {
  // Split the existing tax in paise so both rows always reconcile to the saved bill.
  const paise = Math.round(taxAmount * 100);
  const central = Math.round(paise / 2);
  return (
    <>
      {['CGST', 'SGST'].map((label, index) => (
        <div key={label} className={thermal ? 'flex justify-between text-[10px] text-stone-600' : 'flex justify-between text-stone-600'}>
          <span>{label} (2.5%):</span>
          <span className="font-mono">₹{((index === 0 ? central : paise - central) / 100).toFixed(2)}</span>
        </div>
      ))}
    </>
  );
}
