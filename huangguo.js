/**
 * 黄果短剧 CatPawOpen Spider (huangguo.js)
 * 适配 CatPawOpen / CatVodOpen 标准规范 v1.0.4
 * 数据源：黄果 AI 短剧 https://huangguoai.com（直接爬站，无需签名）
 * 由 Widget 源 0928.js 转换而来，封面经 Cloudflare Worker 解密
 * 导入方式：在 THLRedLook / 猫爪等支持 CatPawOpen 的播放器中导入本脚本即可
 */

const meta = {
  id: "huangguo",
  title: "黄果短剧",
  name: "黄果短剧",
  version: "1.0.2",
  description: "黄果 AI 短剧源，AI 短剧/漫剧/换脸/魔改，免费高清在线观看",
  author: "社区开发者",
  type: "video",
  icon: "",
  features: ["search", "categories", "recommendations", "seriesSeasons"]
};

const HUANGGUO_SITE = "https://huangguoai.com";
const HUANGGUO_COVER_WORKER_URL = "https://huangguo.cf-243.workers.dev/";
const HUANGGUO_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const HUANGGUO_FALLBACK_COVER = HUANGGUO_SITE + "/favicon.ico";
const MAX_EPISODES = 300;

const SECTION_URLS = {
  recommend: HUANGGUO_SITE + "/recommend",
  newest: HUANGGUO_SITE + "/newest",
  aiDuanju: HUANGGUO_SITE + "/ai-duanju/",
  aiManju: HUANGGUO_SITE + "/ai-manju/",
  aiHuanlian: HUANGGUO_SITE + "/ai-huanlian/",
  aiMogai: HUANGGUO_SITE + "/ai-mogai/"
};

const HUANGGUO_RANKING_URLS = {
  hot: HUANGGUO_SITE + "/ranks/hot/",
  recommend: HUANGGUO_SITE + "/ranks/recommend/",
  potential: HUANGGUO_SITE + "/ranks/potential/"
};

const TOPIC_VALUES = [
  "hot-aiduanju",
  "luanlun-aiduanju",
  "paranormal-aiduanju",
  "oumei-duanju",
  "magic-drama",
  "mingxing-huanlian"
];

/* ================= 文本 / URL 工具 ================= */

function cleanText(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .replace(/\s*[-|_]\s*(黄果短剧|黄果AI|黄果影视).*$/i, "")
    .trim();
}

