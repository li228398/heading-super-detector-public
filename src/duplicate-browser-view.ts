import {
    ItemView,
    WorkspaceLeaf,
    TFile,
    Notice,
    Menu,
} from "obsidian";
import { HeadingIndex } from "./heading-index";
import { HeadingInfo } from "./types";
import { ConfirmModal } from "./confirm-modal";
import {
    countChineseChars,
    escapeHtml,
    makeKeyboardActivatable,
    enableListArrowNav,
    NOTICE_MS,
} from "./utils";
import { GlobalMergePreviewModal } from "./global-merge-preview";
import { buildHeaderCard, isHeadCollapsed, setHeadCollapsed } from "./header-card";
import { swallow } from './swallow'

export const DUP_BROWSER_VIEW_TYPE = "heading-dup-browser";

/**
 * 全库重复大纲浏览器 — 交互式浏览面板
 * 功能：搜索过滤、排序、忽略、导出、统计总览、批量勾选合并
 */
export class DuplicateBrowserView extends ItemView {
    private headingIndex: HeadingIndex;
    private plugin: any;
    private refreshTimer: ReturnType<typeof setTimeout> | null = null;
    private currentFilter: string = "";
    private currentSort: "count" | "name" = "count";
    /** 顶部统计卡片的类型筛选：all / exact / similar / ignored */
    private activeTypeFilter: "all" | "exact" | "similar" | "ignored" = "all";
    private collapsedState: Map<string, boolean> = new Map();
    private defaultCollapsed: boolean = true;
    private allCollapsed: boolean = false;
    private contentLengthCache: Map<string, number> = new Map();  // "filePath::line" -> charCount（跨刷新保留，避免重复读盘）
    /** 字数标签 DOM 注册表：cacheKey -> 元素列表（预加载完成后就地回填，不重渲染整表） */
    private contentLabelEls: Map<string, HTMLElement[]> = new Map();
    /** Section 级别折叠状态：key = "exact" | "similar" */
    private sectionCollapsed: Map<string, boolean> = new Map([["exact", false], ["similar", false]]);

    /** 批量勾选：title -> 勾选的 HeadingInfo 数组（组内单个标题） */
    private checkedMap: Map<string, HeadingInfo[]> = new Map();
    /** 批量勾选的整组（用于整组忽略）："exact::<title>" 或 "similar::<groupKey>" */
    private checkedGroups: Set<string> = new Set();
    /** 多选模式是否开启（由「多选」按钮触发，默认关闭，复选框隐藏） */
    private multiselectOn: boolean = false;
    /** 批量操作标签 DOM 引用（用于动态更新计数） */
    private batchLabelEl: HTMLElement | null = null;
    /** 批量操作行：仅在有勾选项时显示（平时隐藏，避免按钮堆砌） */
    private batchRowEl: HTMLElement | null = null;
    /** 选择辅助行（全选 / 取消全选 / 全选组）：仅在多选模式开启时显示 */
    private selectRowEl: HTMLElement | null = null;
    /** 多选开关按钮引用（供批量操作后同步按钮态） */
    private multiBtnEl: HTMLElement | null = null;
    /** 渲染令牌：防止异步渲染竞态（多次 refresh 时只采用最后一次） */
    private renderToken: number = 0;

    constructor(leaf: WorkspaceLeaf, headingIndex: HeadingIndex, plugin: any) {
        super(leaf);
        this.headingIndex = headingIndex;
        this.plugin = plugin;
    }

    getViewType(): string {
        return DUP_BROWSER_VIEW_TYPE;
    }

    getDisplayText(): string {
        return "重复大纲";
    }

    getIcon(): string {
        return "search";
    }

    async onOpen(): Promise<void> {
        // ↑↓ 在统计卡 / 分区标题 / 组头 / 文件项之间移动焦点
        enableListArrowNav(this.contentEl);
        this.refresh();
    }

    refresh(): void {
        if (this.refreshTimer) clearTimeout(this.refreshTimer);
        this.refreshTimer = setTimeout(() => this.renderAsync(), 50);
    }

    /** 设置默认折叠状态（由插件主入口调用） */
    setDefaultCollapsed(collapsed: boolean): void {
        this.defaultCollapsed = collapsed;
    }

