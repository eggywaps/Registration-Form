// Google Apps Script backend for Christmas Party Registration.
// Create a Google Sheet, open Extensions > Apps Script, paste this code, and deploy as a Web App.
// Execute as: Me | Who has access: Anyone
const SHEET_NAME = "Attendees";

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(["ID", "Full Name", "Created At", "Device ID", "Department"]);
  }
  if (!sh.getRange(1, 5).getValue()) sh.getRange(1, 5).setValue("Department");
  return sh;
}

function output_(e, data) {
  const callback = (e && e.parameter && e.parameter.callback) || "";
  const json = JSON.stringify(data);
  if (callback && /^[A-Za-z_$][0-9A-Za-z_$]*$/.test(callback)) {
    return ContentService.createTextOutput(callback + "(" + json + ");")
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return handle_(e); } finally { lock.releaseLock(); }
}

function handle_(e) {
  const p = (e && e.parameter) || {};
  const action = p.action || "list";
  const sh = sheet_();
  const rows = sh.getDataRange().getValues();

  if (action === "register") {
    const name = String(p.name || "").trim().replace(/\s+/g, " ");
    if (!name) return output_(e, {ok:false, message:"Name is required."});
    const dept = String(p.dept || "").trim().replace(/\s+/g, " ");
    if (!dept) return output_(e, {ok:false, message:"Department is required."});
    const duplicate = rows.slice(1).some(r => String(r[1]).trim().toLowerCase() === name.toLowerCase() && String(r[4] || "").trim().toLowerCase() === dept.toLowerCase());
    if (duplicate) return output_(e, {ok:true, duplicate:true, message:"Name already exists."});
    if (p.confirm !== "1") {
      const others = rows.slice(1)
        .filter(r => String(r[1]).trim().toLowerCase() === name.toLowerCase())
        .map(r => String(r[4] || "").trim())
        .filter(d => d && d.toLowerCase() !== dept.toLowerCase());
      if (others.length) return output_(e, {ok:true, needsConfirm:true, depts:others});
    }
    const id = Utilities.getUuid();
    const createdAt = new Date().toISOString();
    sh.appendRow([id, name, createdAt, String(p.deviceId || ""), dept]);
    return output_(e, {ok:true, id:id, name:name, dept:dept, createdAt:createdAt});
  }

  if (action === "list") {
    const attendees = rows.slice(1).filter(r => r[1]).map(r => ({
      id:String(r[0]), name:String(r[1]), createdAt:String(r[2]), dept:String(r[4] || "")
    }));
    return output_(e, {ok:true, attendees:attendees});
  }

  if (action === "update") {
    const clean = v => String(v || "").trim().replace(/\s+/g, " ");
    const name = clean(p.name).toLowerCase(), dept = clean(p.dept).toLowerCase();
    const newName = clean(p.newName), newDept = clean(p.newDept);
    if (!newName || !newDept) return output_(e, {ok:false, message:"Name and department are required."});
    let target = -1, clash = false;
    for (let i = 1; i < rows.length; i++) {
      const rn = String(rows[i][1]).trim().toLowerCase(), rd = String(rows[i][4] || "").trim().toLowerCase();
      if (rn === name && rd === dept) target = i;
      else if (rn === newName.toLowerCase() && rd === newDept.toLowerCase()) clash = true;
    }
    if (target < 0) return output_(e, {ok:false, message:"That attendee was not found in the database. Refresh and try again."});
    if (clash) return output_(e, {ok:false, message:"Another attendee already has that name and department."});
    sh.getRange(target + 1, 2).setValue(newName);   // column B = Full Name
    sh.getRange(target + 1, 5).setValue(newDept);   // column E = Department
    return output_(e, {ok:true, name:newName, dept:newDept});
  }

  if (action === "delete") {
    const target = String(p.name || "").trim().replace(/\s+/g, " ").toLowerCase();
    const targetDept = String(p.dept || "").trim().replace(/\s+/g, " ").toLowerCase();
    for (let i = rows.length - 1; i >= 1; i--) {
      if (String(rows[i][1]).trim().toLowerCase() === target && String(rows[i][4] || "").trim().toLowerCase() === targetDept) sh.deleteRow(i + 1);
    }
    return output_(e, {ok:true});
  }

  return output_(e, {ok:false, message:"Unknown action."});
}
