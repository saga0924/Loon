// icbc_capture.js — 工银e生活每日签到专用抓取（改写版）
//
// 原版作者：許諾（Crack22/loon-plugins）。改写原因：原抓取目标
// icbc1.wlphp.com:8444/js/api/index/signIn 已失效，App 现走新接口
// GET https://chp.icbc.com.cn/bmcs/api-bmcs/h5/lotRec/signIn。
//
// 新接口是 GET 请求，没有请求体，签到参数都在 URL 查询串里，鉴权靠
// Cookie（H5 页 fetch 时 credentials: include 自动带上），所以这里
// 保存完整 URL + 请求头，供签到脚本原样重放。
// 只在值变化时保存并通知一次。

(function () {
  function getHeader(headers, name) {
    if (!headers) return "";

    var lower = name.toLowerCase();

    for (var k in headers) {
      if (k.toLowerCase() === lower) return headers[k];
    }

    return "";
  }

  var title = "工银e生活每日签到";

  try {
    if (typeof $argument !== "undefined" && $argument && $argument.title) title = $argument.title;
  } catch (e) {}

  if (!$request || $request.method === "OPTIONS") { $done({}); return; }

  var url = $request.url || "";

  var changed = [];

  function save(key, value) {
    value = (value || "").trim();

    if (!value) return;

    var old = "";

    try { old = $persistentStore.read(key) || ""; } catch (e) {}

    if (old === value) return;

    try { $persistentStore.write(value, key); changed.push(key); } catch (e) {}
  }

  save("chen_url_icbc", url);
  save("chen_header_icbc", JSON.stringify($request.headers || {}));

  // 兼容：万一将来接口改回 POST，把请求体也存下来
  if ($request.body) save("chen_body_icbc", $request.body);

  if (changed.length) {
    try { $notification.post("✅ " + title + " Cookie 获取成功", "", changed.join("、") + " 已保存"); } catch (e) {}
  }

  $done({});
})();
