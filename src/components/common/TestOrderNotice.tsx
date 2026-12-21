export function TestOrderNotice({ token }: { token: string }) {
  if (!token.startsWith('TEST-')) return null;
  return (
    <span className="block my-1 border-2 border-current rounded px-2 py-1 text-xs font-bold tracking-normal leading-snug text-red-600 print:text-black">
      TEST ORDER · No money collected · Do not prepare
    </span>
  );
}