    private async renderAsync(): Promise<void> {
        const myToken = ++this.renderToken;
        const container = this.containerEl.children[1] as HTMLElement;
        container.empty();
        this.contentLabelEls.clear();
        if (this.multiselectOn) container.classList.add("hdd-multiselect");
        // 注意：不清空 contentLengthCache，保留跨刷新缓存，避免刷新后重新显示"计算中"

        // ========== 头部（2026-11-02 头部卡片化）==========
        // 原来这里是「标题 + 搜索 + 工具行 + 统计面板 + 操作栏 + 选择行 + 批量行」七段平铺，
        // 光第一屏就要占掉大半个侧栏，且没有任何边界与收起能力。
        // 现在：卡头 = 标题 + 重复率摘要 + 多选 / 导出 / 刷新 / 收起 / ⋯；
        //       卡体 = 搜索 + 统计面板；
        //       选择行与批量行留在卡体外（勾选后收起头部也必须还能看到批量按钮）。
        // 下面先把卡体内容拼到临时容器，统计算完后再建卡头搬进去。
        const headBodyWrap = document.createElement("div");

        // 搜索框
        const searchRow = headBodyWrap.createDiv({ cls: "hdd-search-row" });
        const searchInput = searchRow.createEl("input", {
            type: "text",
            placeholder: "搜索标题...",
            cls: "hdd-search-input",
        }) as HTMLInputElement;
        searchInput.value = this.currentFilter;

        let searchTimer: ReturnType<typeof setTimeout> | null = null;
        searchInput.addEventListener("input", () => {
            if (searchTimer) clearTimeout(searchTimer);
            searchTimer = setTimeout(() => {
                this.currentFilter = searchInput.value;
                this.refresh();
            }, 300);
        });

        if (this.currentFilter) {
            searchRow.createEl("button", {
                text: "✕ 清除",
                cls: "hdd-browser-btn",
            }, (btn) => {
                btn.addEventListener("click", () => {
                    this.currentFilter = "";
                    this.refresh();
                });
            });
        }

        // 刷新 / 排序 / 重建索引：刷新与排序进卡头（排序做成两颗带 on 态按钮，替代自建分段控件），
        // 重建索引是「重操作 + 要二次确认」→ 进卡头 ⋯，不放卡面（见下方 moreItems）。

        // ========== 数据统计 ==========
        const { exactGroups, similarGroups, filteredExactCount, filteredSimilarCount } =
            this.headingIndex.getDisplayGroups({
                filter: this.currentFilter || undefined,
                sortBy: this.currentSort,
            });

        const totalExactDups = Array.from(exactGroups.values()).reduce((s, v) => s + v.length, 0);
        const totalSimilarTitles = similarGroups.reduce((s, g) => s + g.size, 0);
        const totalAllHeadings = this.headingIndex.getAllHeadings().length;
        const ignoredCount = this.headingIndex.getIgnoredCount();

        // 统计面板：重复率单独做主指标卡（原 2+2+1 排版留白失衡），其余四项走两列网格
        const stats = headBodyWrap.createDiv({ cls: "hdd-browser-stats" });
        if (exactGroups.size > 0 && totalAllHeadings > 0) {
            const dupRateNum = (totalExactDups / totalAllHeadings) * 100;
            const hero = stats.createDiv({ cls: "hdd-stat-hero" });
            const heroMain = hero.createDiv({ cls: "hdd-stat-hero-main" });
            heroMain.createEl("div", {
                text: `${dupRateNum.toFixed(1)}%`,
                cls: "hdd-stat-num",
            });
            heroMain.createEl("div", { text: "重复率", cls: "hdd-stat-label" });
            heroMain.createEl("div", {
                text: `${totalExactDups} / ${totalAllHeadings} 处重复`,
                cls: "hdd-stat-sub",
            });
            const bar = hero.createDiv({ cls: "hdd-stat-hero-bar" });
            // 进度条按重复率填充（下限 2% 保证可见）
            bar.createDiv({ cls: "hdd-stat-hero-fill" }).style.width =
                `${Math.min(100, Math.max(2, dupRateNum))}%`;
        }
        const statGrid = stats.createDiv({ cls: "hdd-stat-grid" });
        const statCards: [string, string, string][] = [
            [`${exactGroups.size}`, `完全重复组`, "hdd-stat-exact"],
            [`${similarGroups.length}`, `相似标题组`, "hdd-stat-similar"],
            [`${totalAllHeadings}`, `全库标题`, "hdd-stat-info"],
            [`${ignoredCount}`, `已忽略`, "hdd-stat-ignored"],
        ];
        const typeOfCard: Record<string, "exact" | "similar" | "ignored"> = {
            "完全重复组": "exact",
            "相似标题组": "similar",
            "已忽略": "ignored",
        };
        for (const [num, label, cls] of statCards) {
            const card = statGrid.createDiv({ cls: `hdd-stat-card ${cls}` });
            card.createEl("div", { text: num, cls: "hdd-stat-num" });
            card.createEl("div", { text: label, cls: "hdd-stat-label" });
            const mapType = typeOfCard[label];
            if (mapType) {
                card.classList.add("hdd-stat-clickable");
                if (this.activeTypeFilter === mapType) {
                    card.classList.add("is-active-filter");
                }
                card.addEventListener("click", () => {
                    // 再次点击同一类型则取消筛选
                    this.activeTypeFilter =
                        this.activeTypeFilter === mapType ? "all" : mapType;
                    this.refresh();
                });
                // P0 修复：原先只设 role/tabindex/aria-label 却没绑 keydown，
                // 键盘用户能 Tab 聚焦但按 Enter/Space 毫无反应（比不设更糟）。
                makeKeyboardActivatable(card, `按${label}筛选`);
            }
        }

        // ===== 头部卡 =====
        // 摘要刻意压到最短（`3.4% · 2/3 组`）：380 宽侧栏里卡头要同时放下
        // 标题 + 多选 + 导出 + 收起 + ⋯，摘要多两个字就会被挤成省略号。
        // 重复率永远是第一指标（它是"要不要动手清"的唯一判据），组数明细在卡体统计面板里。
        const dupRateShort =
            exactGroups.size > 0 && totalAllHeadings > 0
                ? `${((totalExactDups / totalAllHeadings) * 100).toFixed(1)}%`
                : "—";
        const card = buildHeaderCard(container, {
            cls: "hdd-browser-headcard",
            icon: "list-tree",
            title: "重复大纲浏览器",
            summary: {
                text: `${dupRateShort} · 完全 ${exactGroups.size} / 相似 ${similarGroups.length} 组`,
                title: `重复率 = ${totalExactDups} 处完全重复 / ${totalAllHeadings} 个全库标题；已忽略 ${ignoredCount} 个。展开头部可搜索、按类型筛选、看重复率条`,
            },
            collapsed: isHeadCollapsed(this.plugin, "dupBrowser"),
            onToggleCollapsed: (c) => setHeadCollapsed(this.plugin, "dupBrowser", c),
            bodyCls: "hdd-browser-headbody",
            buildBody: (b) => {
                while (headBodyWrap.firstChild) b.appendChild(headBodyWrap.firstChild);
            },
            more: [
                { label: "刷新列表", icon: "refresh-cw", group: "常用", onClick: () => this.refresh() },
                {
                    label: this.multiselectOn ? "关闭多选" : "开启多选（批量合并/忽略）",
                    icon: "square-check",
                    group: "常用",
                    checked: this.multiselectOn,
                    onClick: () => {
                        this.multiselectOn = !this.multiselectOn;
                        // 多选开关改状态后整页重渲：选择行/批量行都由它决定显隐，
                        // 只改按钮文案会让两行走私（原实现的坑）。
                        container.classList.toggle("hdd-multiselect", this.multiselectOn);
                        this.refresh();
                    },
                },
                // 排序：原先是自建分段控件（各占一块底色），这里统一成复选项
                {
                    label: "按重复次数排序",
                    icon: "bar-chart-2",
                    group: "排序",
                    checked: this.currentSort === "count",
                    onClick: () => {
                        if (this.currentSort === "count") return;
                        this.currentSort = "count";
                        this.refresh();
                    },
                },
                {
                    label: "按标题名称排序",
                    icon: "arrow-down-a-z",
                    group: "排序",
                    checked: this.currentSort === "name",
                    onClick: () => {
                        if (this.currentSort === "name") return;
                        this.currentSort = "name";
                        this.refresh();
                    },
                },
                {
                    label: this.allCollapsed ? "全部展开分组" : "全部折叠分组",
                    icon: this.allCollapsed ? "list-tree" : "list-collapse",
                    group: "分组",
                    onClick: () => {
                        const next = !this.allCollapsed;
                        this.allCollapsed = next;
                        const groups = container.querySelectorAll(".hdd-dup-group");
                        groups.forEach((g) => {
                            const header = g.querySelector(".hdd-group-header");
                            if (header instanceof HTMLElement) {
                                this.setGroupCollapsed(g as HTMLElement, header, next);
                            }
                        });
                    },
                },
                {
                    label: "重建标题索引…",
                    icon: "hammer",
                    group: "维护",
                    onClick: () => {
                        // 重操作加二次确认，避免误触触发全库扫描
                        new ConfirmModal(
                            this.app,
                            "重建标题索引",
                            "将重新扫描全库所有 Markdown 文件的标题，可能需要一些时间。",
                            "开始重建",
                            false,
                            async () => {
                                await this.plugin.rebuildIndex();
                                this.refresh();
                            }
                        ).open();
                    },
                },
            ],
        });

        // 导出是卡面唯一实心主 CTA，直给（自建以便拿事件坐标弹菜单）；
        // 多选开关已移进 ⋯（见上），卡头只剩「标题 + 摘要 + 导出 + 收起 + ⋯」。
        const acts = card.head.querySelector(".hd-hcard-acts") as HTMLElement | null;
        const anchorActs = acts ?? card.head;
        const exportBtn = createEl("button", {
            text: "导出",
            cls: "hd-hbtn is-primary",
            attr: { title: "导出重复标题报告（Markdown / HTML）" },
        });
        exportBtn.addEventListener("click", (e) => {
            const menu = new Menu();
            menu.addItem((item) =>
                item
                    .setTitle("Markdown 报告")
                    .setIcon("file-text")
                    .onClick(() => this.plugin.showAllDuplicates())
            );
            menu.addItem((item) =>
                item
                    .setTitle("HTML 报告")
                    .setIcon("globe")
                    .onClick(() => this.plugin.exportHtmlReport())
            );
            menu.showAtMouseEvent(e as MouseEvent);
        });
        anchorActs.insertBefore(exportBtn, anchorActs.firstChild);

        this.allCollapsed = false;

        // ===== 选择辅助行：仅在多选模式开启时显示 =====
        this.checkedMap.clear();
        const selectRow = container.createDiv({ cls: "hdd-browser-btnrow hdd-select-row" });
        this.selectRowEl = selectRow;
        selectRow.createEl("button", {
            text: "全选",
            cls: "hdd-browser-btn",
        }, (btn) => {
            btn.addEventListener("click", () => this.selectAll(container));
        });
        selectRow.createEl("button", {
            text: "取消全选",
            cls: "hdd-browser-btn",
        }, (btn) => {
            btn.addEventListener("click", () => this.deselectAll(container));
        });
        selectRow.createEl("button", {
            text: "全选组",
            cls: "hdd-browser-btn",
        }, (btn) => {
            btn.addEventListener("click", () => this.selectAllGroups(container));
        });

        // ===== 批量操作行：有勾选项时才显示 =====
        const batchRow = container.createDiv({ cls: "hdd-browser-btnrow hdd-batch-row" });
        this.batchRowEl = batchRow;
        this.batchLabelEl = batchRow.createSpan({
            text: "☐ 批量勾选：",
            cls: "hdd-batch-label",
        });
        batchRow.createEl("button", {
            text: "一键合并勾选",
            cls: "hdd-browser-btn mod-cta",
        }, (btn) => {
            btn.addEventListener("click", () => {
                this.batchMergeChecked().catch((e) => {
                    new Notice("批量合并出错，详情见控制台。");
                    console.error("批量合并错误:", e);
                });
            });
        });
        batchRow.createEl("button", {
            text: "一键忽略勾选",
            cls: "hdd-browser-btn",
        }, (btn) => {
            btn.addEventListener("click", () => this.batchIgnoreChecked());
        });

        // 同步多选按钮态与两行按需显隐
        this.updateBatchLabel();

        // 预加载所有标题的内容字数。
        // 改为「先渲染、后回填」：原先在此 await 全量读盘，导致列表区在预加载期间一片空白
        // （且无任何 loading 态），库一大就像卡死。现在首屏立即渲染，字数异步就地回填。
        const allInfos: HeadingInfo[] = [];
        for (const [, infos] of exactGroups) allInfos.push(...infos);
        void (async () => {
            await this.preloadContentLengths(allInfos);
            // 竞态防护：期间若又触发了刷新，注册表已被清空重建，丢弃本次回填
            if (myToken !== this.renderToken) return;
            this.applyContentLabels();
        })();

        // 竞态防护：若期间又触发了刷新，丢弃本次渲染（避免旧回调把内容画到已重建的容器）
        if (myToken !== this.renderToken) return;

        // ========== 空状态 ==========
        if (exactGroups.size === 0 && similarGroups.length === 0) {
            const empty = container.createDiv({ cls: "hdd-browser-empty" });
            if (this.currentFilter) {
                empty.createEl("div", { text: "🔍", cls: "hdd-empty-icon" });
                empty.createEl("div", {
                    text: `没有找到包含"${this.currentFilter}"的重复标题`,
                    cls: "hdd-empty-title",
                });
                empty.createEl("p", {
                    text: "请尝试其他搜索词或清除搜索。",
                    cls: "hdd-browser-hint",
                });
                // 2026-11-21：空态自己给出口，不用让用户回头去找搜索行的「✕ 清除」
                const clearBtn = empty.createEl("button", { text: "✕ 清空搜索", cls: "hdd-browser-btn" });
                clearBtn.addEventListener("click", () => {
                    this.currentFilter = "";
                    this.refresh();
                });
            } else {
                empty.createEl("div", { text: "✨", cls: "hdd-empty-icon" });
                empty.createEl("div", {
                    text: "没有发现重复或相似的标题",
                    cls: "hdd-empty-title",
                });
                empty.createEl("p", {
                    text: "全库标题状态良好，没有重复项。",
                    cls: "hdd-browser-hint",
                });
            }
            if (ignoredCount > 0) {
                empty.createEl("p", {
                    text: `（${ignoredCount} 个标题已被忽略）`,
                    cls: "hdd-browser-hint",
                });
            }
            this.renderFooter(container);
            return;
        }

        // ========== 滚动区域 ==========
        const scroll = container.createDiv({ cls: "hdd-browser-scroll" });

        // === 完全重复 ===
        const showExact = this.activeTypeFilter === "all" || this.activeTypeFilter === "exact";
        if (exactGroups.size > 0 && showExact) {
            const sectionTitle = scroll.createDiv({ cls: "hdd-section-title hdd-section-exact" });
            const exactCol = this.sectionCollapsed.get("exact") ?? false;
            const exactToggle = sectionTitle.createSpan({ cls: "hdd-section-toggle", text: exactCol ? "▸" : "▾" });
            sectionTitle.createSpan({ text: `🔴 完全重复 (${exactGroups.size} 组)` });

            if (this.currentFilter) {
                sectionTitle.createSpan({
                    text: ` — 搜索: "${this.currentFilter}"`,
                    cls: "hdd-filter-tag",
                });
            }

            const exactGroupContainer = scroll.createDiv({ cls: exactCol ? "hdd-section-collapsed" : "" });
            if (exactCol) exactGroupContainer.style.display = "none";

            // Section 折叠事件
            sectionTitle.addEventListener("click", () => {
                const cur = this.sectionCollapsed.get("exact") ?? false;
                const next = !cur;
                this.sectionCollapsed.set("exact", next);
                exactToggle.textContent = next ? "▸" : "▾";
                exactGroupContainer.style.display = next ? "none" : "";
                sectionTitle.setAttribute("aria-expanded", String(!next));
            });
            makeKeyboardActivatable(sectionTitle, "折叠或展开「完全重复」分区");
            sectionTitle.setAttribute("aria-expanded", String(!exactCol));

            for (const [title, infos] of exactGroups) {
                this.renderExactGroup(exactGroupContainer, title, infos);
            }
        }

        // === 相似组 ===
        const showSimilar = this.activeTypeFilter === "all" || this.activeTypeFilter === "similar";
        if (similarGroups.length > 0 && showSimilar) {
            const sectionTitle = scroll.createDiv({ cls: "hdd-section-title hdd-section-similar" });
            const simCol = this.sectionCollapsed.get("similar") ?? false;
            const simToggle = sectionTitle.createSpan({ cls: "hdd-section-toggle", text: simCol ? "▸" : "▾" });
            sectionTitle.createSpan({ text: `🟠 相似标题组 (${similarGroups.length} 组)` });

            const simGroupContainer = scroll.createDiv({ cls: simCol ? "hdd-section-collapsed" : "" });
            if (simCol) simGroupContainer.style.display = "none";

            // Section 折叠事件
            sectionTitle.addEventListener("click", () => {
                const cur = this.sectionCollapsed.get("similar") ?? false;
                const next = !cur;
                this.sectionCollapsed.set("similar", next);
                simToggle.textContent = next ? "▸" : "▾";
                simGroupContainer.style.display = next ? "none" : "";
                sectionTitle.setAttribute("aria-expanded", String(!next));
            });
            makeKeyboardActivatable(sectionTitle, "折叠或展开「相似标题」分区");
            sectionTitle.setAttribute("aria-expanded", String(!simCol));

            for (const group of similarGroups) {
                this.renderSimilarGroup(simGroupContainer, group);
            }
        }

        // === 已忽略标题 ===
        if (this.activeTypeFilter === "all" || this.activeTypeFilter === "ignored") {
            const ignoredTitles = this.headingIndex.getIgnoredTitles();
            if (ignoredTitles.length > 0 && (this.activeTypeFilter === "ignored" || this.activeTypeFilter === "all")) {
                const sectionTitle = scroll.createDiv({ cls: "hdd-section-title hdd-section-ignored" });
                const igCol = this.sectionCollapsed.get("ignored") ?? false;
                const igToggle = sectionTitle.createSpan({ cls: "hdd-section-toggle", text: igCol ? "▸" : "▾" });
                sectionTitle.createSpan({ text: `⚪ 已忽略标题 (${ignoredTitles.length})` });
                const igContainer = scroll.createDiv({ cls: igCol ? "hdd-section-collapsed" : "" });
                if (igCol) igContainer.style.display = "none";
                sectionTitle.addEventListener("click", () => {
                    const cur = this.sectionCollapsed.get("ignored") ?? false;
                    const next = !cur;
                    this.sectionCollapsed.set("ignored", next);
                    igToggle.textContent = next ? "▸" : "▾";
                    igContainer.style.display = next ? "none" : "";
                    sectionTitle.setAttribute("aria-expanded", String(!next));
                });
                makeKeyboardActivatable(sectionTitle, "折叠或展开「已忽略标题」分区");
                sectionTitle.setAttribute("aria-expanded", String(!igCol));
                for (const t of ignoredTitles) {
                    const row = igContainer.createDiv({ cls: "hdd-ignored-row" });
                    row.createSpan({ text: t, cls: "hdd-ignored-title" });
                    row.createEl("button", {
                        text: "恢复",
                        cls: "hdd-group-btn",
                    }, (btn) => {
                        btn.addEventListener("click", async (e) => {
                            e.stopPropagation();
                            await this.plugin.unignoreHeading(t);
                            this.refresh();
                        });
                    });
                }
            }
        }

        this.renderFooter(container);
    }

