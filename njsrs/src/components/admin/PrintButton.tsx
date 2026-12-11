"use client";

export default function PrintButton() {
  return <button type="button" onClick={() => window.print()} className="border-2 border-brand px-4 py-2 text-sm font-medium text-brand hover:bg-brand hover:text-white">Print this page</button>;
}