function decodeBasicEntities(value) {
  return String(value || "")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

function stripBasicTags(value) {
  return decodeBasicEntities(String(value || "").replace(/<script\b[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
}

function stripTagLabel(value) {
  return stripBasicTags(String(value || "").replace(/<span\b[^>]*class=["'][^"']*\bsr-only\b[^"']*["'][^>]*>[\s\S]*?<\/span>/gi, " "));
}

function absoluteUrl(value, baseUrl) {
  const url = String(value || "").trim();
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  if (/^\/\//.test(url)) return "https:" + url;
  // THLRedLook 用 QuickJS 内核，没有 URL 构造器，这里用纯字符串拼接解析相对地址
  const base = String(baseUrl || HUANGGUO_SITE + "/");
  const m = base.match(/^(https?:\/\/[^/?#]+)(\/[^?#]*)?/i);
  if (!m) return url;
  const origin = m[1];
  if (url.charAt(0) === "/") return origin + url;
  const dir = (m[2] || "/").replace(/[^/]*$/, "");
  return origin + dir + url;
}

function coverUrl(value) {
  const source = String(value || "").trim();
  if (!source || !HUANGGUO_COVER_WORKER_URL || /^data:|^blob:/i.test(source) || source.indexOf(HUANGGUO_COVER_WORKER_URL) === 0) return source;
  return HUANGGUO_COVER_WORKER_URL + (HUANGGUO_COVER_WORKER_URL.indexOf("?") >= 0 ? "&" : "?") + "url=" + encodeURIComponent(source);
}

function requestHeaders(referer) {
  return {
    "User-Agent": HUANGGUO_UA,
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.7",
    "Referer": referer || HUANGGUO_SITE + "/"
  };
}

async function fetchPage(url, params) {
  const headers = requestHeaders((params && params.referer) || HUANGGUO_SITE + "/");
  const requestUrl = String(url || "").replace(/^https?:\/\/[^/]+/i, HUANGGUO_SITE);
  try {
    const response = await fetch(requestUrl, { method: "GET", headers: headers, cache: "no-store" });
    if (response && response.ok) {
      return { ok: true, data: await response.text() };
    }
  } catch (error) {}
  return { ok: false, data: "" };
}

function pageNumber(params) {
  const page = parseInt(params && params.page, 10);
  return Number.isFinite(page) && page > 0 ? page : 1;
}

function sortChannel(params) {
  const value = String(params && params.channel || "latest");
  return ["latest", "hot", "original", "random"].indexOf(value) >= 0 ? value : "latest";
}

function withPage(url, page, channel) {
  if (url.indexOf("?") < 0) {
    const basePath = url.replace(/^https?:\/\/[^/]+/i, "").replace(/\/+$/, "") + "/";
    const pagePath = page && page > 1 ? basePath + page + "/" : basePath;
    return HUANGGUO_SITE + pagePath + (channel ? "?sort=" + channel : "");
  }
  const separator = url.indexOf("?") >= 0 ? "&" : "?";
  const pagePart = page && page > 1 ? "page=" + page : "page=1";
  return url + separator + pagePart + (channel ? "&sort=" + channel : "");
}

/* ================= 列表解析 ================= */

function extractVisibleCardRegion(html, channel) {
  let source = String(html || "");
  const selectedChannel = ["latest", "hot", "original", "random"].indexOf(String(channel || "latest")) >= 0 ? String(channel || "latest") : "latest";
  if (selectedChannel === "latest") source = source.replace(/<template\b[\s\S]*?<\/template>/gi, "");

  const aliases = {
    latest: ["latest", "newest", "recent"],
    hot: ["hot", "popular", "trending", "top"],
    original: ["original", "exclusive"],
    random: ["random", "recommend", "recommended"]
  }[selectedChannel];
  const grids = [];
  const gridRe = /<div\b[^>]*class=["'][^"']*\bhg-card-grid\b[^"']*["'][^>]*>/gi;
  let gridMatch;
  while ((gridMatch = gridRe.exec(source))) grids.push({ index: gridMatch.index, tag: gridMatch[0] });
  let activeGrid = null;
  for (const grid of grids) {
    const tag = grid.tag.toLowerCase();
    if (selectedChannel === "latest" && /\bis-active\b/i.test(tag)) {
      activeGrid = grid;
      break;
    }
    if (aliases.some(alias => new RegExp("(?:data-channel-panel|data-channel|data-sort|data-tab|id)=[\\\"'][^\\\"']*" + alias + "[^\\\"']*[\\\"']", "i").test(tag))) {
      activeGrid = grid;
      break;
    }
  }
  if (!activeGrid && selectedChannel !== "latest") {
    const fallbackIndex = { hot: 1, original: 2, random: 3 }[selectedChannel];
    if (fallbackIndex !== undefined && grids[fallbackIndex]) activeGrid = grids[fallbackIndex];
  }
  if (activeGrid) {
    const start = activeGrid.index;
    const tail = source.slice(start);
    const endMatch = tail.match(/<div\b[^>]*class=["'][^"']*\bhg-channel-pager\b[^"']*["'][^>]*>/i);
    return endMatch ? tail.slice(0, endMatch.index) : tail;
  }

  const firstGrid = source.match(/<div\b[^>]*class=["'][^"']*\bhg-card-grid\b[^"']*["'][^>]*>/i);
  if (firstGrid) {
    const start = firstGrid.index;
    const tail = source.slice(start);
    const nextGrid = tail.slice(1).search(/<div\b[^>]*class=["'][^"']*\bhg-card-grid\b/i);
    return nextGrid >= 0 ? tail.slice(0, nextGrid + 1) : tail;
  }

  return source;
}

function parseCards(html, pageUrl, channel) {
  const source = extractVisibleCardRegion(String(html || ""), channel);
  const items = [];
  const seen = {};
  const cardRe = /<div\b[^>]*class=["'][^"']*\bhg-drama-card\b[^"']*["'][^>]*>/gi;
  const starts = [];
  let match;
  while ((match = cardRe.exec(source))) starts.push(match.index);

  const attr = (text, name) => {
    const re = new RegExp("\\b" + name + "\\s*=\\s*[\\\"']([^\\\"']*)", "i");
    const hit = String(text || "").match(re);
    return hit ? decodeBasicEntities(hit[1]) : "";
  };
  const fragment = (block, selector) => {
    const re = new RegExp("<[^>]*class=[\\\"'][^\\\"']*" + selector + "[^\\\"']*[\\\"'][^>]*>([\\s\\S]*?)<\\/", "i");
    const hit = String(block || "").match(re);
    return hit ? stripBasicTags(hit[1]) : "";
  };
  const image = block => {
    const hit = String(block || "").match(/<img\b[^>]*>/i);
    if (!hit) return HUANGGUO_FALLBACK_COVER;
    const value = attr(hit[0], "data-src") || attr(hit[0], "data-lazy-src") || attr(hit[0], "src");
    return value && !/^blob:|^data:/i.test(value) ? coverUrl(absoluteUrl(value, pageUrl)) : HUANGGUO_FALLBACK_COVER;
  };

  for (let index = 0; index < starts.length; index++) {
    const block = source.slice(starts[index], starts[index + 1] || source.length);
    const hrefMatch = block.match(/href=["'](?:https?:\/\/huangguoai\.com)?\/(?:detail|video)\/(\d+)\/?["']/i);
    if (!hrefMatch) continue;
    const id = hrefMatch[1];
    if (seen[id]) continue;
    const imageTag = block.match(/<img\b[^>]*>/i);
    const title = cleanText(attr(block, "data-track-title") || fragment(block, "hg-drama-card__title") || attr(imageTag ? imageTag[0] : "", "alt"));
    if (!title) continue;
    const scoreText = fragment(block, "hg-drama-card__score");
    const episodeText = fragment(block, "hg-drama-card__episode");
    const description = fragment(block, "hg-drama-card__desc");
    const tags = [];
    const tagRe = /<a\b[^>]*class=["'][^"']*hg-tag[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi;
    let tagMatch;
    while ((tagMatch = tagRe.exec(block))) tags.push(stripTagLabel(tagMatch[1]));
    const posterPath = image(block);
    seen[id] = true;
    items.push({
      vod_id: String(id),
      vod_name: title,
      vod_pic: posterPath,
      vod_remarks: episodeText || (scoreText ? scoreText + "分" : ""),
      vod_content: description || (episodeText ? "集数: " + episodeText : title),
      vod_tag: tags.join(","),
      vod_year: ""
    });
  }

  return items;
}

function rankAttribute(tag, name) {
  const match = String(tag || "").match(new RegExp("\\b" + name + "=[\\\"']([^\\\"']*)", "i"));
  return match ? decodeBasicEntities(match[1]) : "";
}

function rankText(block, className) {
  const match = String(block || "").match(new RegExp("<[^>]*class=[\\\"'][^\\\"']*" + className + "[^\\\"']*[\\\"'][^>]*>([\\s\\S]*?)</", "i"));
  return match ? stripBasicTags(match[1]) : "";
}

function rankTags(block) {
  const tags = [];
  const tagRe = /<a\b[^>]*href=["'][^"']*\/tag\/[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match;
  while ((match = tagRe.exec(String(block || "")))) {
    const tag = stripTagLabel(match[1]);
    if (tag && tags.indexOf(tag) < 0) tags.push(tag);
  }
  return tags;
}

function rankImage(block, pageUrl) {
  const source = String(block || "");
  const candidates = [];
  const preferredRe = /\b(?:data-src|data-lazy-src|data-original|data-image|data-cover|data-poster|data-thumb|content)=["']([^"']+)["']/gi;
  let match;
  while ((match = preferredRe.exec(source))) candidates.push(match[1]);
  const srcRe = /\bsrc=["']([^"']+)["']/gi;
  while ((match = srcRe.exec(source))) candidates.push(match[1]);
  const urlRe = /url\(\s*["']?([^"')\s]+)["']?\s*\)/gi;
  while ((match = urlRe.exec(source))) candidates.push(match[1]);
  const directRe = /https?:\/\/[^\s"'<>]+\.(?:jpg|jpeg|png|webp|gif)(?:\?[^\s"'<>]*)?/ig;
  while ((match = directRe.exec(source))) candidates.push(match[0]);
  for (const candidate of candidates) {
    const value = absoluteUrl(decodeBasicEntities(candidate), pageUrl);
    if (value && !/^blob:|^data:/i.test(value)) return coverUrl(value);
  }
  return "";
}

function parseRankingCards(html, pageUrl) {
  const source = String(html || "");
  const matches = [];
  const itemRe = /<div\b[^>]*class=["'][^"']*\bhg-rank-item\b[^"']*["'][^>]*\bdata-rank-item\b[^>]*>/gi;
  let match;
  while ((match = itemRe.exec(source))) matches.push({ index: match.index, tag: match[0] });

  const items = [];
  const seen = {};
  for (let index = 0; index < matches.length; index++) {
    const start = matches[index].index;
    const end = matches[index + 1] ? matches[index + 1].index : source.length;
    const block = source.slice(start, end);
    const id = rankAttribute(matches[index].tag, "data-track-id");
    const title = cleanText(rankAttribute(matches[index].tag, "data-track-title"));
    if (!id || !title || seen[id]) continue;
    seen[id] = true;
    const synopsis = rankText(block, "hg-rank-item__desc");
    const ratingMatch = block.match(/(?:^|[^\d])([0-9]+(?:\.[0-9]+)?)\s*分(?:[^\d]|$)/i);
    const rating = ratingMatch ? parseFloat(ratingMatch[1]) : undefined;
    const tags = rankTags(block);
    const poster = rankImage(block, pageUrl) || HUANGGUO_FALLBACK_COVER;
    items.push({
      vod_id: String(id),
      vod_name: title,
      vod_pic: poster,
      vod_remarks: rating ? rating + "分" : "",
      vod_content: synopsis || title,
      vod_tag: tags.join(","),
      vod_year: ""
    });
  }
  return items;
}

async function loadList(url, params, enableChannel) {
  try {
    const channel = enableChannel ? sortChannel(params) : "";
    const response = await fetchPage(withPage(url, pageNumber(params), channel), params);
    if (!response || !response.ok) return [];
    return parseCards(response.data, url, channel);
  } catch (error) {
    return [];
  }
}

async function loadRecommend(params) { return await loadList(SECTION_URLS.recommend, params); }
async function loadNewest(params) { return await loadList(SECTION_URLS.newest, params); }
async function loadAiDuanju(params) { return await loadList(SECTION_URLS.aiDuanju, params, true); }
async function loadAiManju(params) { return await loadList(SECTION_URLS.aiManju, params, true); }
async function loadAiHuanlian(params) { return await loadList(SECTION_URLS.aiHuanlian, params, true); }
async function loadAiMogai(params) { return await loadList(SECTION_URLS.aiMogai, params, true); }

async function loadTopics(params) {
  const key = String((params && params.topic) || "hot-aiduanju");
  const topic = TOPIC_VALUES.indexOf(key) >= 0 ? key : "hot-aiduanju";
  return await loadList(HUANGGUO_SITE + "/topics/" + topic + "/", params);
}

async function loadRanking(params) {
  const key = String((params && params.ranking) || "hot");
  const url = HUANGGUO_RANKING_URLS[key] || HUANGGUO_RANKING_URLS.hot;
  try {
    const response = await fetchPage(withPage(url, pageNumber(params)), params);
    if (!response || !response.ok) return [];
    return parseRankingCards(response.data, url);
  } catch (error) {
    return [];
  }
}

async function searchVideos(params) {
  const keyword = String((params && params.keyword) || "").trim();
  if (!keyword) return [];
  const page = pageNumber(params);
  const urls = [
    HUANGGUO_SITE + "/search/?keyword=" + encodeURIComponent(keyword),
    HUANGGUO_SITE + "/search/video/" + encodeURIComponent(keyword) + "/"
  ];
  for (const url of urls) {
    const result = await loadList(url, { page: page, referer: HUANGGUO_SITE + "/" });
    if (result.length) return result;
  }
  return [];
}

/* ================= 详情 / 播放解析 ================= */

function normalizeVideoUrl(value, pageUrl) {
  const url = absoluteUrl(value, pageUrl).replace(/&amp;/g, "&");
  if (!url || /^blob:/i.test(url) || /^javascript:/i.test(url)) return "";
  return url;
}

function mediaUrlFromText(text, pageUrl) {
  const source = String(text || "").replace(/\\\//g, "/").replace(/&amp;/g, "&");
  const patterns = [
    /https?:[^\s"'<>]+?\.m3u8(?:\?[^\s"'<>]*)?/ig,
    /https?:[^\s"'<>]+?\.mp4(?:\?[^\s"'<>]*)?/ig
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(source);
    if (match) {
      const candidate = normalizeVideoUrl(match[0], pageUrl);
      if (candidate) return candidate;
    }
  }
  return "";
}

function episodeNumber(text, fallback) {
  const value = String(text || "");
  const match = value.match(/(?:第\s*)?(\d{1,4})(?:\s*(?:集|话|期|章|集数))?/i);
  return match ? parseInt(match[1], 10) : fallback;
}

function parseEpisodes(detailHtml, detailUrl, detailId) {
  const groups = {};
  const add = (seasonName, title, href) => {
    const link = normalizeVideoUrl(href, detailUrl) || detailUrl;
    const name = String(seasonName || "第 1 季").trim() || "第 1 季";
    if (!groups[name]) groups[name] = [];
    const duplicate = groups[name].some(item => item.link === link && item.title === title);
    if (duplicate) return;
    groups[name].push({
      title: title || "第 " + (groups[name].length + 1) + " 集",
      episodeNumber: episodeNumber(title, groups[name].length + 1),
      link: link
    });
  };
  const source = String(detailHtml || "");
  // 主规则：按 hg-web-play__ep 选集按钮抓，data-ep-id 和 href 的属性顺序不限。
  // 旧版要求 href 在 data-ep-id 之前，站方改版后顺序反了，正则一个都抓不到，
  // 兜底又把相关推荐的其他剧也扫进来，全都标成第 1 集。
  const tagRe = /<a\b[^>]*class=["'][^"']*\bhg-web-play__ep\b[^"']*["'][^>]*>/gi;
  let tagMatch;
  while ((tagMatch = tagRe.exec(source))) {
    const tag = tagMatch[0];
    const hrefMatch = tag.match(/href=["']([^"']+)["']/i);
    if (!hrefMatch) continue;
    const idMatch = tag.match(/data-ep-id=["'](\d+)["']/i);
    const epMatch = hrefMatch[1].match(/\/ep-(\d+)\/?/i);
    const number = idMatch ? parseInt(idMatch[1], 10) : (epMatch ? parseInt(epMatch[1], 10) : 1);
    add("第 1 季", "第 " + (number || 1) + " 集", hrefMatch[1]);
  }
  if (!Object.keys(groups).length && detailId) {
    // 兜底：只认本剧自己的 /video/<id>/(ep-N/)? 链接，不扫相关推荐
    const fallbackRe = new RegExp("href=[\"'](?:https?://huangguoai\\.com)?/video/" + detailId + "/(?:ep-(\\d+)/?)?[\"']", "gi");
    let match;
    let index = 0;
    while ((match = fallbackRe.exec(source))) {
      const number = parseInt(match[1] || "0", 10) || (++index);
      add("第 1 季", "第 " + number + " 集", match[0].match(/["']([^"']+)["']/)[1]);
    }
  }
  const seasons = Object.keys(groups).map(name => ({ title: name, name: name, episodes: groups[name].sort((a, b) => a.episodeNumber - b.episodeNumber) }));
  return seasons.filter(season => season.episodes.length);
}

function parseDetailMeta(html, pageUrl) {
  const source = String(html || "");
  const meta = (name) => {
    const re = new RegExp("<meta\\b[^>]*(?:property|name)=[\\\"']" + name + "[\\\"'][^>]*content=[\\\"']([^\\\"']*)", "i");
    const reverse = new RegExp("<meta\\b[^>]*content=[\\\"']([^\\\"']*)[\\\"'][^>]*(?:property|name)=[\\\"']" + name + "[\\\"']", "i");
    const hit = source.match(re) || source.match(reverse);
    return hit ? decodeBasicEntities(hit[1]) : "";
  };
  const title = cleanText(meta("og:title") || stripBasicTags((source.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || "") || stripBasicTags((source.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || ""));
  const description = parseSynopsis(source) || meta("og:description") || meta("description");
  const posterValue = meta("og:image");
  const media = mediaUrlFromText(source, pageUrl);
  return {
    title: title || "黄果短剧",
    description: description,
    poster: coverUrl(normalizeVideoUrl(posterValue, pageUrl)) || HUANGGUO_FALLBACK_COVER,
    media: media
  };
}

function parseSynopsis(html) {
  const source = String(html || "");
  const heading = source.match(/<h[1-6]\b[^>]*>[^<]*剧情简介[^<]*<\/h[1-6]>/i);
  if (!heading) return "";
  const tail = source.slice(heading.index + heading[0].length);
  const nextHeading = tail.search(/<h[1-6]\b[^>]*>/i);
  const section = tail.slice(0, nextHeading >= 0 ? nextHeading : 5000);
  const preferred = section.match(/<(?:p|div)\b[^>]*(?:class=["'][^"']*\b(?:desc|description)\b[^"']*["']|data-desc(?:=["'][^"']*["'])?)[^>]*>([\s\S]*?)<\/(?:p|div)>/i);
  if (preferred) return stripBasicTags(preferred[1]);
  const fallback = section.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i) || section.match(/<div\b[^>]*>([\s\S]*?)<\/div>/i);
  return fallback ? stripBasicTags(fallback[1]) : "";
}

function extractVideoInitialData(html) {
  const match = String(html || "").match(/<script\b[^>]*id=["']videoInitialData["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!match) return null;
  const raw = String(match[1] || "").trim();
  const variants = [raw, raw.replace(/\\u0026/g, "&"), decodeBasicEntities(raw)];
  for (const value of variants) {
    try {
      return JSON.parse(value);
    } catch (error) {
      continue;
    }
  }
  return null;
}

/* 播放取址：站内播放器走 /api/videos/:id/episodes/:ep/playback（POST），
 * 或共享地址 GET /m3m/play/:id/:bucket.json（由 /m3m/off 决定当前方法）。
 * 静态页里的 videoSrc 是空的，真正的 m3u8 必须调这个接口拿。 */
async function fetchPlaybackPayload(id, ep) {
  const nowMs = Date.now();
  const bucket30 = Math.floor(nowMs / 1800000);
  // 先试共享 GET 地址（无凭据）
  try {
    const sharedUrl = HUANGGUO_SITE + "/m3m/play/" + id + "/" + bucket30 + ".json?kind=episode&ep=" + ep;
    const resp = await fetch(sharedUrl, { method: "GET", headers: requestHeaders(HUANGGUO_SITE + "/"), cache: "no-store" });
    if (resp && resp.ok) {
      const json = await resp.json().catch(() => null);
      if (json && json.status === 1 && json.data && json.data.streams && json.data.streams.main) {
        const ts = Number(json.data.timestamp) || 0;
        if (!ts || ts * 1000 > nowMs + 60000) return json.data;
      }
    }
  } catch (error) {}
  // 再试 POST 取址
  try {
    const apiUrl = HUANGGUO_SITE + "/api/videos/" + id + "/episodes/" + ep + "/playback";
    const resp = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "User-Agent": HUANGGUO_UA,
        "Accept": "application/json",
        "Content-Type": "application/json",
        "Referer": HUANGGUO_SITE + "/video/" + id + "/"
      },
      body: "{}",
      cache: "no-store"
    });
    if (resp && resp.ok) {
      const json = await resp.json().catch(() => null);
      if (json && json.status === 1 && json.data && json.data.streams && json.data.streams.main) {
        return json.data;
      }
    }
  } catch (error) {}
  return null;
}

function parseVideoPageTarget(target) {
  const m = String(target || "").match(/\/video\/(\d+)(?:\/ep-(\d+))?\/?/i);
  if (!m) return null;
  return { id: m[1], ep: m[2] ? parseInt(m[2], 10) : 1 };
}

async function resolveVideoPage(videoPageUrl) {
  const target = parseVideoPageTarget(videoPageUrl);
  if (!target) return { videoUrl: "", cdn: null };
  const payload = await fetchPlaybackPayload(target.id, target.ep);
  if (!payload || !payload.streams || !payload.streams.main) return { videoUrl: "", cdn: null };
  return { videoUrl: payload.streams.main, cdn: payload.cdn || null };
}

function videoPageUrlFor(detailId, episode) {
  const suffix = episode === 1 ? "" : "ep-" + episode + "/";
  return HUANGGUO_SITE + "/video/" + detailId + "/" + suffix;
}

async function loadDetailData(id) {
  const cleanId = String(id || "").trim().match(/\d+/) ? String(id).trim().match(/\d+/)[0] : String(id || "").trim();
  // 站方改版：/detail/<id>/ 现 301 跳到 /video/<id>/，选集按钮也在视频页上，
  // 所以先抓视频页，拿不到标题或集数时再试旧详情页
  const videoUrl = HUANGGUO_SITE + "/video/" + cleanId + "/";
  const detailUrl = HUANGGUO_SITE + "/detail/" + cleanId + "/";
  try {
    let response = await fetchPage(videoUrl, { referer: HUANGGUO_SITE + "/" });
    let html = String((response && response.data) || "");
    let meta = parseDetailMeta(html, videoUrl);
    let seasons = parseEpisodes(html, videoUrl, cleanId);
    if ((!meta.title || meta.title === "黄果短剧") && !seasons.length) {
      const fallback = await fetchPage(detailUrl, { referer: HUANGGUO_SITE + "/" });
      const fbHtml = String((fallback && fallback.data) || "");
      if (fbHtml) {
        const fbMeta = parseDetailMeta(fbHtml, detailUrl);
        const fbSeasons = parseEpisodes(fbHtml, detailUrl, cleanId);
        if (fbSeasons.length || (fbMeta.title && fbMeta.title !== "黄果短剧")) {
          html = fbHtml;
          meta = fbMeta;
          seasons = fbSeasons;
        }
      }
    }
    const allEpisodes = seasons.reduce((items, season) => items.concat(season.episodes), []);
    const epUrls = [];
    for (let i = 0; i < allEpisodes.length && i < MAX_EPISODES; i++) {
      const ep = allEpisodes[i];
      const epNum = ep.episodeNumber || (i + 1);
      epUrls.push("第" + epNum + "集$" + videoPageUrlFor(cleanId, epNum));
    }
    if (epUrls.length === 0 && meta.media) {
      epUrls.push("第1集$" + meta.media);
    }
    return {
      vod_id: String(cleanId),
      vod_name: meta.title,
      vod_pic: meta.poster,
      vod_content: meta.description || meta.title,
      vod_remarks: epUrls.length ? ("全" + epUrls.length + "集") : "",
      vod_play_from: "黄果",
      vod_play_url: epUrls.join("#"),
      vod_tag: "",
      vod_year: ""
    };
  } catch (error) {
    return {
      vod_id: String(cleanId),
      vod_name: "黄果短剧",
      vod_pic: HUANGGUO_FALLBACK_COVER,
      vod_content: "详情页请求失败，请稍后重试",
      vod_remarks: "",
      vod_play_from: "",
      vod_play_url: "",
      vod_tag: "",
      vod_year: ""
    };
  }
}

/* ================= CatPawOpen 入口 ================= */

async function init(ext) {
  return true;
}

async function home(filter) {
  return {
    class: [
      { type_id: "recommend", type_name: "热门推荐" },
      { type_id: "newest", type_name: "最近上新" },
      { type_id: "ai-duanju", type_name: "AI成人短剧" },
      { type_id: "ai-manju", type_name: "AI成人漫剧" },
      { type_id: "ai-huanlian", type_name: "AI换脸" },
      { type_id: "ai-mogai", type_name: "AI魔改" },
      { type_id: "topics", type_name: "专题" },
      { type_id: "ranking", type_name: "排行榜" }
    ],
    filters: {}
  };
}

function parseExtend(extend) {
  if (!extend) return {};
  if (typeof extend === "object") return extend;
  try {
    const parsed = JSON.parse(String(extend));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (error) {
    return {};
  }
}

async function category(tid, pg, filter, extend) {
  pg = pg || 1;
  const ext = parseExtend(extend);
  const params = { page: String(pg) };
  if (ext.channel) params.channel = ext.channel;
  if (ext.topic) params.topic = ext.topic;
  if (ext.ranking) params.ranking = ext.ranking;

  let items = [];
  const route = String(tid || "recommend");
  try {
    if (route === "recommend") items = await loadRecommend(params);
    else if (route === "newest") items = await loadNewest(params);
    else if (route === "ai-duanju") items = await loadAiDuanju(params);
    else if (route === "ai-manju") items = await loadAiManju(params);
    else if (route === "ai-huanlian") items = await loadAiHuanlian(params);
    else if (route === "ai-mogai") items = await loadAiMogai(params);
    else if (route === "topics") items = await loadTopics(params);
    else if (route === "ranking") items = await loadRanking(params);
    else items = await loadRecommend(params);
  } catch (error) {
    items = [];
  }

  return {
    page: pg,
    pagecount: items.length > 0 ? 99 : 1,
    limit: 40,
    total: items.length,
    list: items
  };
}

async function search(keyword, quick, pg) {
  const wd = String(keyword || "").trim();
  if (!wd) return { list: [], page: pg || 1, pagecount: 1 };
  const items = await searchVideos({ keyword: wd, page: String(pg || 1) });
  return {
    list: items,
    page: pg || 1,
    pagecount: items.length > 0 ? 99 : 1
  };
}

async function detail(id) {
  const data = await loadDetailData(id);
  if (!data.vod_name && !data.vod_play_url) return { list: [] };
  return { list: [data] };
}

async function play(flag, id, flags) {
  const target = String(id || "").trim();
  if (!target) return { parse: 0, url: "", header: {}, error: "MISSING_EPISODE" };
  if (/^https?:\/\/.+\.(?:m3u8|mp4)(?:[?#]|$)/i.test(target)) {
    return { parse: 0, url: target, header: requestHeaders(target) };
  }
  if (/huangguoai\.com\/video\/\d+/i.test(target)) {
    const resolved = await resolveVideoPage(target);
    if (resolved.videoUrl) {
      const header = requestHeaders(target);
      const cdn = resolved.cdn || {};
      if (cdn.authKey && cdn.authValue) header[cdn.authKey] = cdn.authValue;
      if (cdn.app) header["x-cdn-app"] = cdn.app;
      return { parse: 0, url: resolved.videoUrl, header: header };
    }
    return { parse: 0, url: "", header: {}, error: "NO_VIDEO_URL" };
  }
  return { parse: 0, url: "", header: {}, error: "MISSING_EPISODE" };
}

var spider = {
  meta: meta,
  init: init,
  home: home,
  category: category,
  search: search,
  detail: detail,
  play: play
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = spider;
}
