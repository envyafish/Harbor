const GROUPS = [
  {
    id: "movie",
    label: "电影",
    type: "movie",
    pick: "section",
    charts: [
      { id: "hot", tag: "热门", label: "热门", section: "榜单" },
      { id: "latest", tag: "最新", label: "最新", section: "榜单" },
      { id: "top", tag: "豆瓣高分", label: "高分", section: "榜单" },
      { id: "underrated", tag: "冷门佳片", label: "冷门佳片", section: "榜单" },
      { id: "movie-cn", tag: "华语", label: "华语", section: "地区" },
      { id: "movie-west", tag: "欧美", label: "欧美", section: "地区" },
      { id: "movie-kr", tag: "韩国", label: "韩国", section: "地区" },
      { id: "movie-jp", tag: "日本", label: "日本", section: "地区" },
      { id: "movie-drama", tag: "剧情", label: "剧情", section: "类型" },
      { id: "movie-action", tag: "动作", label: "动作", section: "类型" },
      { id: "movie-romance", tag: "爱情", label: "爱情", section: "类型" },
      { id: "movie-scifi", tag: "科幻", label: "科幻", section: "类型" },
      { id: "movie-suspense", tag: "悬疑", label: "悬疑", section: "类型" },
      { id: "movie-thriller", tag: "惊悚", label: "惊悚", section: "类型" },
      { id: "movie-crime", tag: "犯罪", label: "犯罪", section: "类型" },
      { id: "movie-fantasy", tag: "奇幻", label: "奇幻", section: "类型" },
      { id: "movie-anime", tag: "动画", label: "动画", section: "类型" },
      { id: "movie-warm", tag: "治愈", label: "治愈", section: "类型" },
    ],
  },
  {
    id: "tv",
    label: "剧集",
    type: "tv",
    pick: "section",
    charts: [
      { id: "tv-hot", tag: "热门", label: "热门", section: "榜单" },
      { id: "tv-cn", tag: "国产剧", label: "国产剧", section: "地区" },
      { id: "tv-us", tag: "美剧", label: "美剧", section: "地区" },
      { id: "tv-jp", tag: "日剧", label: "日剧", section: "地区" },
      { id: "tv-kr", tag: "韩剧", label: "韩剧", section: "地区" },
      { id: "tv-uk", tag: "英剧", label: "英剧", section: "地区" },
      { id: "tv-hk", tag: "港剧", label: "港剧", section: "地区" },
    ],
  },
  {
    id: "variety",
    label: "综艺",
    type: "tv",
    charts: [{ id: "variety", tag: "综艺", label: "热门" }],
  },
  {
    id: "anime",
    label: "动画",
    type: "tv",
    charts: [{ id: "anime", tag: "日本动画", label: "热门" }],
  },
  {
    id: "doc",
    label: "纪录片",
    type: "tv",
    charts: [{ id: "doc", tag: "纪录片", label: "热门" }],
  },
];

function selectionOf(ids, nextGroupId) {
  const hinted = GROUPS.find((item) => item.id === nextGroupId);
  const owner = GROUPS.find((item) => item.charts.some((chart) => ids.includes(chart.id)));
  const group = hinted || owner || GROUPS.find((item) => item.id === groupId) || GROUPS[0];
  const charts = [];
  const seen = new Set();
  for (const id of ids) {
    const chart = group.charts.find((item) => item.id === id);
    if (!chart) continue;
    const section = chart.section || "";
    if (seen.has(section)) continue;
    seen.add(section);
    charts.push(chart);
  }
  return { group, charts };
}

const SORTS = [
  { id: "recommend", label: "推荐" },
  { id: "time", label: "最新" },
  { id: "rank", label: "评分" },
];
const VIEWS = ["poster", "thumb", "list"];
const PAGE_SIZE = 20;

let slot = "page";
let groupId = "movie";
let chartIds = ["hot"];
let sortId = "recommend";
let sortOrder = "desc";
let query = "";
let page = 1;
let total = 0;
let hasMore = false;
let viewMode = "poster";
let rows = [];
let status = "idle";
let errorText = "";
let requestGen = 0;

