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

从文件夹安装时 Harbor 记住这个文件夹。Harbor 列出已安装插件时，会读这个文件夹里的 `manifest.json`。清单 `id` 必须和已安装的相同，并且 `version` 更高，卡片上才标「可更新」。点开卡片里的更新，会用这个文件夹再装一次。

从链接安装时 Harbor 记住这个链接。应用打开后会再下载一次压缩包，只读里面的清单，不立刻覆盖已安装的文件。清单 `id` 相同并且 `version` 更高时，卡片上同样标「可更新」。点更新会再下载并安装。这一次检查每个应用打开只做一次。下载失败、压缩包打不开、清单对不上，都保持现在的版本，也不弹错误。想马上再查，关掉应用再打开。

`version` 必须是三段数字，例如 `1.2.0`。按数字比，不是按字符串：`1.10.0` 比 `1.9.0` 新。`1.2`、`1.2.0-beta` 这种对不上三段数字的版本，不会出现「可更新」。版本相同或更低也不会提示。只改了脚本、版本号没有升高时，用同一个文件夹或链接再安装一次。

更新会留下开关、插件自己保存的数据、本地的想看 / 在看 / 看过，以及用户在设置里保存过的地址。移除插件会删掉它保存的数据，也会清掉这些标记，并忘掉这个文件夹或链接。

插件页有「已安装」「插件市场」和「管理市场」三个页签。官方市场是 `envyafish/Harbor-Plugin-Market`，不能移除。在「管理市场」里还可以再加最多 8 个市场：GitHub 仓库写成 `owner/repo`，或粘贴仓库页面，例如 `https://github.com/owner/repo`。Harbor 读取仓库根目录的 `catalog.json`，先看 `main`，没有再看 `master`。也可以直接填这份清单的 https 地址。打开插件页时读取各市场。某个市场打不开，只这一份失败。

市场清单里每一条有 `id`、`name`、`version`、`author`、`description`、`path`。`path` 是仓库里的插件文件夹。安装时只下载这个文件夹的 `manifest.json` 和入口脚本。这几项必须和清单一致，`author` 不能空，否则不安装。同一个 `id` 已经装过时，只有市场版本更高才覆盖。装完默认关闭。已安装的插件如果来自这个市场，版本更高时卡片上标「可更新」。没有记下安装来源、而某个市场里有同一个 id 且版本更高时，也标「可更新」，之后就从这份市场更新。从文件夹或单条链接安装的插件，仍按原来的来源更新。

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
  "author": "作者名",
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
| `author` | 可空，最多 40 字，不能有控制字符。上架到插件市场时必填，并显示在插件卡片上 |
| `version` | `x.y.z`，三段都是数字，例如 `1.0.0` |
| `entry` | 相对路径，默认 `index.js`，必须以 `.js` 结尾，最长 80。不能是绝对路径，也不能以 `.` 开头 |
| `permissions` | 至少一项，只能用下面「权限」表里的名字 |
| `httpAllow` | 最多 16 个公网域名。声明了 `http.get` 就必须写；没声明就必须是空的，或者不写 |

