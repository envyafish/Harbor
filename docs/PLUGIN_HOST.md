# Harbor 插件开发

Harbor 可以安装本地前端插件。插件是一个文件夹，里面有一份清单和一个 JavaScript 文件。Harbor 用自己的界面画出列表、详情、首页和设置。插件脚本不直接改 Harbor 的页面，只通过下面的 `harbor` 接口收发数据。

这份文档是插件能用的全部接口。没有写在这里的能力都不存在。界面上的文案用中文。

## 插件做不到的事

- 拿不到 Emby 的 token，也拿不到许可证。
- 不能删除媒体，不能踢掉正在播放的会话，不能改服务器上的用户。
- 不能加 Harbor 没有提供的系统命令。
- 不能控制播放器内核、弹幕、HDR 和快捷键。播放只是把一个 https 地址交给 Harbor 现有的播放器。
- 播放地址可以是 http 或 https。不支持 RTMP。
- Harbor 不会根据 `.m3u8` 或协议判断直播。只有 `getPlayInfo` 返回的 `live` 严格等于 `true` 才是直播。

## 安装

插件是 Harbor Pro 专属功能。没有 Pro 时，侧栏不显示「插件」，已安装的插件也不会运行。

在侧栏「其他」里打开「插件」。可以「从文件夹安装」，选中插件文件夹；也可以「从链接安装」，填写一个 http 或 https 地址。链接指向 zip 或 tar.gz，压缩包不能超过 2 MB。清单和入口脚本可以放在压缩包根目录，也可以只放在一个子目录里。Harbor 下载后自动解压并安装。插件默认关闭，点开卡片后再开启。

从文件夹安装时 Harbor 记住这个文件夹。清单里的版本号比已安装的更高时，卡片上会标「可更新」。点开卡片可以更新。从链接安装不会对照远端版本，卡片上没有这个提示；想换成链接里的内容时，再用同一个链接安装一次。两种方式都会留下开关、插件自己保存的数据和本地收藏。配置也在这张卡片的弹窗里。只改了脚本、版本号没有升高时，文件夹安装不会提示，这时用同一个文件夹再安装一次。移除插件会删掉它保存的数据，也会清掉它在这台电脑上的本地收藏，并忘掉这个文件夹或链接。

## 文件夹

```text
my-plugin/
  manifest.json
  index.js
```

`manifest.json`：

```json
{
  "id": "shelf",
  "name": "片单",
  "version": "1.0.0",
  "entry": "index.js",
  "description": "一句话说明",
  "httpAllow": ["api.example.com"],
  "permissions": ["ui.page", "http.get"]
}
```

| 字段 | 规则 |
| --- | --- |
| `id` | 2–64 个字符。用 `.` 分段。每段 1–40 个字符，小写字母开头，只含小写字母、数字和 `-`，不能以 `-` 结尾 |
| `name` | 必填，最多 40 字，不能有控制字符 |
| `description` | 可空，最多 200 字 |
| `version` | `x.y.z`，三段都是数字，例如 `1.0.0` |
| `entry` | 相对路径，默认 `index.js`，必须以 `.js` 结尾，最长 80。不能是绝对路径，也不能以 `.` 开头 |
| `permissions` | 至少一项，只能用下面「权限」表里的名字 |
| `httpAllow` | 最多 16 个公网域名。声明了 `http.get` 就必须写；没声明就必须是空的，或者不写 |

`httpAllow` 里的主机至少要有两段，例如 `api.example.com`。不能写 IP、`localhost`、`.local`。Harbor 会转成小写。只声明 `http.post` 时，`httpAllow` 留空。内网地址不写在这里，由用户在设置的 `origin` 字段里保存。

清单最大 16KB。脚本最大 256KB，必须是 UTF-8。

## 脚本怎么跑

脚本跑在一个隔离页面里。它没有 Harbor 的页面，也没有网站的 cookie。不要用 `document` 去画列表或设置，那些都交给下面的接口。

Harbor 在脚本之前放好 `harbor`：

```js
harbor.register(contributions);
harbor.setLibrary(view);
harbor.setSettings(form);
harbor.setHome(row);
harbor.setDetail(block);
harbor.handle(method, fn);
harbor.on(event, fn);
const text = await harbor.call(method, args);
```

`register` 可以多次调用，后一次覆盖前一次。没有对应权限的项目会被丢掉。`setLibrary`、`setSettings`、`setHome`、`setDetail` 会先检查字段；不合格的整份更新会被忽略，界面保持上一次的内容。

`handle` 用来实现 Harbor 会来调的函数，目前有 `getDetail`、`getPlayInfo` 和 `search`。没实现时，Harbor 收到「插件没有这个接口」。函数抛出的 `Error` 会把 `message` 显示给用户，所以用中文写失败原因。

`call` 成功时得到返回值，失败时 reject 一个 `Error`。

建议的书写顺序：先 `handle`，再 `on`，再 `register`，然后拉第一屏数据。

## 权限

| 权限 | 能做什么 |
| --- | --- |
| `library.read` | 读媒体库，并用 `openItem` 打开一条的详情 |
| `library.write` | 改收藏、已看，以及播放列表。不能删除 |
| `links.open` | 用系统浏览器打开一个 http 或 https 网页。不限于 `httpAllow` |
| `http.get` | 读取 `httpAllow` 里的公网站点，或用户在设置里保存过的地址 |
| `http.post` | 向 `httpAllow` 里的公网站点，或用户在设置里保存过的地址，提交一段文本 |
| `ui.sidebar` | 在侧栏「插件」一组里放一个入口 |
| `ui.page` | 自己的列表页、首页上的一行，以及 Harbor 搜索里的一组结果 |
| `ui.detail` | 详情页「更多操作」里的菜单项，以及电影、剧集详情里的一块内容 |
| `ui.cardMenu` | 卡片右键里的自定义项 |
| `ui.settings` | 插件卡片弹窗里的一块表单 |
| `playback.events` | 收到媒体库播放的开始、暂停和结束 |