    private renderExactGroup(parent: HTMLElement, title: string, infos: HeadingInfo[]): void {
        const group = parent.createDiv({ cls: "hdd-dup-group hdd-exact-group" });

        // 组头（可折叠）— 仅含标题信息，不含操作按钮
        const groupHeader = group.createDiv({ cls: "hdd-group-header" });
        // 组级复选框：勾选即选中整个重复组，用于整组忽略
        const groupCb = groupHeader.createEl("input", {
            type: "checkbox",
            cls: "hdd-group-checkbox",
        }) as HTMLInputElement;
        // M9 修复：刷新重建 DOM 时从 checkedGroups 恢复组勾选态（数据在，但 UI 不恢复会丢勾选）
        groupCb.checked = this.checkedGroups.has(`exact::${title}`);
        groupCb.addEventListener("click", (e) => e.stopPropagation());
        // Space 键会冒泡到组头进而触发折叠，键盘事件必须一并拦住
        groupCb.addEventListener("keydown", (e) => e.stopPropagation());
        groupCb.addEventListener("change", () => {
            const key = `exact::${title}`;
            if (groupCb.checked) this.checkedGroups.add(key);
            else this.checkedGroups.delete(key);
            this.updateBatchLabel();
        });
        const hasUserToggle = this.collapsedState.has(title);
        const isCol = hasUserToggle ? !!this.collapsedState.get(title) : this.defaultCollapsed;
        if (!hasUserToggle) {
            this.collapsedState.set(title, this.defaultCollapsed);
        }

        // 折叠指示器
        const toggle = groupHeader.createSpan({
            cls: "hdd-toggle",
            text: isCol ? "▸" : "▾",
        });
        // 标题与信息胶囊竖排：标题独占一行（长标题不再被胶囊挤压），胶囊在第二行右对齐
        const main = groupHeader.createDiv({ cls: "hdd-group-main" });
        const titleEl = main.createDiv({
            cls: "hdd-group-title",
            attr: { title: title },
        });
        titleEl.innerHTML = this.highlight(title, this.currentFilter);
        const meta = main.createDiv({ cls: "hdd-group-meta" });
        meta.createSpan({
            cls: `hdd-group-count ${infos.length >= 3 ? "count-hot" : "count-warm"}`,
            text: `${infos.length} 处出现`,
        });
        // v2026.11.03：被「单标题条数上限」裁过的组必须显式提示 ——
        // 否则用户会看到"50 处出现"就以为这个标题已经全查过了（真实库实测漏报 718 处）。
        const truncatedTotal = this.headingIndex.getTruncatedCount(title);
        if (truncatedTotal > 0) {
            meta.createSpan({
                cls: "hdd-group-count count-truncated",
                text: `已截断 · 仅显示 ${infos.length} / 共 ${truncatedTotal} 处`,
                attr: {
                    title:
                        `该标题在库里共有 ${truncatedTotal} 处，索引缓存只保留了前 ${infos.length} 处（单标题条数上限）。` +
                        `要看全部请在设置里调大「单标题缓存条数上限」并重建索引。`,
                },
            });
        }
        // 跨文档 vs 同文档：两类重复的处理方式不同（同文档可在文档内直接合并），单列提示
        const distinctFiles = new Set(infos.map(i => i.filePath)).size;
        if (distinctFiles < infos.length) {
            meta.createSpan({
                cls: "hdd-group-count count-samedoc",
                text: `${distinctFiles} 个文件 · 含同文档重复`,
                attr: {
                    title: `有 ${infos.length - distinctFiles} 处重复出现在同一文档内，可在文档内直接合并`,
                },
            });
        } else {
            meta.createSpan({
                cls: "hdd-group-count",
                text: `${distinctFiles} 个文件`,
            });
        }
        // 完全重复：100% 相似徽标（红色），与相似组橙色百分比形成视觉分级
        meta.createSpan({
            cls: "hdd-similarity-badge hdd-sim-100",
            text: "100%",
            attr: { title: "标题完全一致" },
        });
        // F4-1：把索引已产出的判据接进组卡，并给出原始标题对照
        this.renderDuplicateReason(group, infos[0]?.coreTitle ?? title, infos.map(i => i.original));

        // 操作按钮行 — 独立于标题行，放在展开体内部顶部
        const actionBar = group.createDiv({ cls: "hdd-group-actions-row" });
        actionBar.createEl("button", {
            text: "对比",
            cls: "hdd-group-btn",
            attr: { title: "对比这组重复标题的正文差异" },
        }, (btn) => {
            btn.addEventListener("click", (e) => {
                e.stopPropagation();
                this.openDiffForGroup(title, infos);
            });
        });
        actionBar.createEl("button", {
            text: "合并",
            cls: "hdd-group-btn mod-cta",
            attr: { title: "智能合并这组重复标题下的内容（保留全部正文）" },
        }, (btn) => {
            btn.addEventListener("click", (e) => {
                e.stopPropagation();
                this.openMergeForGroup(title, infos);
            });
        });
        if (infos.length >= 3) {
            actionBar.createEl("button", {
                text: "全局合并",
                cls: "hdd-group-btn",
                attr: { title: "只读预览这组全部出现位置的并集去重（3 处及以上可用）" },
            }, (btn) => {
                btn.addEventListener("click", (e) => {
                    e.stopPropagation();
                    new GlobalMergePreviewModal(this.app, this.headingIndex, [infos[0].coreTitle]).open();
                });
            });
        }
        actionBar.createEl("button", {
            text: "忽略",
            cls: "hdd-group-btn",
            attr: { title: "忽略这个标题（不再检测其重复）" },
        }, (btn) => {
            btn.addEventListener("click", (e) => {
                e.stopPropagation();
                this.confirmIgnore(
                    `《${title}》`,
                    `将忽略标题《${title}》的全部 ${infos.length} 处出现，之后不再参与重复检测。可在「设置 → 已忽略标题」中恢复。`,
                    () => void this.ignoreGroup(title, infos)
                );
            });
        });

        // 展开体
        const body = group.createDiv({ cls: "hdd-group-body" });
        if (isCol) {
            body.style.display = "none";
            actionBar.style.display = "none";
        }

        // 同一文档内出现多次时，路径完全相同，需要额外标记才能区分是哪一处
        const fileOccurrences = new Map<string, number>();
        for (const i of infos) {
            fileOccurrences.set(i.filePath, (fileOccurrences.get(i.filePath) ?? 0) + 1);
        }

        const fileList = body.createEl("ul", { cls: "hdd-file-list" });
        for (const info of infos) {
            this.renderFileItem(fileList, info, fileOccurrences, title);
        }

        // 折叠切换
        groupHeader.addEventListener("click", () => {
            const curState = this.collapsedState.get(title);
            const next = !curState;
            this.collapsedState.set(title, next);
            body.style.display = next ? "none" : "block";
            actionBar.style.display = next ? "none" : "flex";
            toggle.textContent = next ? "▸" : "▾";
            groupHeader.setAttribute("aria-expanded", String(!next));
        });
        makeKeyboardActivatable(groupHeader, `折叠或展开重复组：${title}`);
    }