function normalizeTitle(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\(\d{4}\)$/g, "")
    .replace(/[\s:：·・.。,，!！?？'"“”\-—]/g, "");
}

function matchScore(name, wanted) {
  if (!name || !wanted) return 0;
  if (name === wanted) return 3;
  if (name.startsWith(wanted) || wanted.startsWith(name)) return 2;
  if (name.includes(wanted) || wanted.includes(name)) return 1;
  return 0;
}

async function findInLibrary(title, kind) {
  const result = await harbor.call("getItems", {
    searchTerm: title,
    includeItemTypes: kind === "tv" ? "Series" : "Movie",
    recursive: true,
    limit: 8,
  });
  const wanted = normalizeTitle(title);
  const items = result && Array.isArray(result.items) ? result.items : [];
  let best = null;
  let bestScore = 0;
  for (const item of items) {
    const score = Math.max(
      matchScore(normalizeTitle(item.name), wanted),
      matchScore(normalizeTitle(item.originalTitle), wanted),
    );
    if (score > bestScore) {
      best = item;
      bestScore = score;
    }
  }
  return best;
}

async function mapPool(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next;
      next += 1;
      out[index] = await fn(items[index]);
    }
  }
  const workers = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: workers }, () => worker()));
  return out;
}

const covers = new Map();
const backdrops = new Map();
const kinds = new Map();
let saved = { subscribeOrigin: "", subscribeKey: "" };
let configLoaded = false;

function rememberKind(id, kind) {
  if (id && (kind === "movie" || kind === "tv")) kinds.set(id, kind);
}

function safeHttps(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" ? parsed.href : "";
  } catch {
    return "";
  }
}

function publish() {
  harbor.setLibrary({
    groups: GROUPS.map((group) => ({
      id: group.id,
      label: group.label,
      ...(group.pick ? { pick: group.pick } : {}),
      filters: group.charts.map((chart) => ({
        id: chart.id,
        label: chart.label,
        section: chart.section || "",
      })),
    })),
    activeGroupId: groupId,
    activeFilterId: chartIds[chartIds.length - 1] || "",
    activeFilterIds: chartIds,
    sorts: SORTS,
    activeSortId: sortId,
    sortOrder,
    searchable: true,
    query,
    views: VIEWS,
    page,
    pageSize: PAGE_SIZE,
    total,
    hasMore,
    items: rows
      .filter((row) => row.id)
      .map((row) => ({
        id: row.id,
        title: row.title,
        poster: row.cover,
        backdrop: row.backdrop || "",
        libraryItemId: row.libraryId || "",
        open: row.libraryId ? "library" : "plugin",
        rating: row.rating || "",
        year: row.year || 0,
        badge: Number(row.rating) >= 8 ? "高分" : "",
        playable: false,
      })),
    status: status === "idle" ? "loading" : status,
    error: errorText,
  });
}

function posterFromCover(url) {
  const match = String(url || "").match(/\/(p\d+)\./);
  if (match) return "https://img3.doubanio.com/view/photo/s_ratio_poster/public/" + match[1] + ".jpg";
  return safeHttps(url);
}

function rowFromSubject(subject, kind) {
  if (!subject || !subject.id) return null;
  const id = String(subject.id);
  const cover = safeHttps(subject.cover);
  if (cover) covers.set(id, cover);
  rememberKind(id, kind);
  return {
    id,
    title: subject.title || "未命名",
    cover,
    backdrop: backdrops.get(id) || "",
    kind,
    libraryId: "",
    rating: subject.rate ? String(subject.rate) : "",
    year: Number(subject.year) || 0,
  };
}

function rowFromSearch(entry) {
  const target = entry && entry.target;
  if (!target || !target.id) return null;
  const id = String(target.id);
  const cover = posterFromCover(target.cover_url);
  if (cover) covers.set(id, cover);
  const kind = entry.target_type === "movie" ? "movie" : "tv";
  rememberKind(id, kind);
  return {
    id,
    title: target.title || "未命名",
    cover,
    backdrop: backdrops.get(id) || "",
    kind,
    libraryId: "",
    rating:
      target.rating && target.rating.value != null
        ? String(target.rating.value)
        : "",
    year: Number(target.year) || 0,
  };
}

async function landscapeFor(id) {
  try {
    const movie = await readJson(
      "https://m.douban.com/rexxar/api/v2/movie/" + encodeURIComponent(id) + "?ck=&for_mobile=1",
    );
    const trailer = Array.isArray(movie.trailers) ? movie.trailers[0] : null;
    return safeHttps(trailer && trailer.cover_url);
  } catch {
    return "";
  }
}

