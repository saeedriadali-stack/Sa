/**
 * صندوق اقتراحات تطبيق «أراضي».
 * يستقبل ما يرسله التطبيق ويحوّله بريداً إلى صاحب هذا الحساب، مع التسجيل الصوتي مرفقاً إن وُجد.
 * النشر: Deploy > New deployment > Web app، Execute as: Me، Who has access: Anyone.
 */
function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);
    if (d.app !== 'aradi' || !d.id) return reply({ ok: false, error: 'طلب غير معروف' });

    // التطبيق يعيد المحاولة حتى يتأكد من الوصول؛ ما وصل من قبل لا يُرسل بريده مرتين.
    var seen = CacheService.getScriptCache();
    if (seen.get(d.id)) return reply({ ok: true, repeated: true });

    var options = { name: 'تطبيق أراضي' };
    if (d.audio) {
      options.attachments = [Utilities.newBlob(Utilities.base64Decode(d.audio), String(d.mime || 'audio/webm').split(';')[0], 'voice-' + d.id + '.' + (d.ext || 'webm'))];
    }
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'أراضي — ' + (d.kind || 'اقتراح') + ' من ' + (d.name || 'مستخدم'), String(d.body || d.text || ''), options);
    seen.put(d.id, '1', 21600);
    return reply({ ok: true });
  } catch (err) {
    return reply({ ok: false, error: String(err) });
  }
}

function doGet() { return reply({ ok: true, app: 'aradi-inbox' }); }

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