`httpAllow` 里的主机至少要有两段，例如 `api.example.com`。不能写 IP、`localhost`、`.local`。Harbor 会转成小写。只声明 `http.post`、`http.put` 或 `http.delete` 时，`httpAllow` 留空。内网地址不写在这里，由用户在设置的 `origin` 字段里保存。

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
harbor.setAlerts(alerts);
harbor.setCalendar(entries);
harbor.handle(method, fn);
harbor.on(event, fn);
const text = await harbor.call(method, args);
```

`register` 可以多次调用，后一次覆盖前一次。没有对应权限的项目会被丢掉。`setLibrary`、`setSettings`、`setHome`、`setDetail`、`setAlerts`、`setCalendar` 会先检查字段；不合格的整份更新会被忽略，界面保持上一次的内容。`setAlerts` 传入空数组会清掉提醒。`setCalendar` 传入空数组会清掉即将更新的名单。

`handle` 用来实现 Harbor 会来调的函数，目前有 `getDetail`、`getPlayInfo`、`getDownloadInfo`、`search` 和 `getActionForm`。没实现时，Harbor 收到「插件没有这个接口」。函数抛出的 `Error` 会把 `message` 显示给用户，所以用中文写失败原因。`getActionForm` 的失败不直接弹出这句，见「登记界面入口」。

`call` 成功时得到返回值，失败时 reject 一个 `Error`。

建议的书写顺序：先 `handle`，再 `on`，再 `register`，然后拉第一屏数据。

## 权限

| 权限 | 能做什么 |
| --- | --- |
| `library.read` | 读媒体库，并用 `openItem` 打开一条的详情 |
| `library.write` | 改收藏、已看，以及播放列表。不能删除 |
| `links.open` | 用系统打开一个地址。http 和 https 交给浏览器，其他协议交给登记了该协议的程序。不限于 `httpAllow` |
| `http.get` | 读取 `httpAllow` 里的公网站点，或用户在设置里保存过的地址 |
| `http.post` | 向 `httpAllow` 里的公网站点，或用户在设置里保存过的地址，提交一段文本 |
| `http.put` | 向这些地址提交更新，规则和 `http.post` 相同 |
| `http.delete` | 删除这些地址上的资源。可以不带正文 |
| `ui.sidebar` | 在侧栏「插件」一组里放一个入口 |
| `ui.page` | 自己的列表页、首页上的一行，以及 Harbor 搜索里的一组结果 |
| `ui.detail` | 详情页上 Harbor 按钮后面的操作，以及电影、剧集详情里的一块内容 |
| `ui.cardMenu` | 卡片右键里的自定义项 |
| `ui.settings` | 插件卡片弹窗里的一块表单 |
| `playback.events` | 收到播放的开始、暂停和结束，包括插件自己的地址 |
| `download` | 让用户把影片或剧集下载到本地。需要实现 `getDownloadInfo` |

侧栏那一组的标题是「插件」，排在「媒体库」下面。没有任何插件提供入口时，这一组不出现。管理插件的入口仍在「其他」里。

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
| `httpPut` | `http.put` | 参数和 `httpPost` 相同 |
| `httpDelete` | `http.delete` | 参数和 `httpPost` 相同。`body` 可省略 |
| `notify` | 无 | `{ message, level }`。`message` 最长 80。`level` 是 `success` 或 `error`，省略是 `success`。Harbor 弹出一条提示 |
| `storageGet` | 无 | 无。还没存过时得到 `null` |
| `storageSet` | 无 | `{ value }`。序列化后最长 32000 个字符。不能用来添加收藏 |
| `favorites` | 无 | 无。返回 `{ items }`，只含这个插件自己的本地收藏 |
| `favoriteSet` | 无 | `{ id, on, status, title, poster, year, libraryItemId }`。`on: true` 或 `status` 写入，`on: false` 取消。`status` 是 `want`、`watching`、`watched`。见「本地收藏」 |

`imageUrl` 的 `imageType` 只能是 `Primary`、`Backdrop`、`Logo`、`Thumb`、`Banner`、`Art`、`Disc`。`maxWidth` 是 1–2000。返回的是 Harbor 自己的图片地址。

`createPlaylist` 的 `name` 最长 80。`mediaType` 只能是 `Video` 或 `Audio`。

`openUrl` 的地址最长 2000。http 和 https 不能带用户名和密码，由系统浏览器打开。也可以是别的协议，例如 `iina:`，由系统交给登记了这个协议的程序。`file`、`javascript`、`data`、`blob` 不行。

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
| `episodeList` | 不限条数。重复 id 和不合格的分集会被丢掉 |
| `photos` | 最多 24 张 |
| `regions` / `languages` | 最多 6 项，每项 24 字 |
| `releaseDate` | 最多 40 |
| `aka` | 最多 6 个别名，每个 80 字。和标题相同的会被去掉 |
| `credits` | 最多 20 人。`name` 和 `role` 各最多 80 |
| `url` | 原页面，必须是 https，最长 500，不能带账号密码。播放按钮旁边会出现「原页面」，用系统浏览器打开 |
| `playable` | 只有严格等于 `false` 才表示这条没有播放地址。不写时详情上仍有播放按钮 |

分集的 `id` 规则和卡片 id 一样，不能重复。`title` 最多 80；没写标题但有 `index` 时，Harbor 显示「第N集」。`overview` 最多 280。`index` 从 1 到 9999。`season` 最多 16。多于一个季时，界面按季分开。分集可以在网格和列表之间切换，也可以按集数正序或倒序。网格或列表的选择和 Harbor 剧集详情是同一份。点某一集会用这一集的 `id` 调 `getPlayInfo`。分集也可以写 `playable: false`，这时不显示这一集的播放按钮。不写时仍可播放。分集不能标记。

可播放的分集多于一集时，播放器可以上一集、下一集，也能打开剧集列表，播完会自动播下一集。每一集都会再调一次 `getPlayInfo`。分集写了不同的 `season`，并且整份列表里不止一个季名时，播放器只连播当前这一季，剧集列表里可以改选别的季。点详情上的播放、而不是某一集时，从还没看完的一集开始；没有的话从第一集可播放的开始。只有一集可播放时，按单条影片播放。

相册的 `url` 必须是可用图片。`caption` 最多 40。相册在演职员下面。没有 `photos` 就不显示相册，没有 `episodeList` 就不显示分集。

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

- http 或 https，最长 65536，不能有用户名、密码。可以带端口，例如 `http://live.example.com:8080/a.m3u8`。签名链接经常超过 2000，不要在插件里按 2000 字拒绝
- 主机名等于 `httpAllow` 里的某一项，或者是它的子域名。名单是 `example.com` 时，`cdn.example.com` 可以播放
- 或者协议、主机和端口与用户在设置里保存过的 `origin` 相同。保存了 `http://192.168.1.10:8080`，就可以播放 `http://192.168.1.10:8080/a.m3u8`。换端口、换协议，或者没保存过的 IP 和 `localhost`，仍然拒绝。链路本地地址 `169.254.*.*` 保存不下来，也不能播放

Harbor 只检查 `getPlayInfo` 返回的这个地址。播放器接着拉分片、跟随跳转时，不再用这套站点名单拦截。

不满足时用户会看到「没有播放地址」「只允许 http 或 https」或「该地址不在插件允许的站点内」。

`headers` 是可选的请求头，最多 8 个。名字是普通的头名称，值最长 4096，不能换行。`User-Agent` 会作为这次播放的浏览器标识。`Referer`、`Origin`、`Cookie`、`Authorization` 会跟着这次播放的请求一起发出，分片请求也带上。`Host`、`Range`、`Content-Length` 这类头会被丢掉。不写 `headers` 就按普通请求去拉。超长的头也会被丢掉，不会报错。

同一条影片可以再给 `lines`，播放器里会出现「线路」。至少 2 条、最多 8 条。`id` 匹配 `^[a-zA-Z0-9_-]{1,32}$`，`label` 最长 24。不写 `url` 的那一条用上面的 `url` 和 `headers`，这样的条目只能有一条。写了 `url` 的条目单独检查地址，规则和播放地址相同；不写 `headers` 就沿用上面的请求头，写了就只用这一条自己的。不合格的条目会被丢掉。剩下不足两条时不显示菜单。没有记住过线路时，正在播放的是 `url` 那一条。

用户换线路时 Harbor 用当前进度重新打开选中的地址，不再调用 `getPlayInfo`。进度、上下集和自动连播仍按这条影片计算。直播也可以换线路，但不从中间继续。下一集会再调一次 `getPlayInfo`，线路以那一次的返回为准。

Harbor 把这次选的 `id` 记在这台电脑上，按插件 id 和这一集的 id 分开记，最多 200 条，更早的会被挤掉。下次播放同一集时仍会调用 `getPlayInfo`。返回的 `lines` 里还有这个 `id`，就改用那一条的地址和请求头，不再用最外层的 `url`。没有这个 `id`、这次不足两条、或者这是另一集，就从这次的 `url` 开始。换线路当时就会记下，不必等播完。