async function fillBackdrops(gen) {
  const missing = rows.filter((row) => row.id && !backdrops.has(row.id));
  await mapPool(missing, 4, async (row) => {
    if (gen !== requestGen) return;
    const url = await landscapeFor(row.id);
    if (gen !== requestGen) return;
    backdrops.set(row.id, url);
  });
  if (gen !== requestGen) return;
  rows = rows.map((row) => ({ ...row, backdrop: backdrops.get(row.id) || "" }));
  publish();
}

function subjectFromRecommend(item) {
  if (!item || item.id == null) return null;
  const pic = item.pic || {};
  const rating = item.rating || {};
  return {
    id: String(item.id),
    title: item.title,
    cover: pic.normal || pic.large || item.cover || "",
    rate: rating.value != null ? rating.value : item.rate,
    year: item.year,
  };
}

async function loadChart(ids, nextGroupId) {
  const selected = selectionOf(Array.isArray(ids) ? ids : [ids], nextGroupId);
  groupId = selected.group.id;
  const charts = selected.charts;
  chartIds = charts.map((chart) => chart.id);
  const chart = charts[0];
  const gen = ++requestGen;
  status = "loading";
  errorText = "";
  rows = [];
  publish();
  try {
    const start = (page - 1) * PAGE_SIZE;
    const searching = query.length > 0;
    if (searching) {
      const data = await readJson(
        "https://m.douban.com/rexxar/api/v2/search/movie?q=" +
          encodeURIComponent(query) +
          "&start=" +
          start +
          "&count=" +
          PAGE_SIZE,
      );
      const items = Array.isArray(data.items) ? data.items : [];
      total = Number(data.total) || 0;
      rows = items.map(rowFromSearch).filter(Boolean);
      hasMore = start + rows.length < total;
    } else {
      const kind = selected.group.type === "tv" ? "tv" : "movie";
      const tags = charts.map((item) => item.tag);
      const text = tags.length === 1
        ? await harbor.call("httpGet", {
          url:
            "https://movie.douban.com/j/search_subjects?type=" +
            kind +
            "&sort=" +
            encodeURIComponent(sortId) +
            "&page_limit=" +
            PAGE_SIZE +
            "&page_start=" +
            start +
            "&tag=" +
            encodeURIComponent(chart.tag),
        })
        : await harbor.call("httpGet", {
          url:
            "https://m.douban.com/rexxar/api/v2/" +
            kind +
            "/recommend?refresh=0&start=" +
            start +
            "&count=" +
            PAGE_SIZE +
            "&uncollect=false" +
            (tags.length > 0 ? "&tags=" + encodeURIComponent(tags.join(",")) : ""),
          headers: { Referer: "https://movie.douban.com/explore" },
        });
      const data = JSON.parse(text);
      const subjects = Array.isArray(data.subjects)
        ? data.subjects
        : Array.isArray(data.items)
          ? data.items.map(subjectFromRecommend).filter(Boolean)
          : [];
      total = Number(data.total) || 0;
      rows = subjects.map((subject) => rowFromSubject(subject, kind)).filter(Boolean);
      hasMore = total > 0 ? start + rows.length < total : subjects.length === PAGE_SIZE;
    }
    if (sortOrder === "asc") rows.reverse();
    status = "ready";
    publish();
    const matched = await mapPool(rows, 4, async (row) => {
      let library = null;
      try {
        library = await findInLibrary(row.title, row.kind);
      } catch {
        library = null;
      }
      return { ...row, libraryId: library ? library.id : "" };
    });
    if (gen !== requestGen) return;
    rows = matched;
    status = "ready";
  } catch (error) {
    if (gen !== requestGen) return;
    rows = [];
    total = 0;
    hasMore = false;
    status = "error";
    errorText = error instanceof Error ? error.message : String(error);
  }
  if (gen !== requestGen) return;
  publish();
  if (status === "ready" && viewMode === "thumb") await fillBackdrops(gen);
}

async function loadSaved() {
  const stored = await harbor.call("storageGet");
  if (configLoaded) return;
  configLoaded = true;
  if (!stored || typeof stored !== "object") return;
  if (typeof stored.subscribeOrigin === "string") saved.subscribeOrigin = stored.subscribeOrigin;
  if (typeof stored.subscribeKey === "string") saved.subscribeKey = stored.subscribeKey;
}

const configReady = loadSaved();