侧栏那一组的标题是「插件」，在「媒体库」上面。没有任何插件提供入口时，这一组不出现。

只声明用得到的权限。用户会在打开插件前看到这份清单。

## 向 Harbor 要数据

`await harbor.call(方法, 参数)`。没有权限，或者方法不存在，错误是「权限不足」。参数不对是「参数无效」。`storageGet`、`storageSet`、`notify`、`favorites` 和 `favoriteSet` 不用额外权限。

媒体库条目是一个普通对象，不是完整的服务器数据。没有图片地址、没有 token、没有播放地址。

一条条目：

| 字段 | 说明 |
| --- | --- |
| `id` | 媒体库 id |
| `name` | 标题 |
| `type` | 例如 `Movie`、`Series`、`Episode` |
| `favorite` | 是否收藏 |
| `played` | 是否已看 |
| `originalTitle` | 有原标题才有 |
| `year` | 有年份才有 |
| `seriesName` | 剧名，剧集才有 |
| `seasonNumber` / `episodeNumber` | 季号、集号 |
| `overview` | 简介，最多 280 字 |
| `genres` | 最多 8 个类型 |
| `communityRating` | 有评分才有 |

列表是 `{ items, total }`。`getViews` 和 `getLatest` 直接返回数组。

所有 id 都要匹配 `^[\w.-]{1,80}$`，也就是字母、数字、`_`、`.`、`-`，最长 80。

| 方法 | 权限 | 参数 |
| --- | --- | --- |
| `getViews` | `library.read` | 无 |
| `getItem` | `library.read` | `{ id }` |
| `getItems` | `library.read` | 查询对象，见下 |
| `getResume` | `library.read` | `{ limit }`，`limit` 可省略，范围 1–50 |
| `getNextUp` | `library.read` | 无 |
| `getShowNextUp` | `library.read` | `{ seriesId }` |
| `getSimilar` | `library.read` | `{ id }` |
| `getLatest` | `library.read` | `{ parentId, includeItemTypes, limit }`。后两个可省略。`includeItemTypes` 最长 80 |
| `getSeasons` | `library.read` | `{ seriesId }` |
| `getEpisodes` | `library.read` | `{ seriesId, seasonId }` |
| `getRecommendations` | `library.read` | 无 |
| `listPlaylists` | `library.read` | 无 |
| `getPlaylistItems` | `library.read` | `{ playlistId }` |
| `imageUrl` | `library.read` | `{ itemId, imageType, tag, maxWidth }`。`tag` 和 `maxWidth` 可省略 |
| `markFavorite` | `library.write` | `{ id }` |
| `markUnfavorite` | `library.write` | `{ id }` |
| `markPlayed` | `library.write` | `{ id }` |
| `markUnplayed` | `library.write` | `{ id }` |
| `addToPlaylist` | `library.write` | `{ playlistId, ids }`。`ids` 是 1–50 个 id |
| `createPlaylist` | `library.write` | `{ name, mediaType, ids }`。`ids` 可省略 |
| `openUrl` | `links.open` | `{ url }` |
| `openItem` | `library.read` | `{ id }`，打开 Harbor 里这条的详情 |
| `httpGet` | `http.get` | `{ url, headers, responseType, includeHeaders, timeoutMs }`。后四个可省略，见「网络」 |
| `httpPost` | `http.post` | `{ url, headers, body, responseType, includeHeaders, timeoutMs }`。`headers`、`body` 和后三个可省略，见「网络」 |
| `notify` | 无 | `{ message, level }`。`message` 最长 80。`level` 是 `success` 或 `error`，省略是 `success`。Harbor 弹出一条提示 |
| `storageGet` | 无 | 无。还没存过时得到 `null` |
| `storageSet` | 无 | `{ value }`。序列化后最长 32000 个字符。不能用来添加收藏 |
| `favorites` | 无 | 无。返回 `{ items }`，只含这个插件自己的本地收藏 |
| `favoriteSet` | 无 | `{ id, on, title, poster, year, libraryItemId }`。`on` 必填，`true` 收藏，`false` 取消。见「本地收藏」 |

`imageUrl` 的 `imageType` 只能是 `Primary`、`Backdrop`、`Logo`、`Thumb`、`Banner`、`Art`、`Disc`。`maxWidth` 是 1–2000。返回的是 Harbor 自己的图片地址。

`createPlaylist` 的 `name` 最长 80。`mediaType` 只能是 `Video` 或 `Audio`。

`openUrl` 的地址最长 2000，协议只能是 `http` 或 `https`。

`getItems` 可以带这些字符串，每个最长 200：`parentId`、`includeItemTypes`、`sortBy`、`sortOrder`、`searchTerm`、`genres`、`genreIds`、`filters`、`years`、`officialRatings`、`tags`、`tagIds`、`studios`、`studioIds`、`videoTypes`、`containers`、`audioCodecs`、`audioLayouts`、`audioLanguages`、`videoCodecs`、`extendedVideoTypes`、`subtitleCodecs`、`subtitleLanguages`、`resolution`、`ids`、`artistIds`、`personIds`、`personTypes`、`anyProviderIdEquals`。

布尔值：`recursive`、`hasSubtitles`、`isHd`。`startIndex` 是 0–100000。`limit` 是 1–50。`minCommunityRating` 是数字。

```js
const page = await harbor.call("getItems", {
  includeItemTypes: "Movie",
  searchTerm: "泥面人",
  recursive: true,
  limit: 20,
});
```

## Harbor 来调插件

Harbor 只会调两个函数。整个调用最多等 15 秒。超时的提示是「插件没有响应」。不要留一个既不返回也不抛错的函数。

### `getDetail`