    /** 程序化折叠/展开一个重复组（供"全部折叠/展开"按钮使用） */
    private setGroupCollapsed(group: HTMLElement, header: HTMLElement, collapsed: boolean): void {
        const body = group.querySelector(".hdd-group-body") as HTMLElement | null;
        const actionBar = group.querySelector(
            ".hdd-group-actions-row"
        ) as HTMLElement | null;
        const toggle = header.querySelector(".hdd-toggle") as HTMLElement | null;
        if (body) body.style.display = collapsed ? "none" : "block";
        if (actionBar) actionBar.style.display = collapsed ? "none" : "flex";
        if (toggle) toggle.textContent = collapsed ? "▸" : "▾";
    }


    /** F4-1：把 getDuplicateReason() 已产出的判据接进组卡，并列原始标题方便误报自查。 */
    private renderDuplicateReason(parent: HTMLElement, coreTitle: string, originals: string[], isSimilar = false): void {
        const reason = this.headingIndex.getDuplicateReason(coreTitle);
        const uniq = Array.from(new Set(originals.filter(Boolean)));
        if (!reason.text && uniq.length < 2) return;
        const box = parent.createEl("details", { cls: "hdd-dup-reason" });
        box.createEl("summary", {
            text: isSimilar ? "为什么算相似 · 原始标题对照" : "为什么算重复 · 原始标题对照",
        });
        if (reason.text) box.createDiv({ cls: "hdd-dup-reason-text", text: reason.text });
        if (uniq.length >= 2) {
            const list = box.createDiv({ cls: "hdd-dup-reason-originals" });
            list.createDiv({ cls: "hdd-dup-reason-label", text: "原始标题：" });
            for (const t of uniq.slice(0, 6)) {
                list.createDiv({ cls: "hdd-dup-reason-original", text: t });
            }
            if (uniq.length > 6) {
                list.createDiv({ cls: "hdd-dup-reason-label", text: `…另有 ${uniq.length - 6} 个` });
            }
        }
    }

