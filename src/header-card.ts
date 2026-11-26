// 视图「头部卡」（2026-11-02，从「更好的仓库」同款组件移植）
//
// 由来：本插件八个视图的顶部各长各的 —— 任务板 4 行平铺、重复浏览器 ≥6 行、
// 书籍大纲 3~4 行、收藏面板「标题栏 + 工具行 + 问题区」三段。共同毛病是：
//   ① 头部**没有边界**，和下面的卡片流不是一个物种；
//   ② 头部里有「读了有用、点了没用」的信息块（趋势柱 / 重复率 / 篇节字数），
//      却和搜索框、筛选按钮挤在同一片背景上，谁都不突出；
//   ③ 想多看点内容只能硬滚，头部永远占着。
//
// 形态（一张卡，头恒在、体可收）：
//
//   ┌ .hd-hcard ──────────────────────────────────┐
//   │ [icon] 标题   概要一句话        [CTA][收起][⋯] │  ← .hd-hcard-head（恒在）
//   │ ─────────────────────────────────────────── │
//   │ 调用方自定义的卡片体（统计 / 筛选 / 搜索）        │  ← .hd-hcard-body（可收）
//   └─────────────────────────────────────────────┘
//
// 四条设计约束（沿用「更好的仓库」踩出来的血案，别改回去）：
//   1. 头部恒占一行、最多两行：概要先省略（flex-basis:0 + ellipsis），操作贴着右边不掉行；
//   2. 一屏只留一颗实心主 CTA，其余是幽灵按钮 —— 卡面本身就是底色，再给次按钮加底 = 卡中卡；
//   3. **收起按钮的图标必须每次先 empty() 再 setIcon**：Obsidian 的 setIcon 是 appendChild，
//      在同一元素上反复调用会一层层叠图标（连点几次后卡头出现 4 个箭头）；
//   4. 收起态由调用方持久化（组件只回报 collapsed 值），落盘统一走 `headCollapsed` 一张表。

import { Menu, setIcon } from "obsidian";
import { swallow } from './swallow'

/** 头部卡「⋯」里的一条。 */
export interface HeaderMenuItem {
	label: string;
	icon?: string;
	onClick?: () => void | Promise<void>;
	/** 复选框态（筛选 / 显示类开关）。 */
	checked?: boolean;
	disabled?: boolean;
	/** 置灰原因：拼在标题后（「删除（仅单选时可用）」）。灰项无原因 = 用户猜谜。 */
	reason?: string;
	/** 危险动作：标红并放最后一组。 */
	danger?: boolean;
	/** 相邻两项 group 不同时自动插分隔线。 */
	group?: string;
}

export interface HeaderButtonSpec {
	/** Lucide 图标名；与 label 同时给时图标在左。 */
	icon?: string;
	label?: string;
	title?: string;
	/** 实心主 CTA（一屏只允许一颗）。 */
	primary?: boolean;
	/** 当前处于开启态（toggle 类）。 */
	on?: boolean;
	disabled?: boolean;
	onClick?: (evt: MouseEvent) => void;
}

export interface HeaderCardSpec {
	title: string;
	icon?: string;
	/** 标题左侧槽（☰ 视图切换进这里，不再挤右侧操作区）。 */
	lead?: HTMLElement[];
	summary?: { text: string; title?: string } | null;
	buttons?: HeaderButtonSpec[];
	more?: HeaderMenuItem[];
	moreTitle?: string;
	collapsed?: boolean;
	/** 不传 = 不渲染收起按钮（没有卡片体的头部本就没什么可收的）。 */
	onToggleCollapsed?: (collapsed: boolean) => void;
	buildBody?: (body: HTMLElement) => void;
	cls?: string;
	bodyCls?: string;
}

export interface HeaderCardHandle {
	el: HTMLElement;
	head: HTMLElement;
	body: HTMLElement | null;
	setSummary: (text: string) => void;
	setCollapsed: (collapsed: boolean) => void;
}

/**
 * 所有头部卡 ⋯ 共用的全局项（R2-c3）：由插件 onload 注册一次，避免 8 个视图各写一份。
 * 组件本身不 import 业务 Modal，保持无循环依赖。
 */