用户打开插件自己的详情页时调用，参数是 `{ id }`。

```js
harbor.handle("getDetail", async ({ id }) => {
  return {
    title: "泥面人",
    originalTitle: "",
    year: 2026,
    overview: "简介",
    poster: "https://img.example.com/p.jpg",
    rating: "7.6",
    genres: ["剧情"],
    runtime: "107分钟",
    episodes: "12集",
    episodeList: [
      { id: "37154591-e1", title: "第1集", overview: "", poster: "", index: 1, season: "第1季" },
    ],
    photos: [{ url: "https://img.example.com/still.jpg", caption: "剧照" }],
    regions: ["中国大陆"],
    languages: ["汉语普通话"],
    releaseDate: "2026-01-01",
    aka: [],
    credits: [{ name: "演员", role: "导演", poster: "" }],
    url: "https://example.com/subject/37154591",
  };
});
```

| 字段 | 规则 |
| --- | --- |
| `title` | 必填，最多 120。没有标题时详情打开失败，提示「插件没有返回详情」 |
| `originalTitle` | 最多 120。和标题一样就会被去掉 |
| `year` | 1888–2100，否则不显示 |
| `overview` | 最多 2000 |
| `poster` | 图片地址，见「图片」 |
| `rating` | 最多 8 |
| `genres` | 最多 8 项，每项 24 字 |
| `runtime` | 最多 24。`107分钟` 会显示成 `1h 47m` |
| `episodes` | 最多 16，标题旁边的短标签，例如「12集」。这不是分集列表 |
| `episodeList` | 最多 200 集。多出来的不显示 |
| `photos` | 最多 24 张 |
| `regions` / `languages` | 最多 6 项，每项 24 字 |
| `releaseDate` | 最多 40 |
| `aka` | 最多 6 个别名，每个 80 字。和标题相同的会被去掉 |
| `credits` | 最多 20 人。`name` 和 `role` 各最多 80 |
| `url` | 原页面，必须是 https，最长 500，不能带账号密码。播放按钮旁边会出现「原页面」，用系统浏览器打开 |
| `playable` | 只有严格等于 `false` 才表示这条没有播放地址。不写时详情上仍有播放按钮 |

分集的 `id` 规则和卡片 id 一样，不能重复。`title` 最多 80；没写标题但有 `index` 时，Harbor 显示「第N集」。`overview` 最多 280。`index` 从 1 到 9999。`season` 最多 16。多于一个季时，界面按季分开。点某一集会用这一集的 `id` 调 `getPlayInfo`。分集也可以写 `playable: false`，这时不显示这一集的播放按钮和心。不写时仍可播放。

可播放的分集多于一集时，播放器可以上一集、下一集，也能打开剧集列表，播完会自动播下一集。每一集都会再调一次 `getPlayInfo`。分集写了不同的 `season`，并且整份列表里不止一个季名时，播放器只排当前这一季。点详情上的播放、而不是某一集时，从还没看完的一集开始；没有的话从第一集可播放的开始。只有一集可播放时，按单条影片播放。

相册的 `url` 必须是可用图片。`caption` 最多 40。相册在演职员上面。没有 `photos` 就不显示相册，没有 `episodeList` 就不显示分集。

详情页有返回：先回到上一页，没有上一页就回到这个插件的列表。

### `getPlayInfo`

用户点播放时调用。卡片用卡片 id，分集用分集 id。卡片、详情或分集写了 `playable: false` 时，Harbor 不画播放按钮，也不会为了这一下调用 `getPlayInfo`。`open` 为 `library` 且有合法 `libraryItemId` 的卡片仍显示播放，播的是媒体库文件。从这种卡片打开的插件详情也保留播放按钮，播的同样是这条媒体库文件。

```js
harbor.handle("getPlayInfo", async ({ id }) => {
  return { url: "https://cdn.example.com/movie.mp4" };
});

harbor.handle("getPlayInfo", async () => {
  return {
    url: "http://live.example.com:8080/a.m3u8",
    live: true,
    headers: {
      Referer: "http://live.example.com/",
      "User-Agent": "Harbor",
    },
  };
});
```

没有地址就抛错，例如 `throw new Error("没有播放地址")`。不要返回空对象。

`live` 只有布尔值 `true` 才是直播。不写、写 `false`、写 `"yes"` 都按普通影片。Harbor 不看文件名。

`url` 还要同时满足：

- http 或 https，最长 2000，不能有用户名、密码。可以带端口，例如 `http://live.example.com:8080/a.m3u8`
- 主机名等于 `httpAllow` 里的某一项，或者是它的子域名。名单是 `example.com` 时，`cdn.example.com` 可以播放
- 或者协议、主机和端口与用户在设置里保存过的 `origin` 相同。保存了 `http://192.168.1.10:8080`，就可以播放 `http://192.168.1.10:8080/a.m3u8`。换端口、换协议，或者没保存过的 IP 和 `localhost`，仍然拒绝。链路本地地址 `169.254.*.*` 保存不下来，也不能播放

Harbor 只检查 `getPlayInfo` 返回的这个地址。播放器接着拉分片、跟随跳转时，不再用这套站点名单拦截。

不满足时用户会看到「没有播放地址」「只允许 http 或 https」或「该地址不在插件允许的站点内」。

`headers` 是可选的请求头，最多 8 个。名字是普通的头名称，值最长 4096，不能换行。`User-Agent` 会作为这次播放的浏览器标识。`Referer`、`Origin`、`Cookie`、`Authorization` 会跟着这次播放的请求一起发出，分片请求也带上。`Host`、`Range`、`Content-Length` 这类头会被丢掉。不写 `headers` 就按普通请求去拉。超长的头也会被丢掉，不会报错。