function publishSettings() {
  harbor.setSettings({
    description:
      "先选电影、剧集、综艺、动画或纪录片，再选里面的榜单。可以搜索、按推荐、最新或评分排序，也能翻页。横图用预告片封面。库里有的打开媒体库详情，没有的再向豆瓣要这一条的简介。",
    notice:
      "订阅地址只填协议、主机和端口，例如 http://192.168.1.10:3001。保存之后，卡片和详情里的「订阅」才会发到这个地址。",
    fields: [
      {
        id: "subscribeOrigin",
        type: "origin",
        label: "订阅地址",
        placeholder: "http://192.168.1.10:3001",
        value: saved.subscribeOrigin,
        description: "MoviePilot 的地址",
      },
      {
        id: "subscribeKey",
        type: "text",
        label: "API Key",
        placeholder: "设置里的 API_TOKEN",
        value: saved.subscribeKey,
        description: "请求头 X-API-KEY",
      },
    ],
  });
}

async function readJson(url) {
  const text = await harbor.call("httpGet", { url });
  return JSON.parse(text);
}

function people(list, fallbackRole, limit) {
  const out = [];
  const source = Array.isArray(list) ? list : [];
  for (const person of source) {
    const name = person && person.name ? String(person.name) : "";
    if (!name) continue;
    const rawRole = person.simple_character || person.character || "";
    const role = String(rawRole).replace(/^饰\s*/, "").trim() || fallbackRole;
    const avatar = person.avatar && (person.avatar.normal || person.avatar.large);
    out.push({ name, role, poster: typeof avatar === "string" ? avatar : "" });
    if (out.length >= limit) break;
  }
  return out;
}

function detailFromAbstract(subject, id) {
  const year = Number(subject.release_year);
  const comment = subject.short_comment && subject.short_comment.content;
  const duration = String(subject.duration || "").replace(/\(.*?\)/g, "").trim();
  return {
    title: String(subject.title || "未命名").replace(/\s+\S+\s*\(\d{4}\)\s*$/, "").replace(/^电影\s*/, ""),
    year: Number.isFinite(year) ? year : undefined,
    overview: comment || "",
    poster: covers.get(id) || "",
    rating: subject.rate || "",
    genres: Array.isArray(subject.types) ? subject.types : [],
    runtime: duration,
    regions: subject.region ? [String(subject.region)] : [],
    credits: people(
      (subject.directors || []).map((name) => ({ name })),
      "导演",
      4,
    ).concat(
      people(
        (subject.actors || []).map((name) => ({ name })),
        "演员",
        16,
      ),
    ),
    url: typeof subject.url === "string" ? subject.url : "",
    playable: false,
  };
}