let headerGlobalMore: HeaderMenuItem[] = [];
export function setHeaderGlobalMore(items: HeaderMenuItem[]): void {
	headerGlobalMore = items;
}

/** 建一颗幽灵/主 CTA 按钮（头部卡内部用，也可给视图自己建挂进 act 区的按钮）。 */
export function buildHeaderButton(spec: HeaderButtonSpec): HTMLButtonElement {
	const cls =
		"hd-hbtn" +
		(spec.primary ? " is-primary" : "") +
		(spec.on ? " is-on" : "");
	const btn = document.createElement("button");
	btn.className = cls;
	if (spec.disabled) btn.disabled = true;
	if (spec.title) {
		btn.title = spec.title;
		btn.setAttribute("aria-label", spec.title);
	}
	if (spec.icon) {
		const ico = document.createElement("span");
		ico.className = "hd-hbtn-ico";
		setIcon(ico, spec.icon);
		btn.appendChild(ico);
	}
	if (spec.label) {
		const span = document.createElement("span");
		span.className = "hd-hbtn-label";
		span.textContent = spec.label;
		btn.appendChild(span);
	}
	if (spec.onClick) btn.addEventListener("click", (e) => spec.onClick?.(e));
	return btn;
}

/**
 * 弹「⋯」菜单。
 * ⚠️ 两个已知坑（本仓库都踩过）：
 *   ① 同一 tick 同步 show 会被「触发菜单的那一次点击」立刻关掉 → 延后一 tick；
 *   ② 键盘 / `el.click()` 产生的合成事件坐标是 (0,0)，`showAtMouseEvent` 会把菜单弹到屏幕左上角
 *      → 有 coords 才用它，否则用锚点 rect 的 `showAtPosition`。
 */
export function openHeaderMenu(items: HeaderMenuItem[], opts: { evt?: MouseEvent | null; anchorEl?: HTMLElement | null } = {}): Menu {
	const menu = new Menu();
	let lastGroup: string | undefined;
	for (const it of items) {
		if (!it || !String(it.label ?? "").trim()) continue;
		if (lastGroup !== undefined && (it.group ?? "") !== lastGroup) menu.addSeparator();
		lastGroup = it.group ?? "";
		const disabled = it.disabled === true || typeof it.onClick !== "function";
		menu.addItem((mi) => {
			mi.setTitle(it.reason ? `${it.label}（${it.reason}）` : it.label);
			if (it.icon) mi.setIcon(it.icon);
			if (it.checked !== undefined) mi.setChecked(it.checked);
			mi.setDisabled(disabled);
			if (it.danger) (mi as { setWarning?: (v: boolean) => void }).setWarning?.(true);
			if (!disabled) mi.onClick(() => void it.onClick?.());
			return mi;
		});
	}
	const evt = opts.evt ?? null;
	const hasPoint =
		!!evt &&
		typeof evt.clientX === "number" &&
		typeof evt.clientY === "number" &&
		(evt.clientX !== 0 || evt.clientY !== 0);
	window.setTimeout(() => {
		if (opts.anchorEl && !opts.anchorEl.isConnected) return;
		if (hasPoint) menu.showAtMouseEvent(evt as MouseEvent);
		else if (opts.anchorEl) {
			const r = opts.anchorEl.getBoundingClientRect();
			menu.showAtPosition({ x: r.left, y: r.bottom + 2 });
		} else menu.showAtPosition({ x: 0, y: 0 });
	}, 0);
	return menu;
}

function joinCls(base: string, extra?: string): string {
	const e = (extra ?? "").trim();
	return e ? `${base} ${e}` : base;
}

