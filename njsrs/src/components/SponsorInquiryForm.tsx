"use client";

export default function SponsorInquiryForm() {
  return (
    <form onSubmit={(event) => event.preventDefault()} className="mt-6 space-y-5">
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-px w-px opacity-0" />
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          Name
          <input required name="name" maxLength={100} className="mt-2 block w-full border-2 border-brand-pale px-3 py-2 font-normal" />
        </label>
        <label className="block text-sm font-medium">
          Email
          <input required type="email" name="email" maxLength={254} className="mt-2 block w-full border-2 border-brand-pale px-3 py-2 font-normal" />
        </label>
      </div>
      <label className="block text-sm font-medium">
        Organization <span className="font-normal text-ink-soft">(optional)</span>
        <input name="organization" maxLength={150} className="mt-2 block w-full border-2 border-brand-pale px-3 py-2 font-normal" />
      </label>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          Estimated gift or sponsorship level
          <input name="amount" maxLength={80} placeholder="For example, $500 or Silver sponsor" className="mt-2 block w-full border-2 border-brand-pale px-3 py-2 font-normal" />
        </label>
        <label className="block text-sm font-medium">
          Area of support
          <select name="support" className="mt-2 block w-full border-2 border-brand-pale bg-white px-3 py-2 font-normal">
            <option>General support</option>
            <option>Student access</option>
            <option>Travel support</option>
            <option>Awards</option>
            <option>Event support</option>
          </select>
        </label>
      </div>
      <label className="block text-sm font-medium">
        Message
        <textarea required name="message" maxLength={3000} rows={5} className="mt-2 block w-full resize-y border-2 border-brand-pale px-3 py-2 font-normal" />
      </label>
      <p className="text-sm font-light leading-[1.6] text-ink-soft">Donations and sponsorship inquiries support the NJSRS event, including student access, judging, awards, materials, and event logistics.</p>
      <button type="button" disabled className="bg-brand px-6 py-3 font-medium text-white opacity-60">
        Inquiry form coming soon
      </button>
      <p className="text-sm font-light text-ink-soft">This form is not accepting submissions yet.</p>
    </form>
  );
}