function photoUrl(url) {
  const safe = safeHttps(url);
  if (!safe) return "";
  return safe.replace(/\/view\/photo\/(?:l|raw|sqxs)\//, "/view/photo/m/");
}

function photosFrom(data) {
  const photos = data && Array.isArray(data.photos) ? data.photos : [];
  return photos.flatMap((photo) => {
    const image = photo && photo.image;
    const raw =
      (image && image.normal && image.normal.url) ||
      (image && image.small && image.small.url) ||
      (image && image.large && image.large.url) ||
      "";
    const url = photoUrl(raw);
    if (!url) return [];
    const caption = photo.description ? String(photo.description).replace(/\s+/g, " ").trim() : "";
    return [{ url, caption: caption.slice(0, 40) }];
  });
}

function pushStill(items, url, caption) {
  const safe = photoUrl(url);
  if (!safe || items.some((item) => item.url === safe)) return;
  const label = caption ? String(caption).replace(/\s+/g, " ").trim().slice(0, 40) : "";
  items.push({ url: safe, caption: label });
}

function stillsFromSubject(subject) {
  const items = [];
  const image = subject && subject.cover && subject.cover.image;
  if (image) {
    pushStill(
      items,
      (image.normal && image.normal.url) ||
        (image.small && image.small.url) ||
        (image.large && image.large.url),
      "剧照",
    );
  }
  const trailers = subject && Array.isArray(subject.trailers) ? subject.trailers : [];
  for (const trailer of trailers) {
    pushStill(items, trailer && trailer.cover_url, trailer && trailer.title);
  }
  return items;
}

function mergePhotos(gallery, seeded) {
  const items = [];
  for (const photo of gallery.concat(seeded)) {
    pushStill(items, photo && photo.url, photo && photo.caption);
    if (items.length === 18) break;
  }
  return items;
}

async function loadPhotos(id, tv) {
  const kinds = tv ? ["tv", "movie"] : ["movie", "tv"];
  const paths = kinds.map(
    (kind) =>
      "https://m.douban.com/rexxar/api/v2/" +
      kind +
      "/" +
      encodeURIComponent(id) +
      "/photos?start=0&count=18",
  );
  for (const url of paths) {
    try {
      const photos = photosFrom(await readJson(url));
      if (photos.length > 0) return photos.slice(0, 18);
    } catch {
      // 这个类型没有相册时再试下一种。
    }
  }
  return [];
}

function episodeListFromSubject(subject) {
  const tv = subject.is_tv === true || subject.type === "tv" || subject.subtype === "tv";
  const count = Number(subject.episodes_count);
  if (!tv || !Number.isFinite(count) || count < 1) return [];
  const total = Math.min(Math.floor(count), 60);
  const subjectId = String(subject.id || "");
  if (!subjectId) return [];
  const list = [];
  for (let index = 1; index <= total; index += 1) {
    list.push({
      id: subjectId + "-e" + index,
      title: "第" + index + "集",
      index,
      playable: false,
    });
  }
  return list;
}

async function loadSubject(id) {
  const urls = [
    "https://m.douban.com/rexxar/api/v2/movie/" + encodeURIComponent(id) + "?ck=&for_mobile=1",
    "https://m.douban.com/rexxar/api/v2/tv/" + encodeURIComponent(id) + "?ck=&for_mobile=1",
  ];
  let lastError = new Error("没有这条详情");
  for (const url of urls) {
    try {
      return await readJson(url);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

harbor.handle("getDetail", async (args) => {
  const id = args && args.id ? String(args.id) : "";
  if (!id) throw new Error("缺少条目");
  try {
    const movie = await loadSubject(id);
    let celebrities = { directors: [], actors: [] };
    try {
      celebrities = await readJson(
        "https://m.douban.com/rexxar/api/v2/movie/" + encodeURIComponent(id) + "/celebrities",
      );
    } catch {
      celebrities = {
        directors: movie.directors || [],
        actors: movie.actors || [],
      };
    }
    const tv = movie.is_tv === true || movie.type === "tv" || movie.subtype === "tv";
    rememberKind(id, tv ? "tv" : "movie");
    const seeded = stillsFromSubject(movie);
    const gallery = await loadPhotos(id, tv);
    const photos = mergePhotos(gallery, seeded);
    const episodeList = episodeListFromSubject(movie);
    const poster =
      (movie.pic && (movie.pic.large || movie.pic.normal)) || covers.get(id) || "";
    const rating = movie.rating && movie.rating.value != null ? String(movie.rating.value) : "";
    const duration = Array.isArray(movie.durations) && movie.durations[0]
      ? String(movie.durations[0]).replace(/\(.*?\)/g, "").trim()
      : "";
    const original = movie.original_title && movie.original_title !== movie.title
      ? movie.original_title
      : "";
    return {
      title: movie.title || "未命名",
      originalTitle: original,
      year: movie.year,
      overview: movie.intro || "",
      poster,
      rating,
      genres: Array.isArray(movie.genres) ? movie.genres : [],
      runtime: duration,
      episodes: movie.episodes_info
        ? String(movie.episodes_info)
        : movie.episodes_count
          ? String(movie.episodes_count) + "集"
          : "",
      episodeList,
      photos,
      regions: Array.isArray(movie.countries) ? movie.countries : [],
      languages: Array.isArray(movie.languages) ? movie.languages : [],
      releaseDate: Array.isArray(movie.pubdate) ? movie.pubdate[0] || "" : "",
      aka: Array.isArray(movie.aka) ? movie.aka : [],
      credits: people(celebrities.directors, "导演", 4).concat(people(celebrities.actors, "演员", 16)),
      url: typeof movie.url === "string" ? movie.url : "",
      playable: false,
    };
  } catch (error) {
    const text = await harbor.call("httpGet", {
      url: "https://movie.douban.com/j/subject_abstract?subject_id=" + encodeURIComponent(id),
    });
    const data = JSON.parse(text);
    if (!data || !data.subject) throw error;
    return detailFromAbstract(data.subject, id);
  }
});

harbor.handle("getPlayInfo", async () => {
  throw new Error("豆瓣没有提供播放地址");
});

harbor.handle("search", async (payload) => {
  const q = payload && typeof payload.query === "string" ? payload.query.trim().slice(0, 80) : "";
  if (q.length < 2) return { items: [] };
  const data = await readJson(
    "https://m.douban.com/rexxar/api/v2/search/movie?q=" +
      encodeURIComponent(q) +
      "&start=0&count=16",
  );
  const items = Array.isArray(data.items) ? data.items : [];
  return {
    items: items.flatMap((entry) => {
      const row = rowFromSearch(entry);
      if (!row) return [];
      return [{
        id: row.id,
        title: row.title,
        poster: row.cover,
        rating: row.rating,
        year: row.year,
        open: "plugin",
        playable: false,
      }];
    }),
  };
});

const QUALITY = {
  all: "",
  bluray_raw: "Blu-?Ray.+VC-?1|Blu-?Ray.+AVC|UHD.+blu-?ray.+HEVC|MiniBD",
  remux: "Remux",
  bluray: "Blu-?Ray",
  uhd: "UHD|UltraHD",
  webdl: "WEB-?DL|WEB-?RIP",
  hdtv: "HDTV",
  h265: "[Hx].?265|HEVC",
  h264: "[Hx].?264|AVC",
};
const RESOLUTION = {
  all: "",
  "4k": "4K|2160p|x2160",
  "1080p": "1080[pi]|x1080",
  "720p": "720[pi]|x720",
};
const EFFECT = {
  all: "",
  dv: "Dolby[\\s.]+Vision|DOVI|[\\s.]+DV[\\s.]+",
  atmos: "Dolby[\\s.]*\\+?Atmos|Atmos",
  hdr: "[\\s.]+HDR[\\s.]+|HDR10|HDR10\\+",
  sdr: "[\\s.]+SDR[\\s.]+",
};

const subscribeForm = {
  description: "按 MoviePilot 的订阅参数提交。剧集使用季号，电影不带季号。",
  notice: "质量、分辨率和特效选「全部」时不额外限制。站点、下载器和保存目录沿用 MoviePilot 的默认订阅配置。",
  fields: [
    { id: "season", type: "slider", label: "季", min: 0, max: 100, step: 1, value: 1 },
    { id: "keyword", type: "text", label: "搜索词", placeholder: "可留空", value: "" },
    { id: "include", type: "text", label: "包含", placeholder: "可留空", value: "" },
    { id: "exclude", type: "text", label: "排除", placeholder: "可留空", value: "" },
    {
      id: "quality",
      type: "select",
      label: "质量",
      value: "all",
      options: [
        { id: "all", label: "全部" },
        { id: "bluray_raw", label: "蓝光原盘" },
        { id: "remux", label: "Remux" },
        { id: "bluray", label: "BluRay" },
        { id: "uhd", label: "UHD" },
        { id: "webdl", label: "WEB-DL" },
        { id: "hdtv", label: "HDTV" },
        { id: "h265", label: "H265" },
        { id: "h264", label: "H264" },
      ],
    },
    {
      id: "resolution",
      type: "select",
      label: "分辨率",
      value: "all",
      options: [
        { id: "all", label: "全部" },
        { id: "4k", label: "4K" },
        { id: "1080p", label: "1080p" },
        { id: "720p", label: "720p" },
      ],
    },
    {
      id: "effect",
      type: "select",
      label: "特效",
      value: "all",
      options: [
        { id: "all", label: "全部" },
        { id: "dv", label: "杜比视界" },
        { id: "atmos", label: "杜比全景声" },
        { id: "hdr", label: "HDR" },
        { id: "sdr", label: "SDR" },
      ],
    },
    { id: "best_version", type: "toggle", label: "洗版", value: false },
  ],
};

harbor.register({
  sidebar: { label: "豆瓣", icon: "clapperboard" },
  page: { title: "豆瓣" },
  search: { title: "豆瓣" },
  settings: { title: "豆瓣" },
  detailActions: [
    { id: "search", label: "在豆瓣搜索" },
    { id: "subscribe", label: "订阅", scope: "plugin", form: subscribeForm },
  ],
  cardMenu: [
    { id: "search", label: "在豆瓣搜索" },
    { id: "subscribe", label: "订阅", scope: "plugin", form: subscribeForm },
  ],
});

harbor.on("detailAction", (payload) => {
  if (payload && payload.actionId === "subscribe") {
    void subscribe(payload);
    return;
  }
  void openDouban(payload);
});
harbor.on("cardMenu", (payload) => {
  if (payload && payload.actionId === "subscribe") {
    void subscribe(payload);
    return;
  }
  void openDouban(payload);
});
harbor.on("filter", (payload) => {
  const id = payload && typeof payload.id === "string" ? payload.id : "";
  const nextGroupId = payload && typeof payload.groupId === "string" ? payload.groupId : groupId;
  const rawIds = payload && Array.isArray(payload.ids)
    ? payload.ids.filter((item) => typeof item === "string")
    : (id ? [id] : []);
  const nextIds = selectionOf(rawIds, nextGroupId).charts.map((chart) => chart.id);
  const nextQuery = payload && typeof payload.query === "string" ? payload.query.trim().slice(0, 80) : "";
  const nextSort = payload && typeof payload.sortId === "string" && SORTS.some((item) => item.id === payload.sortId)
    ? payload.sortId
    : sortId;
  const nextOrder = payload && payload.order === "asc" ? "asc" : "desc";
  const nextPage = payload && typeof payload.page === "number" ? Math.max(1, Math.floor(payload.page)) : 1;
  if (nextIds.join("\n") !== chartIds.join("\n")) {
    query = "";
    sortId = nextSort;
    sortOrder = nextOrder;
    page = 1;
    void loadChart(nextIds, nextGroupId);
    return;
  }
  if (nextQuery === query && nextSort === sortId && nextOrder === sortOrder && nextPage === page && status !== "error") return;
  query = nextQuery;
  sortId = nextSort;
  sortOrder = nextOrder;
  page = nextPage;
  void loadChart(chartIds);
});
harbor.on("view", (payload) => {
  const id = payload && payload.id;
  const next = id === "thumb" || id === "list" ? id : "poster";
  if (next === viewMode) return;
  viewMode = next;
  if (next === "thumb" && status === "ready") void fillBackdrops(requestGen);
});
let homeGen = 0;
const detailBlocks = new Map();

async function publishHome() {
  const gen = ++homeGen;
  try {
    const data = await readJson(
      "https://movie.douban.com/j/search_subjects?type=movie&tag=" +
        encodeURIComponent("热门") +
        "&sort=recommend&page_limit=16&page_start=0",
    );
    if (gen !== homeGen) return;
    const subjects = Array.isArray(data.subjects) ? data.subjects : [];
    harbor.setHome({
      title: "豆瓣热门",
      items: subjects.slice(0, 16).flatMap((subject) => {
        const row = rowFromSubject(subject, "movie");
        if (!row) return [];
        return [{
          id: row.id,
          title: row.title,
          poster: row.cover,
          rating: row.rating,
          year: row.year,
          badge: Number(row.rating) >= 8 ? "高分" : "",
          open: "plugin",
          playable: false,
        }];
      }),
    });
  } catch {
    // 首页这一行失败时保留上一次的内容。
  }
}

async function publishDetail(item) {
  if (!item || typeof item.id !== "string" || !item.name) return;
  if (item.type && item.type !== "Movie" && item.type !== "Series") return;
  const cached = detailBlocks.get(item.id);
  if (cached) {
    harbor.setDetail(cached);
    return;
  }
  const query = [item.name, item.year].filter(Boolean).join(" ");
  try {
    const text = await harbor.call("httpGet", {
      url: "https://movie.douban.com/j/subject_suggest?q=" + encodeURIComponent(query),
    });
    const suggestions = JSON.parse(text);
    const hit = Array.isArray(suggestions)
      ? suggestions.find((entry) => entry && entry.id)
      : null;
    if (!hit) return;
    const movie = await readJson(
      "https://m.douban.com/rexxar/api/v2/movie/" +
        encodeURIComponent(hit.id) +
        "?ck=&for_mobile=1",
    );
    const rating =
      movie.rating && movie.rating.value != null ? String(movie.rating.value) : "";
    const intro = String(movie.intro || "").replace(/\s+/g, " ").trim().slice(0, 180);
    const block = {
      itemId: item.id,
      title: "豆瓣",
      rating,
      text: intro,
      links: [
        {
          label: "在豆瓣打开",
          url: "https://movie.douban.com/subject/" + encodeURIComponent(hit.id) + "/",
        },
      ],
    };
    detailBlocks.set(item.id, block);
    harbor.setDetail(block);
  } catch {
    // 对不上豆瓣条目时不显示这一块。
  }
}

harbor.on("show", (payload) => {
  const next = payload && payload.slot;
  if (next === "settings") {
    void configReady.then(() => publishSettings());
    return;
  }
  if (next === "home") {
    void publishHome();
    return;
  }
  if (status === "idle") void loadChart(chartIds);
  else publish();
});
harbor.on("detail", (payload) => {
  void publishDetail(payload && payload.item);
});

async function openDouban(payload) {
  if (!payload || payload.actionId !== "search" || !payload.item) return;
  const item = payload.item;
  const query = [item.name, item.year].filter(Boolean).join(" ");
  await harbor.call("openUrl", {
    url: `https://search.douban.com/movie/subject_search?search_text=${encodeURIComponent(query)}`,
  });
}

async function kindOf(id) {
  if (kinds.has(id)) return kinds.get(id);
  const subject = await loadSubject(id);
  const tv = subject.is_tv === true || subject.type === "tv" || subject.subtype === "tv";
  const kind = tv ? "tv" : "movie";
  rememberKind(id, kind);
  return kind;
}

function formText(values, id) {
  const value = values && values[id];
  return typeof value === "string" ? value.trim() : "";
}

function subscribeBody(item, id, name, kind, values) {
  const body = {
    name,
    year: item.year ? String(item.year) : "",
    type: kind === "tv" ? "电视剧" : "电影",
    doubanid: id,
    media_source: "douban",
    media_id: id,
    best_version: values && values.best_version === true ? 1 : 0,
  };
  if (kind === "tv") {
    const raw = values && typeof values.season === "number" ? values.season : 1;
    body.season = Math.min(100, Math.max(0, Math.round(raw)));
  }
  const keyword = formText(values, "keyword");
  const include = formText(values, "include");
  const exclude = formText(values, "exclude");
  if (keyword) body.keyword = keyword;
  if (include) body.include = include;
  if (exclude) body.exclude = exclude;
  const quality = QUALITY[formText(values, "quality")] || "";
  const resolution = RESOLUTION[formText(values, "resolution")] || "";
  const effect = EFFECT[formText(values, "effect")] || "";
  if (quality) body.quality = quality;
  if (resolution) body.resolution = resolution;
  if (effect) body.effect = effect;
  return body;
}

function subscribeDone(kind, body) {
  if (kind !== "tv") return body.best_version === 1 ? "已提交洗版订阅" : "已提交订阅";
  const season = "第 " + body.season + " 季";
  return body.best_version === 1 ? "已提交洗版订阅，" + season : "已提交订阅，" + season;
}

async function subscribe(payload) {
  try {
    if (!payload || !payload.item) return;
    const item = payload.item;
    const id = item.id ? String(item.id) : "";
    const name = item.name ? String(item.name).trim() : "";
    if (!id || !name) {
      await harbor.call("notify", { message: "没有可订阅的条目", level: "error" });
      return;
    }
    await configReady;
    const origin = saved.subscribeOrigin.trim().replace(/\/$/, "");
    const key = saved.subscribeKey.trim();
    if (!origin || !key) {
      await harbor.call("notify", {
        message: "先在设置里填写订阅地址和 API Key，并保存",
        level: "error",
      });
      return;
    }
    const kind = await kindOf(id);
    const values = payload.values && typeof payload.values === "object" ? payload.values : {};
    const body = subscribeBody(item, id, name, kind, values);
    const text = await harbor.call("httpPost", {
      url: origin + "/api/v1/subscribe/",
      headers: { "X-API-KEY": key, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    let result = null;
    try {
      result = JSON.parse(text);
    } catch {
      result = null;
    }
    if (!result || result.success === false) {
      const message = result && result.message ? String(result.message) : "订阅没有成功";
      await harbor.call("notify", { message: message.slice(0, 80), level: "error" });
      return;
    }
    const done = subscribeDone(kind, body);
    await harbor.call("notify", { message: done.slice(0, 80), level: "success" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "订阅没有成功";
    await harbor.call("notify", { message: String(message).slice(0, 80), level: "error" });
  }
}

harbor.on("settings", async (payload) => {
  const values = payload && payload.values;
  if (!values) return;
  configLoaded = true;
  saved.subscribeOrigin = typeof values.subscribeOrigin === "string" ? values.subscribeOrigin : "";
  saved.subscribeKey = typeof values.subscribeKey === "string" ? values.subscribeKey : "";
  await harbor.call("storageSet", {
    value: { subscribeOrigin: saved.subscribeOrigin, subscribeKey: saved.subscribeKey },
  });
  publishSettings();
});

void configReady.then(() => publishSettings());
void publishHome();
void loadChart(chartIds);