同一条影片可以再给 `lines`，播放器里会出现「线路」。至少 2 条、最多 8 条。`id` 匹配 `^[a-zA-Z0-9_-]{1,32}$`，`label` 最长 24。不写 `url` 的那一条用上面的 `url` 和 `headers`，这样的条目只能有一条。写了 `url` 的条目单独检查地址，规则和播放地址相同；不写 `headers` 就沿用上面的请求头，写了就只用这一条自己的。不合格的条目会被丢掉。剩下不足两条时不显示菜单。正在播放的是 `url` 那一条。用户换线路时 Harbor 用当前进度重新打开选中的地址，不再调用 `getPlayInfo`。进度、上下集和自动连播仍按这条影片计算。直播也可以换线路，但不从中间继续。下一集会再调 `getPlayInfo`，线路以那一次的返回为准。Harbor 不记住用户选过哪一条。

```js
return {
  url: "https://cdn.example.com/a.m3u8",
  headers: { Referer: "https://cdn.example.com/" },
  lines: [
    { id: "main", label: "线路1" },
    { id: "backup", label: "线路2", url: "https://cdn2.example.com/a.m3u8" },
  ],
};
```

这种播放不写进服务器。不是直播时，Harbor 在本机记住播放位置，下次播放同一条从这里继续。卡片和分集海报底部会显示这条进度。记下标题之后，它会和媒体库里没看完的内容一起出现在首页的「继续观看」和继续观看列表里，按最近观看时间排列。设置的「插件」里有「显示在继续观看」。用户关掉后，这个插件的条目从这两处隐藏，本机进度还在，再次打开会重新出现。再次安装不会清掉这个开关，移除插件才会清掉。Harbor 不会把这个开关告诉插件。右键可以把它从继续观看移除。进度超过片长的 95% 之后，下次从头播放，进度条也消失，继续观看里也不再出现。不到 10 秒不记。还没有拿到片长时不显示进度条，也不会进继续观看。直播不记进度，播放器也不显示进度条和时间，只显示「直播」，也不能快进或拖动。播放和暂停还在。

## Harbor 发给插件的事件

`harbor.on("事件名", (payload) => { ... })`。同一个事件可以监听多次。

| 事件 | 什么时候 | 内容 |
| --- | --- | --- |
| `show` | 打开插件列表，或插件配置弹窗出现时 | `{ slot: "page" }` 或 `{ slot: "settings" }` |
| `filter` | 用户点了筛选 | `{ id }` |
| `sort` | 用户改了排序或升降序 | `{ id, order }`。`order` 是 `asc` 或 `desc` |
| `source` | 用户在列表顶部换了来源 | `{ id }`。见 `sourceSwitcher` |
| `search` | 插件自己的列表里，用户在搜索框提交 | `{ query }` |
| `view` | 切换海报、横图、列表 | `{ id }`：`poster`、`thumb` 或 `list` |
| `page` | 翻页 | `{ page }`，从 1 开始 |
| `detail` | 打开媒体库里一部电影或剧集的详情 | `{ item }`，条目见上面的字段。只发给有 `ui.detail` 的插件 |
| `detailAction` | 用户点了详情页「更多操作」里的插件项 | `{ actionId, item }`。`item` 是媒体库条目 |
| `cardMenu` | 用户点了右键里的插件项 | `{ actionId, item }` |
| `settings` | 用户提交了设置 | `{ values }`，键是字段 id |
| `playback` | 媒体库里的播放开始、暂停或结束 | `{ phase, positionSec, item }`。`phase` 是 `start`、`pause` 或 `end` |

`show` 不会带 `home`。首页那一行要在脚本启动时自己 `setHome`。`show` 里只处理 `"page"` 和 `"settings"`。其他值直接返回，不要当成打开了列表又去刷新。

```js
harbor.on("show", (payload) => {
  const slot = payload && payload.slot;
  if (slot === "settings") {
    harbor.setSettings(form);
    return;
  }
  if (slot !== "page") return;
  publish();
});
```

`detail` 在每次打开电影或剧集详情时都会发。不需要这块内容就不要监听。要显示的话，用 `setDetail` 回传，并且 `itemId` 必须等于 `payload.item.id`。

`playback` 只描述媒体库里的播放。插件自己给出的播放地址不会触发这个事件。需要 `playback.events`。

## 登记界面入口

标签最长 24 字。动作的 `id` 匹配 `^[a-zA-Z0-9_-]{1,32}$`。`detailActions` 和 `cardMenu` 各自最多 4 项。没有对应权限的项目不会出现。

```js
harbor.register({
  sidebar: { label: "片单", icon: "clapperboard" },
  page: { title: "片单" },
  settings: { title: "片单" },
  detailActions: [
    { id: "search", label: "在片单搜索", scope: "library" },
    { id: "open", label: "在原站打开", scope: "plugin" },
  ],
  cardMenu: [{ id: "open", label: "在片单打开" }],
});
```

没写 `sidebar.label` 就没有侧栏入口。`icon` 可选，只能用下面这些名字，大小写不敏感。没写，或者写了名单以外的名字，入口用拼图图标。

`bookmark`、`book-open`、`calendar`、`camera`、`clapperboard`、`compass`、`film`、`flame`、`gamepad-2`、`globe`、`headphones`、`heart`、`image`、`library`、`link`、`mic`、`music`、`newspaper`、`play`、`podcast`、`popcorn`、`puzzle`、`radio`、`rss`、`search`、`sparkles`、`star`、`ticket`、`trophy`、`tv`、`video`

用户也可以在侧栏「其他」的「插件」里点开卡片，关掉「显示在侧栏」。关掉后左侧没有入口，插件页面还在，首页那一行的「查看全部」仍能打开它。再次安装不会清掉这个开关；移除插件才会清掉。没写 `page.title` 时，页面标题用插件名。没写 `settings.title` 时，弹窗里没有这块表单，也不会收到 `show` 的 `settings`。

`detailActions` 用 `scope` 决定出现在哪。不写时当作 `library`。

