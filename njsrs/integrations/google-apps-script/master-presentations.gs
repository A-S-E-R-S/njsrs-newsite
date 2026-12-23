/**
 * NJSRS master-presentation combiner.
 *
 * Deploy this file as a Google Apps Script Web App. It uses SlidesApp and
 * DriveApp, so no Google service-account key is placed in the NJSRS Worker.
 * The script runs as the Google account that owns the deployment and must be
 * able to open the submitted Google Slides links.
 */

function doPost(e) {
  var outer = JSON.parse(e.postData.contents || "{}");
  var secret = PropertiesService.getScriptProperties().getProperty("NJSRS_MASTER_SECRET");
  if (!secret || !outer.signedPayload || !outer.signature || !constantTimeEqual_(outer.signature, hmac_(outer.signedPayload, secret))) {
    return json_({ ok: false, error: "Unauthorized" });
  }

  var request = JSON.parse(outer.signedPayload);
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return json_({ ok: false, error: "Another combiner is already running" });
  try {
    return json_(combine_(request, secret));
  } catch (error) {
    try { callback_(request, { jobId: request.jobId, status: "failed", progress: 0, error: String(error && error.message || error) }, secret); } catch (_) {}
    return json_({ ok: false, error: String(error && error.message || error) });
  } finally {
    lock.releaseLock();
  }
}

function combine_(request, secret) {
  callback_(request, { jobId: request.jobId, status: "running", progress: 5, message: "Reading approved finalist links" }, secret);
  var manifest = JSON.parse(UrlFetchApp.fetch(request.manifestUrl, {
    method: "get",
    headers: { Authorization: "Bearer " + secret },
    muteHttpExceptions: true
  }).getContentText());
  if (!manifest.sources || !manifest.sources.length) throw new Error("No accepted Google Slides links were found for this job.");

  var properties = PropertiesService.getScriptProperties();
  var folderId = properties.getProperty("NJSRS_MASTER_FOLDER_ID");
  var templateId = properties.getProperty("NJSRS_MASTER_TEMPLATE_ID");
  var title = "NJSRS " + manifest.job.category + " · " + new Date().getFullYear();
  var file;
  if (templateId) {
    file = folderId ? DriveApp.getFileById(templateId).makeCopy(title, DriveApp.getFolderById(folderId)) : DriveApp.getFileById(templateId).makeCopy(title);
  } else {
    file = DriveApp.getFileById(SlidesApp.create(title).getId());
    if (folderId) DriveApp.getFolderById(folderId).addFile(file);
  }
  var destination = SlidesApp.openById(file.getId());
  var existingSlides = destination.getSlides();
  if (!templateId && existingSlides.length === 1 && existingSlides[0].getPageElements().length === 0) existingSlides[0].remove();

  manifest.sources.forEach(function(source, index) {
    var sourceId = presentationId_(source.sourceUrl);
    if (!sourceId) throw new Error("Invalid Google Slides URL for " + source.projectTitle);
    var sourcePresentation = SlidesApp.openById(sourceId);
    sourcePresentation.getSlides().forEach(function(slide) { destination.appendSlide(slide); });
    callback_(request, { jobId: request.jobId, status: "running", progress: 10 + Math.round(((index + 1) / manifest.sources.length) * 80), message: "Copied " + (index + 1) + " of " + manifest.sources.length + " presentations" }, secret);
  });
  destination.saveAndClose();
  if (properties.getProperty("NJSRS_SET_ANYONE_VIEW") === "true") {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  }
  var url = "https://docs.google.com/presentation/d/" + file.getId() + "/edit";
  callback_(request, { jobId: request.jobId, status: "ready", progress: 100, message: "Deck generated; admin review is required", presentationUrl: url, providerJobId: file.getId() }, secret);
  return { ok: true, presentationUrl: url };
}

function callback_(request, payload, secret) {
  payload.timestamp = Date.now();
  var body = JSON.stringify(payload);
  UrlFetchApp.fetch(request.callbackUrl, {
    method: "post",
    contentType: "application/json",
    headers: { "X-NJSRS-Signature": hmac_(body, secret) },
    payload: body,
    muteHttpExceptions: true
  });
}

function presentationId_(url) {
  var match = String(url || "").match(/\/presentation\/d\/([a-zA-Z0-9_-]+)/);
  return match ? match[1] : null;
}

function hmac_(value, secret) {
  var bytes = Utilities.computeHmacSha256Signature(value, secret);
  return Utilities.base64Encode(bytes);
}

function constantTimeEqual_(a, b) {
  if (a.length !== b.length) return false;
  var result = 0;
  for (var i = 0; i < a.length; i++) result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return result === 0;
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