`subtitles` 是外挂字幕，最多 6 条，加进播放器的字幕菜单。每一条：

- `url` 必填。规则和播放地址相同：http 或 https，最长 65536。主机名不在 `httpAllow` 里、也不是用户保存过的地址时，这一条丢掉，影片照常播。
- 同一个地址只留第一条。
- `language` 可以不写。写了就要像 `zh`、`en` 或 `zh-Hans`：2 到 8 个字母，可以再加一段横线和 2 到 8 个字母或数字。对不上的语言码会被清掉，字幕还在，只是没有语言。
- `label` 最长 24，显示在字幕菜单里。不写时菜单里叫「字幕」。

排在数组第一条、并且地址合格的字幕会先被选上。后面的留在菜单里，用户可以再换。Harbor 不把这些字幕上传到媒体库。

`intro` 和 `credits` 把片头片尾交给现有的跳过功能。时间单位是秒，要是有限数字，从 0 到 86400，多出来的小数只留一位。

- `intro` 是 `{ start, end }`。`end` 必须大于 `start`。跳过片头会跳到 `end`。
- `credits` 是 `{ start }`。从这一秒起按用户的跳过片尾处理。
- 缺字段、不是数字、`end` 不大于 `start`，这一段丢掉，另一段还可以留。
- 用户在设置里把跳过片头片尾选成关闭时，这两个时间不生效。选成开启时进入区间显示按钮。选成自动时按原来的延迟或即时规则跳过。
- 这只作用于插件自己的播放地址。Harbor 不会拿这两个时间去改媒体库条目，也不会再去查别的片头资料。

```js
return {
  url: "https://cdn.example.com/a.m3u8",
  headers: { Referer: "https://cdn.example.com/" },
  lines: [
    { id: "main", label: "线路1" },
    { id: "backup", label: "线路2", url: "https://cdn2.example.com/a.m3u8" },
  ],
  subtitles: [{ url: "https://cdn.example.com/zh.srt", language: "zh", label: "中文" }],
  intro: { start: 0, end: 90 },
  credits: { start: 1320 },
};
```

### `getDownloadInfo`

用户在详情里点「下载」时调用。影片用这条内容的 id，分集用分集 id。插件要先声明 `download`。没有这个权限时，详情上不出现下载按钮。

Harbor 负责选择和下载，插件只提供文件地址。影片是一个按钮。剧集会先让用户勾选：可以选一集、多集，也可以选整季或整部。每一集各调用一次。

```js
harbor.handle("getDownloadInfo", async ({ id }) => {
  return {
    url: "https://cdn.example.com/movie.mkv",
    headers: { Referer: "https://cdn.example.com/" },
  };
});
```

`url` 的站点和 `getPlayInfo` 相同，必须是 http 或 https 的视频文件直链，例如 mp4、mkv，最长 65536。`.m3u8`、`.mpd` 和 `live: true` 不会下载，这条会记成失败。没有地址就抛错，例如 `throw new Error("没有下载地址")`。`headers` 的规则和播放地址相同。

用户在设置 → 存储里指定一个总目录。Harbor 自己决定里面怎么放：

```text
目录/插件名/影片名 (年份).mkv
目录/插件名/影片名 (年份).nfo
目录/插件名/影片名 (年份)-poster.jpg
目录/插件名/剧名/tvshow.nfo
目录/插件名/剧名/poster.jpg
目录/插件名/剧名/Season 01/S01E01 标题.mkv
目录/插件名/剧名/Season 01/S01E01 标题.nfo
目录/插件名/剧名/Season 01/S01E01 标题-thumb.jpg
```

视频保存之后，Harbor 按 Emby 的习惯写上 nfo，里面是详情里的标题、简介、年份、类型和演职员。详情里有能用的海报时才保存图片：影片用同名 `-poster`，剧用 `poster.jpg`，分集用同名 `-thumb`。没有海报就只写 nfo。已经存在的 nfo 和海报不会覆盖。

侧栏「其他」里有「下载」，可以看进度、失败原因、重试、删除记录，也可以打开文件所在的文件夹。详情页按这条记录标出对应的影片或分集：已下载是绿色，下载中是琥珀色，失败是红色。删除记录不会删掉已经下好的文件，标记也会消失，下次播放不再认它，会改回在线地址。

同一条内容已经下载完成，并且文件还在时，下次播放直接用本地文件，不再调用 `getPlayInfo`。文件被挪走或删掉之后，再改回在线播放。

在线播放不写进服务器。不是直播时，Harbor 在本机记住播放位置，下次播放同一条从这里继续。卡片和分集海报底部会显示这条进度。记下标题之后，它会和媒体库里没看完的内容一起出现在首页的「继续观看」和继续观看列表里，按最近观看时间排列。设置的「插件」里有「显示在继续观看」。用户关掉后，这个插件的条目从这两处隐藏，本机进度还在，再次打开会重新出现。再次安装不会清掉这个开关，移除插件才会清掉。Harbor 不会把这个开关告诉插件。右键可以把它从继续观看移除。进度超过片长的 95% 之后，下次从头播放，进度条也消失，继续观看里也不再出现。不到 10 秒不记。还没有拿到片长时不显示进度条，也不会进继续观看。剧集格子另外记下看到第几集，也只存在这台电脑上。不能播放的分集，点某一集就是记到这里，这一集和前面的集都算看过，再点同一集取消。能播放的分集，播放超过 10 秒或者看到片尾，也会把记录推到这一集；已经记到更后面时不会自己退回。移除插件时清掉。直播不记进度，播放器也不显示进度条和时间，只显示「直播」，也不能快进或拖动。播放和暂停还在。

## Harbor 发给插件的事件

`harbor.on("事件名", (payload) => { ... })`。同一个事件可以监听多次。