- `library`：Harbor 自己的电影、剧集、单集详情。播放、收藏、标记已看旁边有「更多操作」。点开后，Harbor 自己的项在上面，例如添加到播放列表、删除。插件的 `label` 接在下面。专辑、艺人、播放列表和人物页没有这个按钮。
- `plugin`：只出现在这个插件自己的详情页，播放按钮旁边的「更多操作」里。不会出现在 Harbor 的详情页上。

每个插件最多 4 行，两种作用域加在一起算。点某一行不会自己打开页面，也不会改 Harbor 的播放和收藏。插件收到 `detailAction` 之后自己决定下一步，例如用 `openUrl` 打开网页。`actionId` 就是登记时的 `id`。

`cardMenu` 也用同一个 `scope`，不写时当作 `library`。

- `library`：出现在 Harbor 媒体库卡片的右键里，接在 Harbor 自己的播放、详情、收藏后面。
- `plugin`：不出现在媒体库卡片上。这个插件自己画出来的卡片仍然会显示它登记的全部 `cardMenu`，两种作用域都算。

`scope` 为 `library` 时，`item` 是前面那张媒体库条目：`id` 是媒体库 id，`name` 是标题。单集还会带 `seriesName`、`seasonNumber`、`episodeNumber`。`scope` 为 `plugin` 时，`item.id` 是插件自己的 id，`item.name` 是标题，`item.type` 是 `Plugin`，有年份才有 `year`。两种都没有图片地址，也没有播放地址。`cardMenu` 在插件自己的卡片上，`item` 同样是插件条目。

```js
harbor.on("detailAction", async (payload) => {
  if (!payload || payload.actionId !== "open" || !payload.item) return;
  const query = [payload.item.name, payload.item.year].filter(Boolean).join(" ");
  await harbor.call("openUrl", {
    url: "https://example.com/search?q=" + encodeURIComponent(query),
  });
});
```

## 列表

需要 `ui.page`。用户从侧栏进入后，你用 `setLibrary` 给出整页数据。

```js
harbor.setLibrary({
  groups: [
    {
      id: "movie",
      label: "电影",
      filters: [
        { id: "hot", label: "热门", section: "榜单" },
        { id: "cn", label: "华语", section: "地区" },
      ],
    },
  ],
  activeFilterId: "hot",
  items: [
    {
      id: "37154591",
      title: "泥面人",
      poster: "https://img.example.com/poster.jpg",
      backdrop: "https://img.example.com/wide.jpg",
      libraryItemId: "",
      open: "plugin",
      rating: "7.6",
      year: 2026,
      badge: "",
    },
  ],
  status: "ready",
  error: "",
  sorts: [{ id: "rank", label: "评分" }],
  activeSortId: "rank",
  sortOrder: "desc",
  searchable: true,
  query: "",
  views: ["poster", "thumb", "list"],
  page: 1,
  pageSize: 20,
  total: 0,
  hasMore: true,
});
```

数量上限：分组 8 个，每个分组里的筛选 24 个。不用分组、直接给 `filters` 时最多 12 个。排序 8 个。一页卡片 50 张。

筛选和排序的 id 匹配 `^[a-zA-Z0-9_-]{1,32}$`，标签最长 24。`section` 最长 8，用来把同一组里的筛选项分成多行，例如「榜单」「地区」。空字符串表示不写行名。筛选 id 不能重复。

写了 `groups` 就用分组，顶层的 `filters` 会被忽略。分组显示成一排页签；页签里再按 `section` 分行。没有分组、只有 `filters` 时，是一排按钮。

卡片 `id` 匹配 `^[\w.-]{1,80}$`，不能重复。`title` 最长 80。`rating` 和 `badge` 最长 8。`year` 可以是数字，也可以是四位字符串，范围 1888–2100，否则当作没有年份。

每张卡自己决定点开后去哪。Harbor 不会因为你填了 `libraryItemId` 就打开媒体库：

- `open` 是 `"library"`，并且 `libraryItemId` 是合法 id：单击打开媒体库里那一条的详情。卡片仍用插件提供的海报和标题。播放按钮会播放媒体库里的文件。右键里的「插件详情」打开这个插件自己的详情，用来看相册和分集，详情上的播放按钮也播放这条媒体库文件。
- 其他情况，包括写了 `"library"` 但没有合法 id：打开这个插件的详情页，Harbor 再来调 `getDetail`。

`playable` 只有严格等于 `false` 才表示这条没有插件自己的播放地址。这时卡片上不显示播放按钮，右键里也没有「播放」，心也不显示。不写时和以前一样。已经对上媒体库的卡片不受这个字段影响，播放按钮仍然播放媒体库文件，心也还在。

还可以只给 `itemIds: ["媒体库id"]`，不给 `items`。每个合法 id 会变成一张卡片，点击打开媒体库详情。新插件用 `items`，把 `open` 写清楚。

`status` 是 `loading`、`ready` 或 `error`，不写就是 `ready`。`error` 最长 200。`loading` 且还没有卡片时是骨架屏。`error` 显示「没有内容」。`ready` 但没有卡片时，有搜索词显示「没有找到相关条目」，否则显示「没有可打开的条目」。

`error` 时可以再写 `action: "settings"`。这时「没有内容」下面有「打开设置」，点开的是这个插件自己的设置。其他状态写了 `action` 会被丢掉。

`sourceSwitcher` 出现在筛选上面，用来切换片源。`options` 至少 2 项、最多 32 项。`id` 和筛选一样，`label` 最长 24。不足两项、id 重复或不合格的项会被丢掉。`activeId` 必须是其中一项，否则用第一项。用户选了另一项时 Harbor 发 `source`，内容是 `{ id }`。Harbor 不重新加载列表，由插件自己处理。

工具栏只在你声明了对应能力时出现：

