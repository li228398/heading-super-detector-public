/**
 * 使用频次面板（大纲 3.0 批 0 · 2026-11-16）。
 *
 * 为什么是 Modal 而不是设置分区：跨插件一致性约定 §一 明确「不在设置页加使用频次分区」——
 * 三个插件各加一个分区会与「设置项只减不增」直接冲突。改为一条命令打开本面板。
 *
 * 只读：不做清空/删除（统计价值在于长期积累；需要重置就删 usage-log.json）。
 */
import { App, Modal } from "obsidian";
import {
    USAGE_RANK_WEEKS,
    loadUsageLog,
    rankUsage,
    unusedEntries,
} from "./usage-log";
import { WORD_COUNT_VIEW_TYPE } from "./word-count-view";
import { DUP_BROWSER_VIEW_TYPE } from "./duplicate-browser-view";
import { TASK_VIEW_TYPE } from "./task-view";
import { BOOKMARK_VIEW_TYPE } from "./bookmark-view";
import { FOLDER_OUTLINE_VIEW_TYPE } from "./folder-outline-view";
import { LINK_HEALTH_VIEW_TYPE } from "./link-health-view";
import { MEANINGLESS_LINK_VIEW_TYPE } from "./meaningless-link-view";
import { AUTHOR_VIEW_TYPE } from "./author-utils";
import { BOOK_ENTRY_VIEW_TYPE } from "./book-entry-view";
import { OUTLINE_BOARD_VIEW_TYPE } from "./outline-board-view";

/**
 * 视图类型 → 中文名。只用于本面板展示，不改动任何既有导航文案。
 * 键一律用真实导出的常量（不手写字符串）：手写会随常量改名静默漂移，
 * 「从未点过」列表就会对不上实际记录的 key。
 */
const VIEW_LABEL: Record<string, string> = {
    [WORD_COUNT_VIEW_TYPE]: "大纲字数",
    [DUP_BROWSER_VIEW_TYPE]: "重复大纲浏览器",
    [TASK_VIEW_TYPE]: "任务看板",
    [BOOKMARK_VIEW_TYPE]: "大纲收藏",
    [FOLDER_OUTLINE_VIEW_TYPE]: "书籍大纲",
    [LINK_HEALTH_VIEW_TYPE]: "标题链接健康",
    [MEANINGLESS_LINK_VIEW_TYPE]: "无意义链接",
    [AUTHOR_VIEW_TYPE]: "作者汇总",
    [BOOK_ENTRY_VIEW_TYPE]: "书籍条目",
    [OUTLINE_BOARD_VIEW_TYPE]: "大纲看板",
};

const KIND_LABEL: Record<string, string> = { cmd: "命令", view: "视图" };

export class UsageLogModal extends Modal {
    constructor(app: App, private plugin: any) {
        super(app);
    }

    async onOpen(): Promise<void> {
        const { contentEl } = this;
        contentEl.empty();
        contentEl.createEl("h2", { text: "使用频次" });
        contentEl.createEl("p", {
            text: `近 ${USAGE_RANK_WEEKS} 周你点过的入口。只记入口 id 与时间戳，不采集任何笔记内容。`,
            cls: "setting-item-description",
        });

        const log = await loadUsageLog(this.plugin);
        const rank = rankUsage(log, USAGE_RANK_WEEKS);
        const catalog = this.buildCatalog();
        const labels = new Map(catalog.map((c) => [c.key, c.label]));

        if (rank.length === 0) {
            contentEl.createEl("p", {
                text: "还没有记录。用几天后再来看，就知道哪些入口是真在用的。",
                cls: "setting-item-description",
            });
            return;
        }

        const max = rank[0].count || 1;
        const table = contentEl.createEl("table");
        const thead = table.createEl("thead").createEl("tr");
        for (const h of ["入口", "次数", "最近一次"]) {
            thead.createEl("th", { text: h });
        }
        const tbody = table.createEl("tbody");
        for (const r of rank) {
            const tr = tbody.createEl("tr");
            const nameCell = tr.createEl("td");
            nameCell.createEl("span", { text: labels.get(r.key) ?? r.key });
            nameCell.createEl("span", {
                text: ` ${KIND_LABEL[r.kind] ?? r.kind}`,
                cls: "setting-item-description",
            });
            const bar = nameCell.createEl("div");
            bar.style.height = "3px";
            bar.style.width = `${Math.round((r.count / max) * 100)}%`;
            bar.style.background = "var(--interactive-accent)";
            bar.style.borderRadius = "2px";
            bar.style.marginTop = "4px";
            tr.createEl("td", { text: String(r.count) });
            tr.createEl("td", { text: this.shortTime(r.lastAt) });
        }

        const never = unusedEntries(log, catalog.map((c) => c.key));
        if (never.length > 0) {
            contentEl.createEl("h3", { text: `从未点过（${never.length}）` });
            contentEl.createEl("p", {
                text: "这些是可以考虑砍掉或收进「更多」的候选。",
                cls: "setting-item-description",
            });
            const list = contentEl.createEl("ul");
            for (const key of never.slice(0, 40)) {
                list.createEl("li", { text: labels.get(key) ?? key });
            }
            if (never.length > 40) {
                contentEl.createEl("p", {
                    text: `… 另有 ${never.length - 40} 项未列出`,
                    cls: "setting-item-description",
                });
            }
        }
    }

    onClose(): void {
        this.contentEl.empty();
    }

    /** 全量入口目录：命令从运行时命令表取（自动跟随增删），视图用本地映射。 */
    private buildCatalog(): Array<{ key: string; label: string }> {
        const out: Array<{ key: string; label: string }> = [];
        const prefix = String(this.plugin?.manifest?.id ?? "") + ":";
        const commands = (this.app as any)?.commands?.commands ?? {};
        for (const [fullId, cmd] of Object.entries(commands)) {
            if (!prefix || !fullId.startsWith(prefix)) continue;
            const id = fullId.slice(prefix.length);
            const name = (cmd as { name?: string })?.name ?? id;
            out.push({ key: `cmd:${id}`, label: `命令 · ${name}` });
        }
        for (const [viewType, label] of Object.entries(VIEW_LABEL)) {
            out.push({ key: `view:${viewType}`, label: `视图 · ${label}` });
        }
        return out;
    }

    private shortTime(at: string): string {
        const d = new Date(at);
        if (Number.isNaN(d.getTime())) return at;
        const pad = (n: number) => String(n).padStart(2, "0");
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }
}