| 事件 | 什么时候 | 内容 |
| --- | --- | --- |
| `show` | 打开插件列表，或插件配置弹窗出现时 | `{ slot: "page" }` 或 `{ slot: "settings" }` |
| `filter` | 用户点了筛选、换了分组、在列表搜索框里停了大约 300 毫秒、改了排序，或翻了页 | `{ id, ids, groupId, query, sortId, order, page, reason }`。`id` 是这次点中的筛选，换组时用那一组的第一个筛选。`ids` 是当前选中的全部筛选。分组没写 `pick` 时，`ids` 只有这一个。`groupId` 是这个筛选项所在的分组，没有分组时是空字符串。`query` 是关键字，这一组不显示搜索框时是空字符串。`sortId` 是当前排序，没有排序时是空字符串。`order` 是 `asc` 或 `desc`。筛选、搜索和排序时 `page` 是 1，翻页时是目标页。`reason` 说明这次为什么触发：`filter` 是点了筛选项，`group` 是换了分组，`search` 是搜索框停了大约 300 毫秒，`sort` 是改了排序，`page` 是翻页 |
| `source` | 用户在列表顶部换了来源 | `{ id }`。见 `sourceSwitcher` |
| `view` | 切换海报、横图、列表 | `{ id }`：`poster`、`thumb` 或 `list` |
| `home` | 应用打开大约 20 秒后，以及之后大约每 15 分钟 | `{}`。用来刷新首页那一行。只发给有 `ui.page` 的插件 |
| `detail` | 打开媒体库里一部电影、剧集或单集的详情 | `{ item }`，条目见上面的字段。只发给有 `ui.detail` 的插件 |
| `detailAction` | 用户点了详情页上的插件按钮 | `{ actionId, item, values? }`。媒体库详情上 `item` 是媒体库条目，插件自己的详情上 `item` 是插件条目。这项写了 `form` 或 `dynamic: true` 时，用户确定后才发，`values` 是表单字段。都没写时点了就发，没有 `values` |
| `cardMenu` | 用户点了右键里的插件项 | `{ actionId, item, values? }`。规则和 `detailAction` 一样。写了 `form` 或 `dynamic: true` 时先弹表单，确定后 `values` 才带上；都没写则点了直接发 |
| `settings` | 用户提交了设置 | `{ values }`，键是字段 id |
| `playback` | 播放开始、暂停或结束 | `{ phase, positionSec, item, pluginId? }`。`phase` 是 `start`、`pause` 或 `end`。媒体库播放没有 `pluginId`。插件自己的地址播放时带 `pluginId`，`item.id` 是这个插件给出的卡片或分集 id |

`show` 不会带 `home`。首页那一行要在脚本启动时自己 `setHome`，也可以监听 `home` 后再 `setHome`。`show` 里只处理 `"page"` 和 `"settings"`。其他值直接返回，不要当成打开了列表又去刷新。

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

`detail` 在每次打开电影、剧集或单集详情时都会发。不需要这块内容就不要监听。要显示的话，用 `setDetail` 回传，并且 `itemId` 必须等于 `payload.item.id`。

`playback` 在播放开始、暂停和结束时发给每一个声明了 `playback.events` 的插件，包括别人的插件。不需要这份通知就不要声明这个权限。

```js
harbor.on("playback", (payload) => {
  if (!payload || payload.pluginId !== "huangguo") return;
  // payload.phase 是 "start"、"pause" 或 "end"
  // payload.positionSec 是秒，保留一位小数
  // payload.item.id 是这次播放用的卡片或分集 id
});
```

媒体库里的影片也会发。这时没有 `pluginId`，`item.id` 是媒体库 id。`item` 里还会有 `name`、`type`。有的话还有 `originalTitle`、`year`、`seriesName`、`seasonNumber`、`episodeNumber`、`overview`、`genres`、`communityRating`、`favorite`、`played`。`overview` 最长 280，`genres` 最多 8 个。

插件自己的地址同样会发。这时带 `pluginId`，值是清单里的 id。`item.id` 改成这个插件给出的卡片或分集 id，不是 Harbor 内部拼出来的播放 id。单集的 `type` 是 `Episode`，可以有 `seriesName` 和 `episodeNumber`。没有排进剧集列表的单条影片，`type` 是 `Movie`。

什么时候发：

- 地址打开成功后发 `start`，`positionSec` 是开始播放的位置。从上次进度继续时，这个数就是续播位置，不是 0。
- 用户暂停发 `pause`。再继续播放发一次新的 `start`，不是另一个事件名。
- 关掉播放器发 `end`。开始播另一条之前，也会先给上一条发 `end`。换线路会先结束当前这条，新地址打开后再发 `start`。
- 直播也会发。进度对直播没有拖动意义，但 `positionSec` 仍是当时的播放时间。
- 还没打开成功就失败，不会发 `start`。

`positionSec` 不是有限数字时按 0。负数会收成 0。Harbor 不要求插件回写这个事件。想记住看到哪，用插件自己的存储，或者依赖 Harbor 已经在本机记的播放进度。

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

- `library`：Harbor 自己的电影、剧集、单集详情。按钮排在播放、收藏和标记已看后面。专辑、艺人、播放列表和人物页没有这些按钮。
- `plugin`：只出现在这个插件自己的详情页，排在 Harbor 自己的按钮后面。不会出现在 Harbor 的详情页上。

每个插件最多 4 个按钮，两种作用域加在一起算。点一个按钮不会自己打开页面，也不会改 Harbor 的播放和收藏。插件收到 `detailAction` 之后自己决定下一步，例如用 `openUrl` 打开网页或外部播放器。`actionId` 就是登记时的 `id`。

`detailActions` 和 `cardMenu` 都可以写 `form`。没写，或者写了但没有合法字段，点了就直接发事件，内容里没有 `values`。写了合法字段时，Harbor 先弹出这张表单，标题用这项的 `label`。用户点「取消」或关掉弹窗，不发事件。点「确定」才发，`values` 里有全部字段的当前值。字段类型、长度和选项数量跟设置表单一样，见「设置」。`origin` 在这里只作为这一次提交的字符串，不会记成插件可访问的主机。Harbor 不保存这些值。