- 有 `sorts` 才有排序。`sortOrder` 不写就是 `desc`。用户一切换，Harbor 就发 `sort`。Harbor 不替你重排，你自己决定要不要重新请求。
- `searchable: true` 才有搜索框。
- `views` 里至少两种才有视图切换。只能是 `poster`、`thumb`、`list`。横图用 `backdrop`；没有横图就在宽卡片里用 `poster`。
- `pageSize` 大于 0，并且当前不是第 1 页，或者 `hasMore` 为 true，才有翻页。`page` 最大 500，`pageSize` 最大 50，`total` 最大 1000000。不写 `hasMore` 时，Harbor 用 `total > page * pageSize` 来判断还有没有下一页。

评分在海报左下角。年份在标题下面。`badge` 在右上角。`open` 为 `library` 时，左上角有「媒体库」。能播放的卡片在海报右下角有一颗心，用来做本地收藏。没有海报时是空占位；还能播放时，鼠标放上去仍然有播放按钮。

## 右键

媒体库自己的卡片上，右键是 Harbor 的播放、详情、收藏，再跟上每一个插件里 `scope` 为 `library` 的 `cardMenu`。`scope` 为 `plugin` 的项不会出现在这里。这时 `item.id` 是媒体库 id，`item.name` 是标题。

插件列表和首页上、由插件画出来的卡片，右键是：

1. 播放。`playable` 为 `false` 并且没有对上媒体库时，这一项不出现。卡片 `open` 为 `library` 并且媒体库条目已经加载时，播放的是媒体库文件。否则 Harbor 调 `getPlayInfo({ id: 卡片id })`。
2. 收藏或取消收藏。规则见「本地收藏」。
3. 查看详情。和单击去同一个页面。
4. `open` 为 `library` 时还有「插件详情」，打开这个插件自己的详情页，并带上媒体库 id。详情页上的播放按钮播放这条媒体库文件，心可以收藏同一条。
5. 一条分隔线，然后只显示这个插件自己的 `cardMenu`，两种作用域都显示。

这时发给你的 `item` 是：

```js
{ id: "37154591", name: "泥面人", type: "Plugin", favorite: false, played: false, year: 2026 }
```

有合法年份才有 `year`。这里的 `id` 是你给的卡片 id，不是媒体库 id。

## 本地收藏

Harbor 在插件卡片、插件详情和分集上放一颗心。名单只记在这台电脑上，不写进媒体服务器，也不走 `markFavorite`。每条记下 id、标题、海报和年份。对上媒体库的条目还会记下媒体库 id。收藏按插件分开，一个插件读不到另一个插件的名单。最多保留 200 条，更早的会被挤掉。

能收藏的只有 Harbor 确认能播放的视频。卡片、详情或分集写了 `playable: false`，并且没有对上媒体库时，心不显示：

- 卡片 `open` 为 `library`，并且 `libraryItemId` 在媒体库里是电影、剧集、单集、视频或音乐视频。
- 或者 `getPlayInfo` 返回了有效播放地址，直播也可以。地址规则和播放地址相同。

两边都确认不了时，Harbor 拒绝，提示「不能收藏，没有可播放的视频」。取消收藏不再检查。

插件自己也可以读写这份名单：

```js
const saved = await harbor.call("favorites");
await harbor.call("favoriteSet", {
  id: "37154591",
  on: true,
  title: "泥面人",
  poster: "https://img.example/p.jpg",
  year: 2026,
  libraryItemId: "abc123",
});
await harbor.call("favoriteSet", { id: "37154591", on: false });
```

`favorites` 返回 `{ items }`。每条是 `{ id, title, poster, year, libraryItemId }`。没有年份或媒体库 id 时，对应字段不出现。`title` 最长 80。`poster` 只保留 Harbor 能显示的图片地址。

`favoriteSet` 的 `on` 必须是布尔值。`id` 规则和别的 id 一样。写入前 Harbor 再检查一次能不能播放：带了 `libraryItemId` 就先核对媒体库条目，对不上再调 `getPlayInfo({ id })`。`storageSet` 加不进这份名单。移除插件时清掉。

这些收藏也会出现在侧栏「收藏」页，排在媒体库收藏下面。这一块的标题是「插件」，下面按插件名分成几节。最近有新收藏的插件排在前面，同一插件里最近收藏的排在前面。点卡片时，记下了媒体库 id 的打开媒体库详情，其余打开插件自己的详情。这里的心只取消这条本地收藏。

## 首页一行

需要 `ui.page`。在脚本启动时调用，不要等 `show`。

```js
harbor.setHome({
  title: "片单热门",
  items: [],
});
```

`title` 必填，最长 24，没有标题整行都不出现。`items` 和列表卡片一样，最多 16 张。这一行在首页大图下面。「查看全部」进入插件列表。首页上的卡片建议 `open: "plugin"`，避免每一张都去对媒体库。

调用过 `setHome` 之后，设置的「插件」里会出现「显示在首页」。用户关掉后这一行隐藏，插件继续 `setHome` 即可，再次打开时用最新的内容。Harbor 不会把这个开关告诉插件。

## 搜索

需要 `ui.page`。`register` 里写了 `search.title` 之后，用户在 Harbor 的搜索框输入至少 2 个字时，Harbor 调用 `search`。没写 `search.title` 的插件不会被调用。这和插件列表里的搜索框不是一回事，列表搜索框发的是 `search` 事件。

```js
harbor.register({
  page: { title: "片单" },
  search: { title: "片单" },
});

harbor.handle("search", async ({ query }) => {
  return {
    items: [
      { id: "1", title: "泥面人", poster: "https://img.example.com/1.jpg", year: 2026 },
    ],
  };
});
```

`search.title` 最长 24，显示成搜索页上这一组的标题。`items` 和列表卡片一样，最多用前 16 张。返回里没有 `items`，或者这一组是空的，这一组就不显示。某一个插件超时或失败时，媒体库的结果照常显示。有插件列表页时，「查看全部」进入那个列表。