    private renderSimilarGroup(parent: HTMLElement, group: Set<string>): void {
        const groupDiv = parent.createDiv({ cls: "hdd-dup-group hdd-similar-group" });
        const titles = Array.from(group);
        const groupKey = titles.join("||");

        // 组头
        const groupHeader = groupDiv.createDiv({ cls: "hdd-group-header" });
        // 组级复选框：勾选即选中整个相似组（含组内所有相似标题），用于整组忽略
        const groupCb = groupHeader.createEl("input", {
            type: "checkbox",
            cls: "hdd-group-checkbox",
        }) as HTMLInputElement;
        // M9 修复：刷新重建 DOM 时从 checkedGroups 恢复组勾选态
        groupCb.checked = this.checkedGroups.has(`similar::${groupKey}`);
        groupCb.addEventListener("click", (e) => e.stopPropagation());
        // Space 键会冒泡到组头进而触发折叠，键盘事件必须一并拦住
        groupCb.addEventListener("keydown", (e) => e.stopPropagation());
        groupCb.addEventListener("change", () => {
            const key = `similar::${groupKey}`;
            if (groupCb.checked) this.checkedGroups.add(key);
            else this.checkedGroups.delete(key);
            this.updateBatchLabel();
        });
        const hasUserToggle = this.collapsedState.has(groupKey);
        const isCol = hasUserToggle ? !!this.collapsedState.get(groupKey) : this.defaultCollapsed;
        if (!hasUserToggle) {
            this.collapsedState.set(groupKey, this.defaultCollapsed);
        }
        const toggle = groupHeader.createSpan({
            cls: "hdd-toggle",
            text: isCol ? "▸" : "▾",
        });
        const titleStr = titles.slice(0, 3).join(", ");
        // 与完全重复组保持一致的排版：标题独占一行，胶囊右对齐于第二行
        const main = groupHeader.createDiv({ cls: "hdd-group-main" });
        const titleSpan = main.createDiv({
            cls: "hdd-group-title",
            attr: { title: titles.join(", ") },
        });
        titleSpan.innerHTML = this.highlight(titleStr, this.currentFilter) +
            (titles.length > 3 ? ` +${titles.length - 3} 更多` : "");
        const meta = main.createDiv({ cls: "hdd-group-meta" });
        meta.createSpan({
            cls: "hdd-group-count",
            text: `${titles.length} 个相似标题`,
        });
        // 相似度百分比徽标（橙色），反映组内标题两两最大相似度
        const simPct = this.groupMaxSimilarity(titles);
        meta.createSpan({
            cls: "hdd-similarity-badge hdd-sim-pct",
            text: `≈${simPct}%`,
            attr: { title: `组内标题最高相似度约 ${simPct}%` },
        });
        // F4-1：相似组也给判据 + 原始标题对照
        this.renderDuplicateReason(groupDiv, this.headingIndex.computeCoreTitle(titles[0]), titles, true);

        // 展开体
        const body = groupDiv.createDiv({ cls: "hdd-group-body" });
        if (isCol) body.style.display = "none";

        for (const title of titles) {
            const headingInfos = this.headingIndex.getExactDuplicates(title);
            if (headingInfos.length === 0) continue;

            const subGroup = body.createDiv({ cls: "hdd-similar-subgroup" });
            const subTitle = subGroup.createDiv({ cls: "hdd-similar-subtitle" });
            const subMain = subTitle.createDiv({ cls: "hdd-group-main" });
            const subText = subMain.createSpan({
                cls: "hdd-group-title hdd-similar-title-text",
                attr: { title: title },
            });
            subText.innerHTML = this.highlight(title, this.currentFilter);
            const subMeta = subMain.createDiv({ cls: "hdd-group-meta" });
            subMeta.createSpan({
                text: `${headingInfos.length} 个文件`,
                cls: "hdd-group-count",
            });
            // v2026.11.03：相似组内的标题同样受「单标题条数上限」影响，一并标出
            const subTruncated = this.headingIndex.getTruncatedCount(title);
            if (subTruncated > 0) {
                subMeta.createSpan({
                    cls: "hdd-group-count count-truncated",
                    text: `已截断 · 共 ${subTruncated} 处`,
                    attr: {
                        title:
                            `该标题在库里共有 ${subTruncated} 处，索引缓存只保留了前 ${headingInfos.length} 处（单标题条数上限）。` +
                            `要看全部请在设置里调大「单标题缓存条数上限」并重建索引。`,
                    },
                });
            }

            // 子项操作按钮 — 独立行
            const subActions = subGroup.createDiv({ cls: "hdd-group-actions-row hdd-sub-actions" });
            subActions.createEl("button", {
                text: "对比",
                cls: "hdd-group-btn",
                attr: { title: "对比这组重复标题的正文差异" },
            }, (btn) => {
                btn.addEventListener("click", (e) => {
                    e.stopPropagation();
                    this.openDiffForGroup(title, headingInfos);
                });
            });
            subActions.createEl("button", {
                text: "合并",
                cls: "hdd-group-btn mod-cta",
                attr: { title: "智能合并这组重复标题下的内容（保留全部正文）" },
            }, (btn) => {
                btn.addEventListener("click", (e) => {
                    e.stopPropagation();
                    this.openMergeForGroup(title, headingInfos);
                });
            });
            subActions.createEl("button", {
                text: "忽略",
                cls: "hdd-group-btn",
                attr: { title: "忽略这个标题（不再检测其重复）" },
            }, (btn) => {
                btn.addEventListener("click", (e) => {
                    e.stopPropagation();
                    this.confirmIgnore(
                        `《${title}》`,
                        `将忽略标题《${title}》，之后不再参与重复检测。可在「设置 → 已忽略标题」中恢复。`,
                        () => void this.ignoreSingle(title)
                    );
                });
            });

            // 同一文档内出现多次时路径相同，需额外标记以便区分
            const subFileOccurrences = new Map<string, number>();
            for (const i of headingInfos) {
                subFileOccurrences.set(i.filePath, (subFileOccurrences.get(i.filePath) ?? 0) + 1);
            }

            const fileList = subGroup.createEl("ul", { cls: "hdd-file-list" });
            for (const info of headingInfos) {
                this.renderFileItem(fileList, info, subFileOccurrences);
            }
        }

        // 折叠切换
        groupHeader.addEventListener("click", () => {
            const curState = this.collapsedState.get(groupKey);
            const next = !curState;
            this.collapsedState.set(groupKey, next);
            body.style.display = next ? "none" : "block";
            toggle.textContent = next ? "▸" : "▾";
            groupHeader.setAttribute("aria-expanded", String(!next));
        });
        makeKeyboardActivatable(groupHeader, "折叠或展开相似标题组");
    }