同一项还可以写 `dynamic: true`。用户一点，Harbor 先调用 `getActionForm`，参数是 `{ actionId, item }`。`item` 和事件里的条目一样。插件返回一张表单，字段规则和 `form` 一样。这样可以按当前电影或剧集换字段，也可以先去远端把选项列出来。返回里没有合法字段、函数没实现，或 15 秒内没有响应时，如果这项还写了 `form`，就用那张；否则弹出「没有准备好表单」，不发事件。用户确定后事件和普通表单一样，带 `values`。点「取消」不发。`getActionForm` 要在 `harbor.handle` 里实现。

```js
cardMenu: [
  { id: "open", label: "在片单打开" },
  {
    id: "note",
    label: "写备注",
    form: {
      description: "记在这条上",
      fields: [{ id: "text", type: "text", label: "备注", value: "" }],
    },
  },
  { id: "subscribe", label: "订阅", dynamic: true },
],
```

```js
harbor.handle("getActionForm", async ({ actionId, item }) => {
  if (actionId !== "subscribe") return { fields: [] };
  const tv = item && String(item.type || "") === "Series";
  return {
    description: tv ? "订阅剧集" : "订阅电影",
    fields: [{ id: "keyword", type: "text", label: "搜索词", value: "" }],
  };
});
```

```js
harbor.on("cardMenu", (payload) => {
  if (!payload || payload.actionId !== "note") return;
  const text = payload.values && payload.values.text;
});
```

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

数量上限：分组 8 个，每个分组里的筛选 24 个。不用分组、直接给 `filters` 时最多 12 个。排序 8 个。一页卡片不限张数。

筛选和排序的 id 匹配 `^[a-zA-Z0-9_-]{1,32}$`，标签最长 24。`section` 最长 8，用来把同一组里的筛选项分成多行，例如「榜单」「地区」。空字符串表示不写行名。筛选 id 不能重复。分组可以写 `pick: "section"`。这时每一行各自记住一个选中项，点另一行不会清掉这一行。再点一次已经亮着的筛选会取消，一行里可以一个都不选，整组也可以一个都不选。不写 `pick` 时，整组同时只亮一个，再点一次同样会取消。选中之后用 `activeFilterIds` 把这些 id 发回来，顺序按行排列，一个都没有时写成 `[]`。`activeFilterId` 写成空字符串表示没有选中；不写这个字段时仍用第一个筛选。没有选中项时再写 `activeGroupId`，否则会回到第一组。Harbor 用这些字段决定哪些按钮亮着。

写了 `groups` 就用分组，顶层的 `filters` 会被忽略。分组显示成一排页签；页签里再按 `section` 分行。没有分组、只有 `filters` 时，是一排按钮。分组可以写 `searchable: false`，打开这一组时不显示搜索框。不写就是显示。分组还可以写 `search`，规则和筛选 id 一样。相同的 `search` 共用一个搜索框和一份关键字，不同的各自一份。

卡片 `id` 匹配 `^[\w.-]{1,80}$`，不能重复。`title` 和 `subtitle` 最长 80。`rating` 最长 8。`badge` 可以是一个字符串，也可以是字符串数组，最多 4 条，每条最长 8。空的和重复的丢掉，多出来的丢掉。`year` 可以是数字，也可以是四位字符串，范围 1888–2100，否则当作没有年份。

每张卡自己决定点开后去哪。Harbor 不会因为你填了 `libraryItemId` 就打开媒体库：

- `open` 是 `"library"`，并且 `libraryItemId` 是合法 id：单击打开媒体库里那一条的详情。卡片仍用插件提供的海报和标题。播放按钮会播放媒体库里的文件。右键里的「插件详情」打开这个插件自己的详情，用来看相册和分集，详情上的播放按钮也播放这条媒体库文件。
- `open` 是 `"none"`：单击和右键里的「查看详情」都不会打开详情。播放按钮和标记还在。
- 其他情况，包括写了 `"library"` 但没有合法 id：打开这个插件的详情页，Harbor 再来调 `getDetail`。

`playable` 只有严格等于 `false` 才表示这条没有插件自己的播放地址。这时卡片上不显示播放按钮，右键里也没有「播放」。标记仍然可以选择想看、在看或看过。不写时和以前一样。已经对上媒体库的卡片不受这个字段影响，播放按钮仍然播放媒体库文件。

还可以只给 `itemIds: ["媒体库id"]`，不给 `items`。每个合法 id 会变成一张卡片，点击打开媒体库详情。新插件用 `items`，把 `open` 写清楚。

`status` 是 `loading`、`ready` 或 `error`，不写就是 `ready`。`error` 最长 200。`loading` 时插件页面盖一层加载动画，筛选、搜索、排序、翻页和卡片都不能点。左侧导航不受影响，可以切走。还没有卡片时，这层下面仍是骨架屏。`error` 显示「没有内容」。`ready` 但没有卡片时，有搜索词显示「没有找到相关条目」，否则显示「没有可打开的条目」。

`error` 时可以再写 `action: "settings"`。这时「没有内容」下面有「打开设置」，点开的是这个插件自己的设置。其他状态写了 `action` 会被丢掉。

`sourceSwitcher` 出现在筛选上面，用来切换片源。`options` 至少 2 项、最多 32 项。`id` 和筛选一样，`label` 最长 24。不足两项、id 重复或不合格的项会被丢掉。`activeId` 必须是其中一项，否则用第一项。用户选了另一项时 Harbor 发 `source`，内容是 `{ id }`。Harbor 不重新加载列表，由插件自己处理。

工具栏只在你声明了对应能力时出现：