## 媒体库详情里的一块内容

需要 `ui.detail`。收到 `detail` 之后调用 `setDetail`。这块出现在演职员后面、「相似内容」前面。只有电影和剧集详情会发 `detail`。

```js
harbor.on("detail", (payload) => {
  const item = payload && payload.item;
  if (!item) return;
  harbor.setDetail({
    itemId: item.id,
    title: "片单",
    rating: "8.2",
    text: "一句介绍",
    links: [{ label: "打开原页面", url: "https://example.com/subject/1" }],
    items: [],
  });
});
```

`itemId` 必须等于当前这条的 id，否则不显示。`title` 必填，最长 24。`rating` 最长 8，显示成一行评分。`text` 最长 600。`links` 最多 4 个按钮，标签最长 24，地址必须是不带账号的 https，最长 500，点了用系统浏览器打开。`items` 最多 12 张，格式和列表卡片一样。`open: "library"` 打开媒体库详情，否则打开插件自己的详情。

这块换不了标题栏、海报、播放按钮、简介、演职员、分季、章节、剧照和「相似内容」。单集详情的标题栏也有「更多操作」，点了同样收到 `detailAction`，但不会发 `detail`，也没有这块内容。专辑、艺人、播放列表和人物页没有这个按钮，也没有这块内容。

## 设置

需要 `ui.settings`，并且 `register` 里写了 `settings.title`。用户在侧栏「其他」的「插件」里点开卡片，弹窗里由 Harbor 画出这块表单。

```js
harbor.setSettings({
  description: "说明，最多 400 字",
  notice: "提示，最多 200 字",
  fields: [
    { id: "site", type: "text", label: "站点", placeholder: "https://", value: "", description: "" },
    { id: "base", type: "origin", label: "地址", placeholder: "http://192.168.1.10:3001", value: "" },
    { id: "note", type: "textarea", label: "备注", value: "" },
    { id: "on", type: "toggle", label: "启用", value: true },
    {
      id: "sort",
      type: "select",
      label: "排序",
      value: "hot",
      options: [{ id: "hot", label: "热门" }],
    },
    { id: "n", type: "slider", label: "数量", min: 1, max: 20, step: 1, value: 10 },
  ],
});
```

最多 8 个字段。id 匹配 `^[a-zA-Z0-9_-]{1,32}$`，不能重复。标签最长 24，字段说明最长 200，占位符最长 80。不认识的类型会被丢掉。

- `text` 的值最长 200，`textarea` 最长 1000。用户点「保存」或在单行文本按 Enter 才提交，Harbor 弹出「已保存」。地址不合法或记不下来时只提示错误。开关、下拉和滑杆一切换就提交，不再额外提示。
- `origin` 和 `text` 一样，用户点「保存」才提交。值必须是 `http` 或 `https`，只含主机和端口，不能带路径、查询、用户名或密码。公网域名、IPv4（含内网和 `127.0.0.1`）和 `localhost` 可以，链路本地地址 `169.254.*.*` 不行。最多记 4 个。空着保存会清掉已记下的地址。写了路径时这一次不改已记下的地址，字段里仍留着原文，方便改。Harbor 只在用户保存时记下这些地址，插件用 `storageSet` 存自己的配置，存进去不会多出可访问的主机。
- `toggle` 只有 `value` 是 `true` 才是开。一切换就提交。
- `select` 至少要有一个选项，最多 16 个。当前值不在选项里时，会落到第一项。一选择就提交。没有合法选项的字段不会出现。
- `slider` 的 `min` 和 `max` 在 -1000000 到 1000000 之间，并且 `max` 必须大于 `min`。`step` 最小 0.001。松手后提交。值会被限制在 `min` 和 `max` 之间。

每次提交都是 `settings` 事件，`values` 里有全部字段的当前值，不只是刚改的那一个。插件自己检查，再 `storageSet` 存起来。Harbor 不替插件保存设置。

```js
harbor.on("settings", async (payload) => {
  const values = payload && payload.values;
  if (!values) return;
  await harbor.call("storageSet", { value: values });
});
```

## 图片

卡片的 `poster`、`backdrop`，详情的 `poster`，演职员和分集的 `poster`，相册的 `url`，都用同一种地址：

- https 或 http，最长 500，不能带用户名和密码。http 图片只在用户保存过的那台机器上由 Harbor 代为请求后显示。
- 或者插件自己解开后的内联图片：`data:image/png;base64,...`、`jpeg`、`webp`、`gif`。整段最长 400000 个字符。

地址的主机在 `httpAllow` 里，或者是其中某一项的子域名时，Harbor 会代为请求 https、端口 443 的图片。例如名单是 `example.com`，`img.example.com` 上的海报可以显示。用户保存过的地址上的图片同样代为请求，可以是 http，也可以带别的端口。请求的 Referer 是 `图片协议://图片所在主机/`。只接受 jpeg、png、webp、gif，最大 2MB。https 代为请求失败，或者主机不在名单里时，Harbor 改为直接显示这个地址。http 不直接显示。横图背景只用代为请求成功的结果。

插件脚本里的 `httpGet` 用来拿文本、JSON，或一段 Base64 字节。它不负责把图片变成可显示的地址。封面是普通图片时，把 https 地址放进 `poster`。封面是加密字节时，用 `responseType: "base64"` 拿密文，解开后再放 `data:image/...;base64,...`。

## 网络

`harbor.call("httpGet", { url, headers, responseType, includeHeaders, timeoutMs })`：

