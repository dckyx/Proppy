/** Pasek informujący, że biuro jest wersją demonstracyjną z danymi testowymi. */
export function DemoBanner({ show }: { show?: boolean }) {
  if (!show) return null;
  return (
    <div
      role="status"
      className="w-full bg-amber-400 px-4 py-1.5 text-center text-xs font-medium text-amber-950"
    >
      Wersja demonstracyjna: wszystkie dane są przykładowe.
    </div>
  );
}