- 有 `sorts` 才有排序。`sortOrder` 不写就是 `desc`。用户一切换，Harbor 发 `filter`，`reason` 是 `sort`，`sortId` 和 `order` 是新的排序，`page` 回到 1。Harbor 不替你重排，你自己决定要不要重新请求。
- `searchable: true` 才有搜索框。没写 `search` 的分组跟着 `searchScope`：不写是 `shared`，这些分组共用一个关键字，换组不清空；写成 `group` 时，每个没写 `search` 的分组记住自己的关键字。写了 `search` 的分组按这个名字分组，可以让其中两组共用、另一组单独一份。换到不显示搜索框的分组时，这次 `filter` 里的 `query` 是空字符串。输入停大约 300 毫秒后也发 `filter`，`reason` 是 `search`，`page` 回到 1。
- `views` 里至少两种才有视图切换。只能是 `poster`、`thumb`、`list`。横图用 `backdrop`；没有横图就在宽卡片里用 `poster`。
- `pageSize` 大于 0，并且能算出多于 1 页，或者当前不是第 1 页，或者 `hasMore` 为 true，才有翻页。写了 `total` 并且总页数大于 1 时，显示页码按钮，也可以输入页码后跳转。没有 `total` 时仍是上一页和下一页。用户翻页时 Harbor 发 `filter`，`reason` 是 `page`，`page` 是目标页，其余字段仍是当前筛选、分组、关键字和排序。点筛选项时 `reason` 是 `filter`，换分组时是 `group`。`page`、`pageSize` 和 `total` 不设上限，只要是有限的非负整数。不写 `hasMore` 时，Harbor 用 `total > page * pageSize` 来判断还有没有下一页。

评分在海报左下角。海报和横图的标题下面是年份。`subtitle` 只在列表里显示，写了就占标题下面那一行，没写才显示年份。`badge` 在右上角，多条时从上往下排。`open` 为 `library` 时，左上角有「媒体库」。卡片海报右下角有标记，用来选择想看、在看或看过。没有海报时是空占位；还能播放时，鼠标放上去仍然有播放按钮。

## 右键

媒体库自己的卡片上，右键是 Harbor 的播放、详情、收藏，再跟上每一个插件里 `scope` 为 `library` 的 `cardMenu`。`scope` 为 `plugin` 的项不会出现在这里。这时 `item.id` 是媒体库 id，`item.name` 是标题。

插件列表和首页上、由插件画出来的卡片，右键是：

1. 播放。`playable` 为 `false` 并且没有对上媒体库时，这一项不出现。卡片 `open` 为 `library` 并且媒体库条目已经加载时，播放的是媒体库文件。否则 Harbor 调 `getPlayInfo({ id: 卡片id })`。
2. 标记想看、在看或看过，也可以取消。规则见「本地收藏」。
3. 查看详情。和单击去同一个页面。
4. `open` 为 `library` 时还有「插件详情」，打开这个插件自己的详情页，并带上媒体库 id。详情页上的播放按钮播放这条媒体库文件，标记可以记下同一条的想看、在看或看过。
5. 一条分隔线，然后只显示这个插件自己的 `cardMenu`，两种作用域都显示。

这时发给你的 `item` 是：

```js
{ id: "37154591", name: "泥面人", type: "Plugin", favorite: false, played: false, year: 2026 }
```

有合法年份才有 `year`。这里的 `id` 是你给的卡片 id，不是媒体库 id。

## 本地收藏

Harbor 在插件卡片、列表行和插件详情上放一个标记，右键里也有「标记」。点开是三项：

| `status` | 界面 | 意思 |
| --- | --- | --- |
| `want` | 想看 | 先收着，还没开始看 |
| `watching` | 在看 | 正在追 |
| `watched` | 看过 | 这部已经看完 |

同一条同时只有一种。再点「取消」就清掉。选中的那一项旁边有勾。没有标记时，按钮提示是「标记」。已经标记时，按钮和右键显示当前这一种的中文名。

名单只记在这台电脑上，不写进媒体服务器，也不走 `markFavorite`。每条记下 id、标题、海报、年份和状态。对上媒体库的条目还会记下媒体库 id。一个插件读不到另一个插件的名单。全部插件加在一起最多 200 条，更早的会被挤掉。改状态也会刷新这条的时间，所以它会排到前面。

影片和剧集都可以标记，不管有没有播放地址。分集不能标记。id 像 `18954-2` 这种「剧 id 加一集序号」，或者另外带了和 id 不同的剧 id，都会拒绝，错误是「不能收藏单集」。对上媒体库时，只有电影、剧集、单集、视频或音乐视频会记下媒体库 id。对不上、类型不对、或者当时查不到这条时，标记仍然保留，只是打开插件自己的详情，返回的条目里没有 `libraryItemId`。取消不再检查能不能播放。以前只点过心、没有状态的条目，会显示在「想看」里。

插件自己也可以读写这份名单：

```js
const saved = await harbor.call("favorites");
await harbor.call("favoriteSet", {
  id: "37154591",
  status: "watching",
  title: "泥面人",
  poster: "https://img.example/p.jpg",
  year: 2026,
  libraryItemId: "abc123",
});
await harbor.call("favoriteSet", { id: "37154591", on: true });
await harbor.call("favoriteSet", { id: "37154591", on: false });
```

`favorites` 返回 `{ items }`，只含这个插件的条目，最近标记的在前面。每条是 `{ id, title, poster, status, year, libraryItemId }`。`status` 一定是上面三个值之一。没有年份或媒体库 id 时，对应字段不出现。`title` 最长 80。`poster` 只保留 Harbor 能显示的图片地址，过长或不是图片的地址会变成空字符串。

`favoriteSet` 的写入规则：

- 有合法 `status` 时，按这个状态记下。这时可以不写 `on`。
- 只写 `on: true`、不写 `status`，或者 `status` 不是那三个字符串，记为想看。
- `on: false` 会取消。这时就算同时写了 `status` 也是取消。
- `on` 不是布尔值，并且又没有合法 `status`，错误是「参数无效」。
- `id` 规则和别的 id 一样。写入不要求这条能播放。
- 带了 `libraryItemId` 时，Harbor 核对媒体库条目，类型符合才记下这个 id。
- `title`、`poster`、`year` 可以不写。改状态时如果没再带标题和海报，会用这次传入的空值盖掉原来的，所以要改状态就把原来的标题和海报再传一次。