- `http` 或 `https`，最长 2000，可以带端口。不能在地址里写用户名和密码。
- 公网域名要等于 `httpAllow` 的某一项，或者是它的子域名。用户在设置里保存过的地址同样可以读取，包括内网 IPv4、`127.0.0.1` 和 `localhost`。没保存过的 IP 仍然拒绝。已保存的地址也可以作为播放地址，见 `getPlayInfo`。
- `headers` 可省略。最多 8 个，名字只能是字母、数字和连字符，值最长 4096，不能换行。超长的头会被丢掉，不会报错。`Host`、`Content-Length`、`Transfer-Encoding`、`Connection`、`Keep-Alive`、`Upgrade`、`Trailer`、`TE`、`Proxy-Connection`、`Proxy-Authorization`、`Range` 会被丢掉。
- `responseType` 可省略，默认 `text`。`text` 要求正文是 UTF-8，否则是「响应不是文本」。`base64` 把原始字节编成标准 Base64 字符串返回。512KB 限制的是原始字节，不是编码后的字符串。
- `includeHeaders` 可省略，默认 `false`。`false` 时只返回正文。`true` 时返回 `{ status, headers, body }`。`headers` 只保留 `content-type`、`etag`、`last-modified` 和 `set-cookie`。`set-cookie` 是字符串数组，最多 8 条。这时非成功状态也返回这份对象，不再报「请求失败」。`body` 仍按 `responseType` 编码。
- 跳转最多跟随 3 次，下一跳必须仍是 `httpAllow` 里的公网域名，或用户保存过的同一台机器。跳到别的机器会失败。301、302、303 改成 GET，不再带正文。307、308 保持原来的方法。
- `timeoutMs` 可省略，默认 15000。只能是 1000 到 15000 的整数，否则是「参数无效」。这一次请求连同跳转一共只等这么久，超时是「请求超时」。
- 正文最大 512KB，再大是「响应过大」。网络失败、响应过大、跳转失败在两种返回方式下都报错。
- 没写 `includeHeaders` 或它为 `false` 时，不是成功状态的错误是「请求失败: 状态码」。
- 没写 `User-Agent` 时，Harbor 带一个桌面浏览器的。没写 `Referer` 时，设成 `请求协议://你请求的主机/`。`Accept` 默认是 `application/json, text/plain, */*`。

海报里，清单上的公网图片仍然只代拉 https、端口 443。已保存地址上的 http 图片也会代拉，见「图片」。`httpGet` 不负责显示图片。

`harbor.call("httpPost", { url, headers, body, responseType, includeHeaders, timeoutMs })` 需要 `http.post`：

- `url` 的规则和 `httpGet` 相同。保存过的地址可以是内网 IPv4、`127.0.0.1` 或 `localhost`，并带端口。没保存过的 IP 仍然拒绝。
- `body` 是字符串，可省略，最长 16000。有正文且没写 `Content-Type` 时，Harbor 设成 `application/json`。
- `responseType`、`includeHeaders`、`timeoutMs`、请求头、跳转、512KB 和状态码，都和 `httpGet` 一样。

```js
const text = await harbor.call("httpPost", {
  url: "http://192.168.1.10:3001/api/items",
  headers: { "X-API-KEY": "密钥" },
  body: JSON.stringify({ name: "标题" }),
});
```

密钥由插件自己 `storageSet`。不要写进地址。

```js
const text = await harbor.call("httpGet", {
  url: "https://api.example.com/list?page=1",
});

const cover = await harbor.call("httpGet", {
  url: "https://img.example.com/enc/cover.jpg",
  responseType: "base64",
});

const play = await harbor.call("httpGet", {
  url: "https://api.example.com/play/123",
  includeHeaders: true,
});
// play.status、play.body，以及 play.headers["set-cookie"]
```

## 一个最小插件

清单声明 `ui.sidebar`、`ui.page` 和 `http.get`，`httpAllow` 写成接口所在的域名。脚本：

```js
let page = 1;

function publish(items, status, error) {
  harbor.setLibrary({
    filters: [
      { id: "hot", label: "热门" },
      { id: "new", label: "最新" },
    ],
    activeFilterId: "hot",
    items,
    status,
    error: error || "",
    searchable: false,
    views: ["poster", "list"],
    page,
    pageSize: 20,
    hasMore: items.length === 20,
  });
}

async function load(filterId) {
  publish([], "loading", "");
  try {
    const text = await harbor.call("httpGet", {
      url: "https://api.example.com/list?tag=" + encodeURIComponent(filterId) + "&page=" + page,
    });
    const data = JSON.parse(text);
    publish(
      (data.items || []).map((item) => ({
        id: String(item.id),
        title: item.title,
        poster: item.poster,
        open: "plugin",
        rating: item.rating || "",
        year: item.year || 0,
      })),
      "ready",
      "",
    );
  } catch (error) {
    publish([], "error", error && error.message ? error.message : "加载失败");
  }
}

harbor.handle("getDetail", async ({ id }) => {
  const text = await harbor.call("httpGet", {
    url: "https://api.example.com/item/" + encodeURIComponent(id),
  });
  const item = JSON.parse(text);
  if (!item.title) throw new Error("没有这条的详情");
  return item;
});

harbor.handle("getPlayInfo", async () => {
  throw new Error("这里没有播放地址");
});

harbor.on("show", (payload) => {
  if (!payload || payload.slot !== "page") return;
  void load("hot");
});

harbor.on("filter", (payload) => {
  page = 1;
  void load(payload && payload.id);
});

harbor.on("page", (payload) => {
  page = payload && payload.page > 1 ? payload.page : 1;
  void load("hot");
});

harbor.register({
  sidebar: { label: "片单", icon: "clapperboard" },
  page: { title: "片单" },
});

void load("hot");
```

有播放地址时，把 `getPlayInfo` 改成返回 `{ url, headers }`。`headers` 可以不写。是直播就再加 `live: true`。主机名要等于 `httpAllow` 里的某一项，或者是它的子域名。不是直播时，Harbor 会在本机记住播放进度。