    private renderFooter(container: HTMLElement): void {
        const footer = container.createDiv({ cls: "hdd-browser-footer" });
        const totalHeadings = this.headingIndex.getAllHeadings().length;
        const totalFiles = this.app.vault.getMarkdownFiles().length;
        footer.createEl("span", {
            text: `总计: ${totalHeadings} 个标题 / ${totalFiles} 个文件`,
            cls: "hdd-browser-footer-text",
        });

        // 已忽略标题管理入口
        const ignoredCount = this.headingIndex.getIgnoredCount();
        if (ignoredCount > 0) {
            const hintLink = footer.createEl("span", {
                text: `  |  ${ignoredCount} 个标题已忽略 — 点击管理`,
                cls: "hdd-browser-footer-link",
            });
            hintLink.addEventListener("click", () => {
                // 打开设置页并跳转到本插件
                (this.app as any).setting?.open();
                (this.app as any).setting?.openTabById?.("heading-duplicate-detector");
            });
        }
    }

    // ===== 导航 =====

    private navigateToHeading(info: HeadingInfo): void {
        const file = this.app.vault.getAbstractFileByPath(info.filePath);
        if (!(file instanceof TFile)) {
            new Notice(`找不到文件: ${info.filePath}`);
            return;
        }

        this.app.workspace.getLeaf("tab").openFile(file, {
            eState: { rename: "auto" },
        }).then(() => {
            const editor = this.app.workspace.activeEditor?.editor;
            if (editor) {
                editor.setCursor({ line: info.position.startLine, ch: 0 });
                editor.scrollIntoView({
                    from: { line: info.position.startLine, ch: 0 },
                    to: { line: info.position.startLine, ch: 0 },
                }, true);
            }
        });
    }

    private openDiffForGroup(title: string, infos: HeadingInfo[]): void {
        // 直接用渲染时已取到的真实多文件列表（exactGroups / similar 子组），
        // 不再二次走 getAllRelated：避免相似组单文件被判"需要至少 2 处"的误报，
        // 也避免把不相关的相似标题混进来。
        if (!infos || infos.length < 2) {
            new Notice("没有找到可对比的重复标题（需要至少 2 处出现）。");
            return;
        }
        this.plugin.openDirectContentDiff(infos);
    }

    private openMergeForGroup(title: string, infos: HeadingInfo[]): void {
        if (!infos || infos.length < 2) {
            new Notice("没有找到可合并的重复标题（需要至少 2 处出现）。");
            return;
        }
        // 显示预览后合并（不依赖光标位置）
        this.plugin.mergeExporter.previewAndMerge(infos[0], infos);
    }