`storageSet` 加不进这份名单。移除插件时清掉。

这些标记也出现在侧栏「收藏」页，排在媒体库收藏下面。这一块的标题是「插件」。下面先按想看、在看、看过分成三节，没有条目的一节不显示。每一节里再按插件名分开，插件名后面是这一节里的条数。最近有新标记的插件排在前面，同一插件里最近标记的排在前面。点卡片时，记下了媒体库 id 的打开媒体库详情，其余打开插件自己的详情。这里的标记可以改状态，也可以取消。

## 首页一行

需要 `ui.page`。在脚本启动时调用，不要等 `show`。

```js
harbor.setHome({
  title: "片单热门",
  items: [],
});
```

`title` 必填，最长 24，没有标题整行都不出现。`items` 和列表卡片一样，最多 16 张。这一行在首页大图下面。「查看全部」进入插件列表。首页上的卡片建议 `open: "plugin"`，避免每一张都去对媒体库。

有 `ui.page` 的插件，设置里会有「显示在首页」，不必等第一次 `setHome`。用户关掉后这一行隐藏，插件继续 `setHome` 即可，再次打开时用最新的内容。Harbor 不会把这个开关告诉插件。

应用打开大约 20 秒后，以及之后大约每 15 分钟，Harbor 向每一个有 `ui.page` 的插件发送 `home`。内容是空对象 `{}`。这时可以再 `setHome`，首页那一行会换成新内容。也可以在同一次里更新追更提醒和即将更新的名单。没有 `ui.page` 的插件收不到。用户关掉「显示在首页」之后，这一行隐藏，但事件照常发，`setHome` 的内容会留着，再次打开时用最新的。

不要只等这个事件。脚本刚启动时 Harbor 还没发 `home`，首页会空着，所以启动时仍要先 `setHome` 一次。打开插件列表发的是 `show`，不是 `home`。

```js
harbor.on("home", () => {
  harbor.setHome({ title: "片单热门", items: [] });
});
```

## 追更提醒

需要 `ui.page`。插件自己判断哪部剧已经有新集，然后把名单交给 Harbor。Harbor 不负责发现更新，也不发系统通知。这不是想看、在看、看过，也不是下面的即将更新。即将更新是还没播出的下一集，追更提醒是已经可以看的新集。

```js
harbor.setAlerts([
  { id: "18954", title: "重生", text: "更新至第12集" },
]);
```

每次调用都换成这一份，不会在旧名单后面追加。规则：

- 最多 8 条。多出来的丢掉。
- `id` 的规则和卡片 id 一样。点这一条打开这个插件自己的详情，地址用的就是这个 id。重复的 `id` 只留第一条。
- `title` 必填，最长 80。前后空白会去掉，中间连续空白收成一个空格。没有标题的条目丢掉。
- `text` 最长 80，可以不写，用来写「更新至第12集」这类说明。
- 传入 `[]` 会清掉这个插件的提醒。不是数组的整次调用忽略，界面保持上一次的名单。
- 没有 `ui.page` 时，这次调用被忽略。

侧栏里，这个插件的名字旁边会显示条数。插件没有侧栏入口时，没有这个数字。打开插件列表时，这些提醒排在标题下面；如果同时有即将更新，追更提醒排在它后面。插件列表上的追更提醒默认折叠，点标题展开，标题旁边是条数。

## 即将更新

需要 `ui.page`。插件交出接下来会更新的剧，Harbor 只负责显示。这不是追更提醒，也不是想看、在看、看过。

```js
harbor.setCalendar([
  { id: "18954", title: "重生", text: "第13集", when: "2026-12-18" },
  { id: "18845", title: "另一部", text: "第8集", when: "档期待定" },
]);
```

每次调用都换成这一份。规则和追更提醒相同的部分：最多 8 条，`id` 和 `title` 的限制一样，`text` 最长 80，重复 id 只留第一条，`[]` 清空，不是数组就忽略，没有 `ui.page` 就忽略。点一条同样打开这个插件自己的详情。

多出来的是 `when`，最长 40，原样显示给用户。以 `YYYY-MM-DD` 开头的，按这个日期从近到远排，所以 `2026-12-18` 会排在 `2026-12-25` 前面，后面还可以再写字，例如 `2026-12-18 更新`。不是这种开头的，例如「档期待定」或「12月18日」，保持你原来的先后，并且整组排在有日期的条目后面。

即将更新和追更提醒不出现在 Harbor 首页。打开这个插件的列表时，标题下面先是「即将更新」，再是追更提醒。列表上的即将更新默认折叠，点标题展开，标题旁边是条数。脚本启动时调用一次。收到 `home` 时可以再交一份新的。

## 搜索

需要 `ui.page`。`register` 里写了 `search.title` 之后，用户在 Harbor 的搜索框输入至少 2 个字时，Harbor 调用 `search`。没写 `search.title` 的插件不会被调用。这和插件列表里的搜索框不是一回事，列表搜索框发的是 `filter`。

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