/** 建一张视图头部卡。 */
export function buildHeaderCard(parent: HTMLElement, spec: HeaderCardSpec): HeaderCardHandle {
	const root = parent.createDiv({ cls: joinCls("hd-hcard", spec.cls) });
	const head = root.createDiv({ cls: "hd-hcard-head" });

	const lead = head.createDiv({ cls: "hd-hcard-lead" });
	for (const el of spec.lead ?? []) lead.appendChild(el);

	if (spec.icon) {
		const ico = head.createSpan({ cls: "hd-hcard-icon" });
		setIcon(ico, spec.icon);
	}
	head.createSpan({ cls: "hd-hcard-title", text: spec.title });

	let summaryEl: HTMLElement | null = null;
	if (spec.summary) {
		summaryEl = head.createSpan({ cls: "hd-hcard-sum", text: spec.summary.text });
		if (spec.summary.title) summaryEl.title = spec.summary.title;
	}

	const acts = head.createDiv({ cls: "hd-hcard-acts" });
	for (const b of spec.buttons ?? []) acts.appendChild(buildHeaderButton(b));

	// ── 收起 / 展开（放在明面上：它直接决定列表能看几条，藏进「⋯」等于没人发现）──
	let toggleBtn: HTMLButtonElement | null = null;
	let toggleIco: HTMLElement | null = null;
	let toggleLabel: HTMLElement | null = null;
	if (spec.buildBody) {
		toggleBtn = acts.createEl("button", { cls: "hd-hbtn hd-hcard-toggle" });
		toggleBtn.setAttribute("aria-label", "收起 / 展开头部");
		// 图标放进**每次先清空**的容器：setIcon 只 append，不 empty 会叠图标
		toggleIco = toggleBtn.createSpan({ cls: "hd-hcard-toggle-ico" });
		toggleLabel = toggleBtn.createSpan({ cls: "hd-hcard-toggle-label" });
		toggleBtn.addEventListener("click", (e) => {
			e.stopPropagation();
			const next = !root.classList.contains("is-collapsed");
			applyCollapsed(next);
			spec.onToggleCollapsed?.(next);
		});
	}

	// ── ⋯ ──
	const moreItems = [...(spec.more ?? []), ...headerGlobalMore]
		.filter((it) => !!it && !!String(it.label ?? "").trim());
	if (moreItems.length) {
		const moreBtn = acts.createEl("button", { cls: "hd-hbtn hd-hcard-more" });
		const moreTitle = spec.moreTitle ?? "更多操作";
		moreBtn.title = moreTitle;
		moreBtn.setAttribute("aria-label", moreTitle);
		moreBtn.setAttribute("aria-haspopup", "menu");
		setIcon(moreBtn, "more-horizontal");
		moreBtn.addEventListener("click", (e) => {
			e.stopPropagation();
			openHeaderMenu(moreItems, { evt: e as MouseEvent, anchorEl: moreBtn });
		});
	}

	let body: HTMLElement | null = null;
	if (spec.buildBody) {
		body = root.createDiv({ cls: joinCls("hd-hcard-body", spec.bodyCls) });
		spec.buildBody(body);
	}

	/** 应用收起态。幂等：反复调用只换图标与文案，不往 DOM 里叠东西。 */
	function applyCollapsed(collapsed: boolean): void {
		root.toggleClass("is-collapsed", collapsed);
		if (!toggleBtn) return;
		toggleBtn.setAttribute("aria-expanded", String(!collapsed));
		toggleBtn.title = collapsed ? "展开头部（统计 + 筛选）" : "收起头部，把高度让给列表";
		if (toggleIco) {
			toggleIco.empty(); // ← 先清空，否则箭头会越叠越多
			setIcon(toggleIco, collapsed ? "chevrons-down" : "chevrons-up");
		}
		toggleLabel?.setText(collapsed ? "展开" : "收起");
	}
	applyCollapsed(spec.collapsed === true);

	return {
		el: root,
		head,
		body,
		setSummary: (text: string) => summaryEl?.setText(text),
		setCollapsed: applyCollapsed,
	};
}

// ── 收起状态落盘（统一一张表，别一个视图加一个字段）──

/** 能提供设置与保存能力的最小宿主面。 */
export interface HeadCollapseHost {
	settings?: { headCollapsed?: Record<string, boolean> };
	saveSettings?: () => Promise<void> | void;
}

export function isHeadCollapsed(host: HeadCollapseHost, key: string): boolean {
	try {
		return host?.settings?.headCollapsed?.[key] === true;
	} catch {
		return false;
	}
}

export function setHeadCollapsed(host: HeadCollapseHost, key: string, collapsed: boolean): void {
	try {
		if (!host?.settings) return;
		host.settings.headCollapsed = { ...(host.settings.headCollapsed ?? {}), [key]: collapsed };
		void host.saveSettings?.();
	} catch (e) {
	  /* 储值不可用不影响交互 */
	  swallow('header-card:silent', e)
	}
}