    /**
     * 渲染重复浏览器中的单条文档项（主组 / 子组共用）。
     * 布局：复选框（可选）+ 主内容区（上行为 Hn 徽标 + 文件名，下行为行号 + 字数）。
     * 文件名显示为 basename（悬停可看完整路径），最多两行截断；同文档多处重复保留 is-same-doc 标记。
     */
    private renderFileItem(
        parent: HTMLElement,
        info: HeadingInfo,
        fileOccurrences: Map<string, number>,
        groupTitle?: string
    ): void {
        const li = parent.createEl("li", { cls: "hdd-file-item" });
        if ((fileOccurrences.get(info.filePath) ?? 0) > 1) {
            li.classList.add("is-same-doc");
        }

        // 复选框：仅在主组渲染时传入 groupTitle
        const cb = groupTitle
            ? (li.createEl("input", { type: "checkbox", cls: "hdd-checkbox" }) as HTMLInputElement)
            : null;
        if (cb) {
            const t = groupTitle!;
            cb.checked = !!this.checkedMap
                .get(t)
                ?.some((i) => i.filePath === info.filePath && i.position.startLine === info.position.startLine);
            cb.addEventListener("change", () => {
                if (cb.checked) {
                    const list = this.checkedMap.get(t);
                    if (list) list.push(info);
                    else this.checkedMap.set(t, [info]);
                } else {
                    const list = this.checkedMap.get(t);
                    if (list) {
                        const idx = list.findIndex(
                            (i) => i.filePath === info.filePath && i.position.startLine === info.position.startLine
                        );
                        if (idx >= 0) list.splice(idx, 1);
                        if (list.length === 0) this.checkedMap.delete(t);
                    }
                }
                this.updateBatchLabel();
            });
        }

        const main = li.createDiv({ cls: "hdd-file-main" });
        const top = main.createDiv({ cls: "hdd-file-top" });
        top.createSpan({
            text: `H${info.level}`,
            cls: "hdd-level-badge",
            attr: { title: `大纲等级 H${info.level}` },
        });
        const fileName = info.filePath.split("/").pop() ?? info.filePath;
        top.createSpan({
            text: fileName,
            cls: "hdd-file-path",
            attr: { title: info.filePath },
        });

        const bottom = main.createDiv({ cls: "hdd-file-bottom" });
        bottom.createSpan({
            text: `第 ${info.position.startLine + 1} 行`,
            cls: "hdd-file-line hdd-file-loc",
        });
        this.createContentLabelEl(bottom, info);

        li.setAttribute("role", "button");
        li.setAttribute("tabindex", "0");
        li.setAttribute("aria-label", `跳转到 ${info.filePath} 第 ${info.position.startLine + 1} 行`);
        const handleActivate = (e?: Event) => {
            if (e) {
                const target = e.target as HTMLElement;
                if (target.tagName === "INPUT") return;
            }
            this.navigateToHeading(info);
            li.classList.remove("hdd-flash");
            void li.offsetWidth;
            li.classList.add("hdd-flash");
        };
        li.addEventListener("click", handleActivate);
        li.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleActivate(e);
            }
        });
    }

    /** 单条忽略的二次确认：忽略会写入长期忽略列表，误点后需到设置里手动恢复 */
    private confirmIgnore(name: string, message: string, onOk: () => void): void {
        new ConfirmModal(this.app, `忽略标题 ${name}`, message, "确认忽略", true, onOk).open();
    }

    private async ignoreGroup(title: string, infos: HeadingInfo[]): Promise<void> {
        await this.plugin.ignoreHeading(infos[0]);
        this.refresh();
    }

    private async ignoreSingle(title: string): Promise<void> {
        const infos = this.headingIndex.getExactDuplicates(title);
        if (infos.length > 0) {
            await this.plugin.ignoreHeading(infos[0]);
            this.refresh();
        }
    }

    // ===== 内容字数 =====

    private getContentLabel(info: HeadingInfo): string {
        const cacheKey = `${info.filePath}::${info.position.startLine}`;
        const cached = this.contentLengthCache.get(cacheKey);
        if (cached !== undefined) {
            return `${cached} 字`;
        }
        // 未缓存时不显示"计算中"（会误导用户以为仍在加载），用占位符，preload 后由 applyContentLabels 回填
        return "—";
    }

    /** 创建字数标签并登记，供预加载完成后就地回填（避免重渲染整表、丢失滚动位置与勾选态） */
    private createContentLabelEl(parent: HTMLElement, info: HeadingInfo): void {
        const key = `${info.filePath}::${info.position.startLine}`;
        const el = parent.createSpan({ cls: "hdd-file-line" });
        el.textContent = this.getContentLabel(info);
        const list = this.contentLabelEls.get(key);
        if (list) list.push(el);
        else this.contentLabelEls.set(key, [el]);
    }

    /** 把已缓存的字数回填到本次渲染出的所有标签 */
    private applyContentLabels(): void {
        for (const [key, els] of this.contentLabelEls) {
            const v = this.contentLengthCache.get(key);
            if (v === undefined) continue;
            const text = `${v} 字`;
            for (const el of els) el.textContent = text;
        }
    }

    private async preloadContentLengths(infos: HeadingInfo[]): Promise<void> {
        // 按文件分组，减少读取次数；先过滤已缓存项
        const fileGroups = new Map<string, HeadingInfo[]>();
        for (const info of infos) {
            const cacheKey = `${info.filePath}::${info.position.startLine}`;
            if (this.contentLengthCache.has(cacheKey)) continue;
            const list = fileGroups.get(info.filePath);
            if (list) list.push(info);
            else fileGroups.set(info.filePath, [info]);
        }
        if (fileGroups.size === 0) return;

        const app = this.app;
        const jobs: Promise<void>[] = [];
        for (const [filePath, groupInfos] of fileGroups) {
            const file = app.vault.getAbstractFileByPath(filePath);
            if (!(file instanceof TFile)) continue;
            // 并发读取（带超时），避免串行 await 阻塞导致浏览器卡顿
            jobs.push(
                (async () => {
                    let timer: ReturnType<typeof setTimeout> | undefined;
                    const timeout = new Promise<null>((resolve) => {
                        timer = setTimeout(() => resolve(null), 4000);
                    });
                    try {
                        const content = await Promise.race([app.vault.read(file), timeout]);
                        if (content == null) return;
                        const lines = content.split("\n");
                        for (const info of groupInfos) {
                            const cacheKey = `${info.filePath}::${info.position.startLine}`;
                            const startLine = (info.contentRange?.startLine ?? info.position.startLine) + 1;
                            const endLine = info.contentRange?.endLine ?? lines.length - 1;
                            const text = lines.slice(startLine, endLine + 1).join("\n");
                            this.contentLengthCache.set(cacheKey, countChineseChars(text));
                        }
                    } catch (e) {
                      // 文件读取失败时跳过
                      swallow('duplicate-browser-view:silent', e)
                    } finally {
                        if (timer) clearTimeout(timer);
                    }
                })()
            );
        }
        // M9 修复：原 `await Promise.all(jobs)` 会同时发起全部文件的 vault.read，
        // 大库（数百文件）下瞬时并发读盘可能触发资源/速率限制。改为分批并发（上限 8）。
        const CONCURRENCY = 8;
        for (let i = 0; i < jobs.length; i += CONCURRENCY) {
            const batch = jobs.slice(i, i + CONCURRENCY);
            await Promise.all(batch);
        }
    }

    // ===== 批量操作 =====

    private updateBatchLabel(): void {
        // 多选按钮态与两行的按需显隐统一在此同步
        if (this.multiBtnEl) {
            this.multiBtnEl.textContent = this.multiselectOn ? "✓ 多选" : "多选";
            // 2026-11-02：多选按钮搬进头部卡后改用组件统一的开启态类（is-on），
            // 旧的 is-active 在本组件里没有对应样式，留着等于"看不出开着"。
            this.multiBtnEl.classList.toggle("is-on", this.multiselectOn);
        }
        if (this.selectRowEl) {
            this.selectRowEl.style.display = this.multiselectOn ? "flex" : "none";
        }
        if (!this.batchLabelEl) return;
        const groupCount = this.checkedGroups.size;
        let itemCount = 0;
        for (const [, infos] of this.checkedMap) {
            itemCount += infos.length;
        }
        const total = groupCount + itemCount;
        // 无勾选项时隐藏整行批量操作，避免按钮常驻堆砌
        if (this.batchRowEl) {
            this.batchRowEl.style.display = total > 0 ? "flex" : "none";
        }
        if (total > 0) {
            const parts: string[] = [];
            if (groupCount > 0) parts.push(`${groupCount} 个组`);
            if (itemCount > 0) parts.push(`${itemCount} 个标题`);
            this.batchLabelEl.textContent = `☑ 已勾选 ${parts.join(" + ")}：`;
        } else {
            this.batchLabelEl.textContent = `☐ 批量勾选：`;
        }
    }

    private selectAll(container: HTMLElement): void {
        this.multiselectOn = true;
        container.classList.add("hdd-multiselect");
        const checkboxes = container.querySelectorAll<HTMLInputElement>(".hdd-checkbox");
        checkboxes.forEach((cb) => {
            if (!cb.checked) {
                cb.checked = true;
                cb.dispatchEvent(new Event("change"));
            }
        });
        this.updateBatchLabel();
    }

    private selectAllGroups(container: HTMLElement): void {
        this.multiselectOn = true;
        container.classList.add("hdd-multiselect");
        const groupCbs = container.querySelectorAll<HTMLInputElement>(".hdd-group-checkbox");
        groupCbs.forEach((cb) => {
            if (!cb.checked) {
                cb.checked = true;
                cb.dispatchEvent(new Event("change"));
            }
        });
        this.updateBatchLabel();
    }

    private deselectAll(container: HTMLElement): void {
        this.multiselectOn = false;
        container.classList.remove("hdd-multiselect");
        const checkboxes = container.querySelectorAll<HTMLInputElement>(".hdd-checkbox");
        checkboxes.forEach((cb) => {
            if (cb.checked) {
                cb.checked = false;
                cb.dispatchEvent(new Event("change"));
            }
        });
        const groupCbs = container.querySelectorAll<HTMLInputElement>(".hdd-group-checkbox");
        groupCbs.forEach((cb) => {
            if (cb.checked) {
                cb.checked = false;
                cb.dispatchEvent(new Event("change"));
            }
        });
        this.updateBatchLabel();
    }

    /**
     * 一键合并所有勾选项。
     *
     * P0-2 修复：
     *  1) 原先完全没有二次确认 —— 批量合并会把多处正文替换成链接（等于删段），误点代价不可逆；
     *  2) 原先用 Promise.all 并发跑每一组，而每组内部是 read → splice → modify，
     *     多个组落在同一文档时会互相覆盖各自的旧快照 → 静默丢正文。
     * 现在：先弹确认列出将被改动的文档，再严格串行执行，逐组捕获错误不中断整批。
     */
    private async batchMergeChecked(): Promise<void> {
        if (this.checkedMap.size === 0 && this.checkedGroups.size === 0) {
            new Notice("请先勾选要合并的重复组（组头复选框）或标题。");
            return;
        }

        // 收集待合并的组：以 coreTitle 为键去重，避免整组 + 单标题重复合并
        const mergeTargets = new Map<string, HeadingInfo[]>();
        const pushTarget = (key: string, infos: HeadingInfo[]): void => {
            if (!infos || infos.length < 2) return;
            if (!mergeTargets.has(key)) mergeTargets.set(key, infos);
        };

        // 1) 勾选的整组（组头复选框）：完全重复组 / 相似组的全部标题
        for (const key of this.checkedGroups) {
            if (key.startsWith("exact::")) {
                const title = key.slice("exact::".length);
                pushTarget(title, this.headingIndex.getExactDuplicates(title));
            } else if (key.startsWith("similar::")) {
                const groupKey = key.slice("similar::".length);
                for (const title of groupKey.split("||")) {
                    pushTarget(title, this.headingIndex.getExactDuplicates(title));
                }
            }
        }

        // 2) 勾选的组内单个标题（兼容现有逻辑）
        for (const [title, infos] of this.checkedMap) {
            pushTarget(title, infos);
        }

        if (mergeTargets.size === 0) {
            new Notice("没有可合并的组（每组至少需要 2 个文件）。");
            return;
        }

        // 汇总将被改写的文档（每组信息来源的全部文件），用于确认弹窗
        const affectedFiles = new Set<string>();
        for (const infos of mergeTargets.values()) {
            for (const info of infos) affectedFiles.add(info.filePath);
        }
        const landing = this.plugin.settings?.mergeLanding ?? "inplace";
        const preview = Array.from(affectedFiles)
            .slice(0, 8)
            .map(p => p.split("/").pop() ?? p)
            .join("、");
        const tail = affectedFiles.size > 8 ? ` 等 ${affectedFiles.size} 个文档` : "";

        const ok = await new Promise<boolean>((resolve) => {
            new ConfirmModal(
                this.app,
                "批量合并前确认",
                `即将合并 ${mergeTargets.size} 组重复标题，涉及 ${affectedFiles.size} 个文档（${preview}${tail}）。` +
                (landing === "inplace"
                    ? "就地合并会把重复段落替换为指向主文档的链接，原正文段落将被覆盖。"
                    : "将在库中新建合并审核文件。") +
                "改写前会自动备份到库内 .hdd-backups/ 目录，但改写本身不可撤销。",
                `确认合并 ${mergeTargets.size} 组`,
                true,
                () => resolve(true),
                () => resolve(false)
            ).open();
        });
        if (!ok) {
            new Notice("已取消批量合并，未改动任何文档", NOTICE_MS.important);
            return;
        }

        // 严格串行：同文档的多个组必须基于前一组写回后的最新内容继续处理
        const total = mergeTargets.size;
        let done = 0;
        let failed = 0;
        // 进度反馈：串行合并期间给出「第 x/N」，否则大批量时界面毫无变化，容易以为卡死
        const progress = new Notice(`正在合并 1/${total} 组...`, 0);
        const shortTitle = (s: string): string => (s.length > 16 ? `${s.slice(0, 16)}…` : s);
        let idx = 0;
        // 整批共用一个撤销记录：否则每组各自定稿，"撤销上一次合并"只会回退最后一组，
        // 用户却以为撤销了整批 —— 那比不能撤销更危险。
        this.plugin.mergeExporter?.beginBatchUndo?.();
        try {
            for (const [, infos] of mergeTargets) {
                idx++;
                progress.setMessage(
                    `正在合并 ${idx}/${total} 组：${shortTitle(infos[0]?.original ?? "")}`
                );
                try {
                    await this.plugin.mergeExporter.mergeHeading(infos[0], infos);
                    done++;
                } catch (e) {
                    failed++;
                    console.error("批量合并失败:", e);
                }
            }
        } finally {
            this.plugin.mergeExporter?.endBatchUndo?.();
        }
        progress.hide();

        new Notice(
            failed === 0
                ? `已批量合并 ${done} 组重复标题！`
                : `批量合并完成 ${done} 组，失败 ${failed} 组（详见控制台）`,
            6000
        );
        this.checkedGroups.clear();
        this.checkedMap.clear();
        this.updateBatchLabel();
        this.refresh();
    }

    private async batchIgnoreChecked(): Promise<void> {
        const ignorePromises: Promise<void>[] = [];
        const seenCoreTitles = new Set<string>();

        // 同一个 coreTitle 只忽略一次；已忽略的跳过
        const tryIgnore = (infos: HeadingInfo[]): void => {
            const coreTitle = infos[0]?.coreTitle;
            if (!coreTitle || seenCoreTitles.has(coreTitle)) return;
            if (this.headingIndex.isIgnored(coreTitle)) return;
            seenCoreTitles.add(coreTitle);
            ignorePromises.push(this.plugin.ignoreHeading(infos[0]));
        };

        // 1) 勾选的整组：完全重复组（单 title）或 相似组（含多个 title）
        for (const key of this.checkedGroups) {
            if (key.startsWith("exact::")) {
                const title = key.slice("exact::".length);
                const infos = this.headingIndex.getExactDuplicates(title);
                if (infos.length > 0) tryIgnore(infos);
            } else if (key.startsWith("similar::")) {
                const groupKey = key.slice("similar::".length);
                for (const title of groupKey.split("||")) {
                    const infos = this.headingIndex.getExactDuplicates(title);
                    if (infos.length > 0) tryIgnore(infos);
                }
            }
        }

        // 2) 勾选的组内单个标题（兼容现有逻辑）
        for (const [, infos] of this.checkedMap) {
            tryIgnore(infos);
        }

        if (ignorePromises.length === 0) {
            new Notice("请先勾选要忽略的重复组（组头复选框）或标题。");
            return;
        }

        await Promise.all(ignorePromises);
        new Notice(`已批量忽略 ${ignorePromises.length} 个标题组！可在 设置 → 已忽略标题 中管理。`);
        this.checkedGroups.clear();
        this.checkedMap.clear();
        this.updateBatchLabel();
        this.refresh();
    }

    async onClose(): Promise<void> {
        if (this.refreshTimer) {
            clearTimeout(this.refreshTimer);
        }
    }

    /**
     * 把 query 命中片段包 <mark> 高亮（搜索词为空或纯空白时原样返回）。
     * 先对文本做 HTML 转义，避免标题/文件名中的 HTML 被当作标签注入（XSS 防护）。
     */
    private highlight(text: string, query: string): string {
        const safe = escapeHtml(text);
        const q = query.trim();
        if (!q) return safe;
        // 转义正则特殊字符，避免搜索含 . * ( 等时报错
        const esc = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        try {
            const re = new RegExp(`(${esc})`, "gi");
            return safe.replace(re, "<mark>$1</mark>");
        } catch {
            return safe;
        }
    }

    /** 计算相似组里各标题两两之间的最大相似度（百分比，0-100），用于组头提示 */
    private groupMaxSimilarity(titles: string[]): number {
        let max = 0;
        for (let i = 0; i < titles.length; i++) {
            for (let j = i + 1; j < titles.length; j++) {
                const s = this.headingIndex.getSimilarity(titles[i], titles[j]);
                if (s > max) max = s;
            }
        }
        return Math.round(max * 100);
    }
}