需要 `ui.detail`。收到 `detail` 之后调用 `setDetail`。这块出现在演职员后面、「相似内容」前面。电影、剧集和单集详情都会发 `detail`。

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
    images: [{ url: "https://img.example/a.jpg", caption: "剧照" }],
    items: [],
  });
});
```

`itemId` 必须等于当前这条的 id，否则整块不显示。电影用电影 id，剧集用剧集 id，单集用这一集的媒体库 id。`title` 必填，最长 24，没有标题整块丢掉。

`rating` 最长 8，原样显示，Harbor 不把它当成数字去算。媒体库这条没有社区评分时，Harbor 把第一个写出 `rating` 的插件放进标题栏那一行星标旁边，这一块里不再重复这个分数。已经有社区评分时，插件的分数留在自己这块里。后面的插件即使也写了 `rating`，也不会再塞进标题栏，仍显示在各自的块里。

`text` 最长 600，前后空白去掉，中间连续空白收成一个空格。媒体库这条没有简介时，Harbor 把第一个写出 `text` 的插件放进标题栏下面的简介，这一块里不再重复这段字。已经有简介时，插件的文字留在自己这块里。和评分一样，只有第一个有文字的插件会补进简介。

`links` 最多 4 个按钮，标签最长 24，地址必须是不带账号的 https，最长 500，点了用系统浏览器打开。http、带账号的地址、过长的地址整条丢掉。

`images` 最多 6 张，排在文字下面，两列或三列。`url` 的规则和海报一样，见「图片」。不合格的地址丢掉。`caption` 最长 40，可以不写，写了就显示在图下面。同一个地址可以出现多次，Harbor 不去重。

`items` 最多 12 张，格式和列表卡片一样，横向排在图片下面。`open: "library"` 并且有合法媒体库 id 时打开媒体库详情，否则打开插件自己的详情。这些卡片也可以标记想看、在看或看过。

用户打开详情时 Harbor 先发 `detail`。插件应在这次事件里调用 `setDetail`。后一次调用覆盖这个插件上一次的块。别的插件各自有自己的一块，按插件启用后的登记顺序往下排。

这块换不了标题栏、海报、播放按钮、演职员、分季、章节和「相似内容」。单集详情也会发 `detail`，也可以放这块内容；点详情上的插件按钮同样收到 `detailAction`。专辑、艺人、播放列表和人物页没有这些按钮，也不会发 `detail`。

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

字段数量不设上限。id 匹配 `^[a-zA-Z0-9_-]{1,32}$`，不能重复，重复的丢掉。标签最长 24，字段说明最长 200，占位符最长 80。不认识的类型会被丢掉。卡片菜单和详情按钮弹出的表单用同样的字段规则。

- `text` 的值最长 200，`textarea` 最长 1000。用户点「保存」或在单行文本按 Enter 才提交，Harbor 弹出「已保存」。地址不合法或记不下来时只提示错误。开关、下拉、多选和滑杆一切换就提交，不再额外提示。动作表单里的多选要等用户点「确定」。
- `origin` 和 `text` 一样，用户点「保存」才提交。值必须是 `http` 或 `https`，只含主机和端口，不能带路径、查询、用户名或密码。公网域名、IPv4（含内网和 `127.0.0.1`）和 `localhost` 可以，链路本地地址 `169.254.*.*` 不行。最多记 4 个。空着保存会清掉已记下的地址。写了路径时这一次不改已记下的地址，字段里仍留着原文，方便改。Harbor 只在用户保存时记下这些地址，插件用 `storageSet` 存自己的配置，存进去不会多出可访问的主机。
- `toggle` 只有 `value` 是 `true` 才是开。一切换就提交。
- `select` 至少要有一个选项，最多 200 个。当前值不在选项里时，会落到第一项。一选择就提交。没有合法选项的字段不会出现。
- `checks` 是多选，选项规则和 `select` 一样。`value` 是已选 id 的数组。不在选项里的丢掉，重复的只留一个，空数组表示都没选。设置里一点就提交。没有合法选项的字段不会出现。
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
- `responseType` 可省略，默认 `text`。`text` 要求正文是 UTF-8，否则是「响应不是文本」。`base64` 把原始字节编成标准 Base64 字符串返回。5MB 限制的是原始字节，不是编码后的字符串。
- `includeHeaders` 可省略，默认 `false`。`false` 时只返回正文。`true` 时返回 `{ status, headers, body }`。`headers` 只保留 `content-type`、`etag`、`last-modified` 和 `set-cookie`。`set-cookie` 是字符串数组，最多 8 条。这时非成功状态也返回这份对象，不再报「请求失败」。`body` 仍按 `responseType` 编码。
- 跳转最多跟随 3 次，下一跳必须仍是 `httpAllow` 里的公网域名，或用户保存过的同一台机器。跳到别的机器会失败。301、302、303 改成 GET，不再带正文。307、308 保持原来的方法。
- `timeoutMs` 可省略，默认 15000。只能是 1000 到 15000 的整数，否则是「参数无效」。这一次请求连同跳转一共只等这么久，超时是「请求超时」。
- 正文最大 5MB，再大是「响应过大」。网络失败、响应过大、跳转失败在两种返回方式下都报错。
- 没写 `includeHeaders` 或它为 `false` 时，不是成功状态的错误是「请求失败: 状态码」。
- 没写 `User-Agent` 时，Harbor 带一个桌面浏览器的。没写 `Referer` 时，设成 `请求协议://你请求的主机/`。`Accept` 默认是 `application/json, text/plain, */*`。

海报里，清单上的公网图片仍然只代拉 https、端口 443。已保存地址上的 http 图片也会代拉，见「图片」。`httpGet` 不负责显示图片。

`harbor.call("httpPost", { url, headers, body, responseType, includeHeaders, timeoutMs })` 需要 `http.post`：

- `url` 的规则和 `httpGet` 相同。保存过的地址可以是内网 IPv4、`127.0.0.1` 或 `localhost`，并带端口。没保存过的 IP 仍然拒绝。
- `body` 是字符串，可省略，最长 16000。有正文且没写 `Content-Type` 时，Harbor 设成 `application/json`。
- `responseType`、`includeHeaders`、`timeoutMs`、请求头、跳转、5MB 和状态码，都和 `httpGet` 一样。

`httpPut` 需要 `http.put`，参数和 `httpPost` 相同。`httpDelete` 需要 `http.delete`，参数也相同；不写 `body` 就是空正文。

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
  page = payload && payload.page > 1 ? payload.page : 1;
  void load(payload && payload.id);
});

harbor.register({
  sidebar: { label: "片单", icon: "clapperboard" },
  page: { title: "片单" },
});

void load("hot");
```

有播放地址时，把 `getPlayInfo` 改成返回 `{ url, headers }`。`headers` 可以不写。是直播就再加 `live: true`。主机名要等于 `httpAllow` 里的某一项，或者是它的子域名。不是直播时，Harbor 会在本机记住播放进度。要让用户下载到本地，清单里加上 `download`，并实现 `getDownloadInfo`，返回和播放一样的直链。
