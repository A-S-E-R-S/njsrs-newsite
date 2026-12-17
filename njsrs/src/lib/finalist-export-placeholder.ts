/**
 * Google Apps Script placeholder for future per-category finalist master decks.
 *
 * Planned implementation:
 * 1. Create a Google Apps Script Web App owned by the NJSRS Google account.
 * 2. The admin panel creates one queued job per NJSRS category and stores the
 *    approved finalist project IDs in D1. The eventual Apps Script Web App should
 *    accept a signed, short-lived request containing the chapter, category, source
 *    Google Slides IDs, and an idempotency key. Never trust a project list supplied
 *    directly by a browser.
 * 3. Apps Script should verify that every source link is a Google Slides URL shared
 *    with the NJSRS Google account, or use the public-view policy required by the
 *    event. It should copy a category-specific master template, import each source
 *    presentation's slides with SlidesApp/Drive API, preserve each project's design,
 *    and add a separator slide only if the admin elects to use one.
 * 4. The Web App should report queued/running/ready/failed progress to a signed
 *    callback endpoint. It must retry safely by idempotency key, limit runtime and
 *    file size, and never expose Google credentials to the NJSRS Worker or browser.
 * 5. The Worker should save only the returned presentation ID/URL after validating
 *    the callback signature and matching the queued category. Admins then open the
 *    deck in Google Slides, make manual formatting changes, and paste the corrected
 *    Google Slides URL back into this admin page. The Worker stores the URL and audit
 *    metadata; the Slides content stays in Google Drive.
 * 6. Configure the Apps Script URL, signing secret, Google Drive folder/template
 *    IDs, allowed account, callback URL, and retry policy as production secrets
 *    before enabling the real queue runner.
 *
 * Do not put Google credentials in this repository. The current UI records and
 * displays safe placeholder jobs, but it does not claim that a master deck was
 * generated. Saving the corrected Slides link is deliberately manual and admin-only.
 */
export const finalistMasterDeckIntegration = "google-apps-script-pending";
export const finalistMasterDeckStatus = "queued-placeholder-only";
